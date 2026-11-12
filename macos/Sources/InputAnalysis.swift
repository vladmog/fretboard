import Foundation

struct InputDiagnostics {
    let levels: [Double]
    let peaks: [Double]
    let selectedChannel: Int
    let sampleRate: Double
    let threshold: Double
    let waveform: [Float]
    let analysis: PitchAnalysis?
    let stage: String
    let sentCount: Int
    var processingMs: Double=0
    var queueDelayMs: Double=0
    var bufferFrames: Int=0
}

// Analysis cadence is fixed in samples, independent of device callback size.
// At 48 kHz: 85 ms evidence, 11 ms hops. Keep 128 ms of quiet to rearm,
// so faster checks do not turn a fading held note into repeated answers.
struct InputAnalysis {
    static let windowSize=1024
    static let hopSize=128
    private var samples=[Float]()
    private var partialSum: Float=0
    private var partialCount=0
    private var rate=0.0
    private var signalOpen=false
    private var gate=NoteGate()
    private(set) var sentCount=0
    private(set) var last: PitchAnalysis?
    private(set) var stage="Collecting audio"
    mutating func process(_ mono: [Float], sampleRate: Double, threshold: Double) -> [(Pitch?,Bool)] {
        if rate != sampleRate { samples=[]; partialSum=0; partialCount=0; gate=NoteGate(); signalOpen=false; last=nil; rate=sampleRate }
        let factor=max(1,Int(sampleRate/12000))
        var events=[(Pitch?,Bool)]()
        for value in mono {
            partialSum += value; partialCount += 1
            if partialCount==factor {
                samples.append(partialSum/Float(factor)); partialSum=0; partialCount=0
                if samples.count==Self.windowSize {
                    // Once a note opens the gate, require a clear level drop
                    // (6 dB below the opening level) before closing it again.
                    let effectiveThreshold=signalOpen ? threshold*0.5 : threshold
                    let result=analyzePitch(samples,sampleRate:sampleRate/Double(factor),gate:effectiveThreshold)
                    if result.rms>=threshold { signalOpen=true }
                    else if result.rms<threshold*0.5 { signalOpen=false }
                    let sent=gate.update(result.pitch,quiet:result.rms<threshold*0.5, quietFrames:12)
                    if sent { sentCount += 1 }
                    last=result; stage=result.pitch == nil ? result.reason : gate.status
                    events.append((result.pitch,sent))
                    samples.removeFirst(Self.hopSize)
                }
            }
        }
        return events
    }
}
