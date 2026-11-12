import Foundation

struct Pitch {
    let midi: Int
    let frequency: Double
    let cents: Double
    let confidence: Double
    let rms: Double
}

struct PitchAnalysis {
    let pitch: Pitch?
    let rms: Double
    let confidence: Double
    let reason: String
}

func detectPitch(_ samples: [Float], sampleRate: Double, gate: Double = 0.008) -> Pitch? {
    analyzePitch(samples, sampleRate:sampleRate, gate:gate).pitch
}

// YIN cumulative mean normalized difference. Input is averaged down to ~12 kHz
// by Capture before analysis, retaining a long enough window for low bass notes.
func analyzePitch(_ samples: [Float], sampleRate: Double, gate: Double = 0.008) -> PitchAnalysis {
    guard samples.count >= 1024, sampleRate > 0 else { return PitchAnalysis(pitch:nil,rms:0,confidence:0,reason:"Collecting audio") }
    let mean = samples.reduce(0.0) { $0 + Double($1) } / Double(samples.count)
    let x = samples.map { Double($0) - mean }
    let rms = sqrt(x.reduce(0) { $0 + $1 * $1 } / Double(x.count))
    guard rms >= gate else { return PitchAnalysis(pitch:nil,rms:rms,confidence:0,reason:"Below noise gate") }
    let maxLag = min(Int(sampleRate / 28), x.count / 2)
    let minLag = max(2, Int(sampleRate / 1100))
    guard maxLag > minLag else { return PitchAnalysis(pitch:nil,rms:rms,confidence:0,reason:"Unsupported sample rate") }
    let count = x.count - maxLag
    var difference = [Double](repeating: 1, count: maxLag + 1)
    var sum = 0.0
    for lag in 1...maxLag {
        var d = 0.0
        for i in 0..<count { let delta = x[i] - x[i + lag]; d += delta * delta }
        sum += d
        difference[lag] = sum > 0 ? d * Double(lag) / sum : 1
    }
    var lag = minLag
    while lag < maxLag - 1 {
        if difference[lag] < 0.12 {
            while lag < maxLag - 1 && difference[lag + 1] < difference[lag] { lag += 1 }
            let a = difference[lag - 1], b = difference[lag], c = difference[lag + 1]
            let denominator = 2 * (2 * b - a - c)
            let refined = Double(lag) + (abs(denominator) > 1e-12 ? (c - a) / denominator : 0)
            let frequency = sampleRate / refined
            let note = 69 + 12 * log2(frequency / 440)
            let midi = Int(note.rounded())
            guard (23...88).contains(midi) else { return PitchAnalysis(pitch:nil,rms:rms,confidence:1-b,reason:"Pitch outside supported range") }
            let pitch = Pitch(midi: midi, frequency: frequency, cents: (note - Double(midi)) * 100,
                         confidence: 1 - b, rms: rms)
            return PitchAnalysis(pitch:pitch,rms:rms,confidence:1-b,reason:"Pitch detected")
        }
        lag += 1
    }
    return PitchAnalysis(pitch:nil,rms:rms,confidence:1-(difference[minLag...maxLag].min() ?? 1),reason:"Signal present · no reliable single pitch")
}

// Three stable analysis frames, then one event per note. Only actual quiet
// rearms a sustained pitch; an uncertain attack must not masquerade as silence.
struct NoteGate {
    var candidate: Int?; var frames = 0; var emitted: Int?; var silence = 0
    private var stableCents=0.0
    private(set) var status = "Waiting for a note"
    mutating func update(_ pitch: Pitch?, quiet: Bool = true, quietFrames: Int = 3) -> Bool {
        guard let pitch, pitch.confidence >= 0.88 else {
            candidate = nil; frames = 0
            if quiet { silence += 1; if silence >= quietFrames { emitted = nil } }
            else { silence = 0 }
            status = quiet ? "Below gate · mute to rearm" : "Waiting for a stable pitch"
            return false
        }
        silence = 0
        if candidate == pitch.midi && abs(pitch.cents-stableCents)<=20 { frames += 1 } else { candidate = pitch.midi; frames = 1; stableCents=pitch.cents }
        if frames >= 3 && emitted != pitch.midi {
            emitted = pitch.midi; status = "Note sent to game"; return true
        }
        status = emitted == pitch.midi ? "Held note · mute briefly before repeating" : "Stabilizing · \(min(frames,3))/3 frames"
        return false
    }
}
