import AVFoundation

// Native output avoids relying on a suspended Web Audio or Web Speech context.
// The existing web game remains the sole authority for questions and scoring.
@MainActor final class BackgroundPlayback: NSObject, AVSpeechSynthesizerDelegate {
    private let speech=AVSpeechSynthesizer()
    private let clips=BundledPromptPlayer()
    private var utterances=[ObjectIdentifier:Int]()
    private var players=[AVAudioPlayer]()
    private(set) var renderedChordStarts=0
    var onSpeechEnd: ((Int,Bool)->Void)?
    override init() { super.init(); speech.delegate=self }
    func receive(_ message:[String:Any]) {
        switch message["action"] as? String {
        case "cancel-speech": speech.stopSpeaking(at:.immediate); clips.stop()
        case "speak":
            guard let text=message["text"] as? String, let id=message["id"] as? Int else { return }
            speech.stopSpeaking(at:.immediate)
            clips.stop()
            if clips.play(message, completion:{ [weak self] success in self?.onSpeechEnd?(id,success) }) { return }
            let parts=text.components(separatedBy:"\n\n").filter{!$0.isEmpty}
            for (index,part) in parts.enumerated() {
                let utterance=AVSpeechUtterance(string:part)
                utterance.preUtteranceDelay=index == 0 ? 0 : 0.45
                utterance.volume=Float(max(0,min(1,message["volume"] as? Double ?? 1)))
                utterance.rate=AVSpeechUtteranceDefaultSpeechRate*Float(max(0.5,min(1.5,message["rate"] as? Double ?? 1)))
                if let identifier=message["voiceURI"] as? String { utterance.voice=AVSpeechSynthesisVoice(identifier:identifier) }
                if utterance.voice == nil { utterance.voice=AVSpeechSynthesisVoice(language:"en-US") }
                if index == parts.count-1 { utterances[ObjectIdentifier(utterance)]=id }
                speech.speak(utterance)
            }
        case "error-buzz":
            if let url=Bundle.main.resourceURL?.appendingPathComponent("web/static/audio/error-buzz.wav"),
               let player=try? AVAudioPlayer(contentsOf:url) {
                player.volume=Float(max(0,min(1,message["volume"] as? Double ?? 0.25)))
                players.removeAll{!$0.isPlaying}
                if players.count>=8 { players.removeFirst().stop() }
                players.append(player);player.play()
            }
        case "rendered-chord":
            // Already synthesized, filtered, reverberated and levelled by the
            // shared Tone.js chain. Do not synthesize or apply volume again.
            guard let encoded=message["wav"] as? String, encoded.count<=12_000_000,
                  let data=Data(base64Encoded:encoded),
                  let player=try? AVAudioPlayer(data:data) else { return }
            player.volume=1
            players.removeAll{!$0.isPlaying}
            if players.count>=8 {players.removeFirst().stop()}
            players.append(player);if player.play() {renderedChordStarts += 1}
        case "notes": playNotes(message)
        default: break
        }
    }
    func stop() { clips.stop(); speech.stopSpeaking(at:.immediate); players.forEach{$0.stop()}; players=[] }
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


// Each file is shipped in the app. Prepare the complete sequence before playing
// so a missing asset falls back to system speech without a half-spoken prompt.
@MainActor private final class BundledPromptPlayer: NSObject, AVAudioPlayerDelegate {
    private var queue:[(AVAudioPlayer,Double)]=[]
    private var index=0
    private var pending:DispatchWorkItem?
    private var completion:((Bool)->Void)?
    func stop() {
        pending?.cancel();pending=nil
        queue.forEach{$0.0.stop()};queue=[];index=0;completion=nil
    }
    func play(_ message:[String:Any],completion:@escaping (Bool)->Void)->Bool {
        guard let items=message["clips"] as? [[String:Any]], !items.isEmpty,items.count<=100,
              let root=Bundle.main.resourceURL?.appendingPathComponent("web/static/audio/faye") else {return false}
        var prepared:[(AVAudioPlayer,Double)]=[]
        for item in items {
            guard let file=item["file"] as? String,
                  file.range(of:"^[0-9]{3}\\.m4a$",options:.regularExpression) != nil,
                  let player=try? AVAudioPlayer(contentsOf:root.appendingPathComponent(file)) else {return false}
            player.volume=Float(max(0,min(1,message["volume"] as? Double ?? 1)))
            player.enableRate=true;player.rate=Float(max(0.5,min(1.5,message["rate"] as? Double ?? 1)))
            player.delegate=self;player.prepareToPlay()
            prepared.append((player,max(0,min(1,(item["pauseMs"] as? Double ?? 0)/1000))))
        }
        stop();queue=prepared;self.completion=completion;next();return true
    }
    private func finish(_ success:Bool){let done=completion;stop();done?(success)}
    private func next(){
        guard index<queue.count else {finish(true);return}
        let (player,delay)=queue[index]
        let work=DispatchWorkItem { [weak self,weak player] in
            guard let self,let player else{return}
            if !player.play(){self.finish(false)}
        }
        pending=work;DispatchQueue.main.asyncAfter(deadline:.now()+delay,execute:work)
    }
    nonisolated func audioPlayerDidFinishPlaying(_ player:AVAudioPlayer,successfully flag:Bool){
        Task { @MainActor in
            guard self.index<self.queue.count,self.queue[self.index].0 === player else{return}
            if flag {self.index+=1;self.next()}else{self.finish(false)}
        }
    }
    nonisolated func audioPlayerDecodeErrorDidOccur(_ player:AVAudioPlayer,error:Error?){
        Task { @MainActor in
            guard self.index<self.queue.count,self.queue[self.index].0 === player else{return}
            self.finish(false)
        }
    }
}
