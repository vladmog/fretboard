import Foundation
let rate=48000.0
var delays=[Double](), mistakes=0
let start=ProcessInfo.processInfo.systemUptime
for (from,to) in [(28,29),(33,40),(43,45),(52,55),(64,67),(40,28),(55,33)] {
 var input=InputAnalysis(), first:Double?
 let total=48000
 for offset in stride(from:0,to:total,by:128){
  let block=(offset..<min(offset+128,total)).map { i -> Float in
   let note=i<24000 ? from:to
   let t=Double(i)/rate,frequency=440*pow(2,Double(note-69)/12)
   return Float(0.15*sin(2 * .pi*frequency*t)+0.06*sin(4 * .pi*frequency*t)+0.03*sin(6 * .pi*frequency*t))
  }
  for (p,sent) in input.process(block,sampleRate:rate,threshold:0.008) where sent {
   if offset>=24000, let p {if p.midi==to && first==nil { first=Double(offset+128-24000)/rate*1000 }else if p.midi != to && p.midi != from {mistakes+=1;print("SPURIOUS \(from)->\(to): \(p.midi) at \(offset)")}}
  }
 }
 print("\(from)->\(to): \(first ?? -1) ms")
 delays.append(first ?? 9999)
}
print("mean \(delays.reduce(0,+)/Double(delays.count)) max \(delays.max()!) spurious \(mistakes) compute \(ProcessInfo.processInfo.systemUptime-start)s")
precondition(mistakes==0,"Transitions must not submit intermediate pitches")
precondition(delays.max()!<140,"Transition latency regression")
// Range, harmonics, modest vibrato and deterministic low-level noise.
var failures=0
for midi in 23...76 {
 for sampleRate in [44100.0,48000.0] {
  var input=InputAnalysis(),accepted=[Int]()
  let frames=Int(sampleRate*0.4),frequency=440*pow(2,Double(midi-69)/12)
  for offset in stride(from:0,to:frames,by:511) {
   let block=(offset..<min(offset+511,frames)).map { i -> Float in
    let t=Double(i)/sampleRate
    let phase=2 * Double.pi*frequency*t+0.018*sin(2 * Double.pi*5*t)
    return Float(0.12*sin(phase)+0.07*sin(2*phase)+0.025*sin(3*phase)+0.0005*sin(2 * Double.pi*1987*t))
   }
   accepted += input.process(block,sampleRate:sampleRate,threshold:0.008).compactMap {pitch,sent in sent ? pitch?.midi:nil}
  }
  if accepted != [midi] {print("FAIL midi \(midi) rate \(sampleRate): \(accepted)");failures+=1}
 }
}
precondition(failures==0,"Streaming pitch accuracy regression")
print("108 range/rate fixtures passed")
