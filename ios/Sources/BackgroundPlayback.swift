import AVFoundation

// Native output avoids relying on a suspended Web Audio or Web Speech context.
// The existing web game remains the sole authority for questions and scoring.
@MainActor final class BackgroundPlayback: NSObject, AVSpeechSynthesizerDelegate {
    private let speech=AVSpeechSynthesizer()
    private var utterances=[ObjectIdentifier:Int]()
    private var players=[AVAudioPlayer]()
    var onSpeechEnd: ((Int,Bool)->Void)?
    override init() { super.init(); speech.delegate=self }
    func receive(_ message:[String:Any]) {
        switch message["action"] as? String {
        case "cancel-speech": speech.stopSpeaking(at:.immediate)
        case "speak":
            guard let text=message["text"] as? String, let id=message["id"] as? Int else { return }
            speech.stopSpeaking(at:.immediate)
            let utterance=AVSpeechUtterance(string:text)
            utterance.volume=Float(max(0,min(1,message["volume"] as? Double ?? 1)))
            utterance.rate=AVSpeechUtteranceDefaultSpeechRate*Float(max(0.5,min(1.5,message["rate"] as? Double ?? 1)))
            if let identifier=message["voiceURI"] as? String { utterance.voice=AVSpeechSynthesisVoice(identifier:identifier) }
            if utterance.voice == nil { utterance.voice=AVSpeechSynthesisVoice(language:"en-US") }
            utterances[ObjectIdentifier(utterance)]=id
            speech.speak(utterance)
        case "error-buzz":
            if let url=Bundle.main.resourceURL?.appendingPathComponent("web/static/audio/error-buzz.wav"),
               let player=try? AVAudioPlayer(contentsOf:url) {
                player.volume=Float(max(0,min(1,message["volume"] as? Double ?? 0.25)))
                players.removeAll{!$0.isPlaying}
                if players.count>=8 { players.removeFirst().stop() }
                players.append(player);player.play()
            }
        case "notes": playNotes(message)
        default: break
        }
    }
    func stop() { speech.stopSpeaking(at:.immediate); players.forEach{$0.stop()}; players=[] }
    nonisolated func speechSynthesizer(_ synthesizer:AVSpeechSynthesizer,didFinish utterance:AVSpeechUtterance) {
        Task { @MainActor in self.finish(utterance,true) }
    }
    nonisolated func speechSynthesizer(_ synthesizer:AVSpeechSynthesizer,didCancel utterance:AVSpeechUtterance) {
        Task { @MainActor in self.finish(utterance,false) }
    }
    private func finish(_ utterance:AVSpeechUtterance,_ success:Bool) {
        if let id=utterances.removeValue(forKey:ObjectIdentifier(utterance)) { onSpeechEnd?(id,success) }
    }
    private func playNotes(_ message:[String:Any]) {
        guard let notes=message["notes"] as? [[String:Any]], !notes.isEmpty, notes.count<=32 else { return }
        let cue=message["cue"] as? String
        let rate=24000.0
        let volume=max(0,min(1,message["volume"] as? Double ?? 0.25))
        let events=notes.compactMap { note -> (Double,Double,Double)? in
            guard let midi=note["midi"] as? Double, midi.isFinite, (0...127).contains(midi) else { return nil }
            return (440*pow(2,(midi-69)/12),max(0,min(10,note["at"] as? Double ?? 0)),max(0.03,min(3,note["duration"] as? Double ?? 0.8)))
        }
        let duration=events.map{$0.1+$0.2}.max() ?? 0
        guard duration>0 else { return }
        var samples=[Double](repeating:0,count:Int(ceil(duration*rate)))
        for (frequency,start,length) in events {
            for i in 0..<Int(length*rate) {
                let index=Int(start*rate)+i
                guard index<samples.count else { break }
                let time=Double(i)/rate
                let envelope=min(1,time/0.005)*exp(-4*time/length)*min(1,(length-time)/0.025)
                // A rounded tone with an audible upper harmonic, including bass notes.
                let phase=2 * Double.pi*frequency*time
                let wave:Double
                if cue == "bell" {
                    wave=sin(phase)+0.45*sin(2.76*phase)+0.18*sin(5.4*phase)
                } else { wave=sin(phase)+0.25*sin(2*phase) }
                samples[index]+=wave*envelope*volume
            }
        }
        var data=Data()
        func u16(_ v:UInt16){ var v=v.littleEndian;withUnsafeBytes(of:&v){data.append(contentsOf:$0)} }
        func u32(_ v:UInt32){ var v=v.littleEndian;withUnsafeBytes(of:&v){data.append(contentsOf:$0)} }
        data.append(Data("RIFF".utf8));u32(UInt32(36+samples.count*2));data.append(Data("WAVEfmt ".utf8));u32(16);u16(1);u16(1);u32(UInt32(rate));u32(UInt32(rate*2));u16(2);u16(16);data.append(Data("data".utf8));u32(UInt32(samples.count*2))
        // Preserve the waveform when boosted or when chord notes overlap.
        let peak=samples.reduce(0.0){max($0,abs($1))}
        let gain=peak > 0.89 ? 0.89/peak : 1
        for sample in samples { u16(UInt16(bitPattern:Int16(sample*gain*32767))) }
        players.removeAll{!$0.isPlaying}
        if players.count>=8 { players.removeFirst().stop() }
        if let player=try? AVAudioPlayer(data:data) { players.append(player);player.play() }
    }
}
