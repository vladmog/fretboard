import Foundation

var checks=0
func check(_ value: @autoclosure () -> Bool, _ message: String) {
    checks += 1
    if !value() { fputs("FAIL: \(message)\n",stderr); exit(1) }
}
let rate=12000.0
for midi in 23...83 {
    let frequency=440*pow(2,Double(midi-69)/12)
    for harmonic in [0.0,0.4,0.9] {
        let wave=(0..<2048).map { i -> Float in
            let phase=2*Double.pi*frequency*Double(i)/rate
            return Float(0.3*sin(phase)+harmonic*0.3*sin(phase*2)+0.08*sin(phase*3))
        }
        let pitch=detectPitch(wave,sampleRate:rate)
        check(pitch?.midi == midi,"pitch/octave \(midi), harmonic \(harmonic): got \(String(describing:pitch?.midi))")
        check(abs(pitch?.cents ?? 100) < 15,"cents accuracy \(midi)")
    }
}
check(detectPitch([Float](repeating:0,count:2048),sampleRate:rate) == nil,"silence")
check(detectPitch([Float](repeating:0.2,count:2048),sampleRate:rate) == nil,"DC rejected")
var seed: UInt64=7
let noise=(0..<2048).map { _ -> Float in seed=seed &* 6364136223846793005 &+ 1; return Float(Double(seed>>32)/Double(UInt32.max)-0.5) }
check(detectPitch(noise,sampleRate:rate) == nil,"noise rejected")
let p=Pitch(midi:28,frequency:41.2,cents:0,confidence:0.99,rms:0.3)
var gate=NoteGate()
check(!gate.update(p) && !gate.update(p) && gate.update(p),"stable onset")
check(!gate.update(p),"sustain not resubmitted")
for _ in 0..<3 { _=gate.update(nil) }
check(!gate.update(p) && !gate.update(p) && gate.update(p),"mute rearms same note")
let bases=[28,33,38,43]
let ambiguous=pitchPositions(midi:43,bases:bases)
check(ambiguous.count==4,"pitch alone preserves all bass fingerings")
check(pitchPositions(midi:28,bases:bases)==[Position(string:4,fret:0)],"unique low E")
check(pitchPositions(midi:43,bases:bases,string:3)==[Position(string:3,fret:10)],"selected string resolves position")
check(pitchPositions(midi:15,bases:bases).isEmpty,"out of range")
let detuned=Pitch(midi:28,frequency:42.16,cents:40,confidence:0.99,rms:0.1)
var tuningGate=NoteGate()
check(!tuningGate.update(detuned) && !tuningGate.update(detuned) && tuningGate.update(detuned),"audible detuned note is accepted rather than silently blocked")
for _ in 0..<5 { _=tuningGate.update(nil,quiet:false) }
check(!tuningGate.update(detuned) && !tuningGate.update(detuned) && !tuningGate.update(detuned),"uncertain loud input does not rearm a held note")
for _ in 0..<3 { _=tuningGate.update(nil,quiet:true) }
check(!tuningGate.update(detuned) && !tuningGate.update(detuned) && tuningGate.update(detuned),"real quiet rearms a repeated note")
let quietWave=(0..<2048).map { Float(0.002*sin(2*Double.pi*55*Double($0)/rate)) }
check(analyzePitch(quietWave,sampleRate:rate).reason=="Below noise gate","quiet signal has explicit gate rejection")
check(analyzePitch(quietWave,sampleRate:rate,gate:0.001).pitch?.midi==33,"lower live gate detects a quiet note")
check(analyzePitch(noise,sampleRate:rate).reason.contains("no reliable"),"noise has explicit pitch rejection")
let longWave=(0..<48000).map { Float(0.2*sin(2*Double.pi*55*Double($0)/48000)) }
func streamed(_ size: Int) -> (Int,Int,[Int]) {
    var input=InputAnalysis(), frames=0, notes=[Int]()
    for offset in stride(from:0,to:longWave.count,by:size) {
        let events=input.process(Array(longWave[offset..<min(offset+size,longWave.count)]),sampleRate:48000,threshold:0.008)
        frames += events.count
        for (pitch,sent) in events where sent { notes.append(pitch!.midi) }
    }
    return (frames,input.sentCount,notes)
}
let small=streamed(256),large=streamed(16384),odd=streamed(1111)
check(small.0==20 && large.0==20 && odd.0==20,"all analysis windows retained regardless of callback size")
check(small.1==1 && large.1==1 && odd.1==1 && small.2==[33] && large.2==[33] && odd.2==[33],"chunk-independent single note emission")
// Modulate a sustained note around the opening threshold. It must not
// repeatedly close/reopen the gate or resend the same held note.
var hovering=InputAnalysis(), hoveredNotes=0
let hoverWave=(0..<96000).map { i -> Float in
    let t=Double(i)/48000
    let amplitude=t<0.4 ? 0.025 : 0.011+0.002*sin(2*Double.pi*3*t)
    return Float(amplitude*sin(2*Double.pi*55*t))
}
for offset in stride(from:0,to:hoverWave.count,by:1024) {
    hoveredNotes += hovering.process(Array(hoverWave[offset..<min(offset+1024,hoverWave.count)]),sampleRate:48000,threshold:0.008).filter{$0.1}.count
}
check(hoveredNotes==1,"threshold flutter never resends a held note")
_=hovering.process([Float](repeating:0,count:24000),sampleRate:48000,threshold:0.008)
check(hovering.process(Array(longWave.prefix(24000)),sampleRate:48000,threshold:0.008).filter{$0.1}.count==1,"clear mute still permits the next pluck")
func snapshot(_ recognized: Bool, raw: Double=0.007) -> InputDiagnostics {
    InputDiagnostics(levels:[raw],peaks:[raw*2],selectedChannel:0,sampleRate:48000,threshold:0.008,waveform:[],analysis:PitchAnalysis(pitch:recognized ? p:nil,rms:recognized ? 0.009:0.007,confidence:recognized ? 0.99:0,reason:recognized ? "Pitch detected":"Below noise gate"),stage:recognized ? "Held note · mute briefly before repeating":"Below noise gate",sentCount:1)
}
check(InputGuidance.describe(snapshot(true,raw:0.001)).title.contains("Recognized"),"brief raw level dip does not override recognized pitch")
var display=InputFeedback(); display.sent(p,now:0)
check(display.update(snapshot(false),now:0.1).title=="Sent E1 to the game","sent note held despite a brief quiet frame")
for i in 0..<40 { _=display.update(snapshot(i%2==0),now:1.6+Double(i)*0.08) }
check(display.update(snapshot(true),now:4.9).title=="Sent E1 to the game","alternating evidence does not flicker headline")
_=display.update(snapshot(false),now:5)
check(display.update(snapshot(false),now:5.8).title=="Ready for your next note","sustained decay becomes normal waiting")
var quietDisplay=InputFeedback()
check(quietDisplay.update(snapshot(false),now:0).title=="The input is too quiet","genuinely quiet initial input remains actionable")
print("Passed \(checks) pitch, octave, gating and audio position checks")
