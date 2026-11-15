import AVFoundation
import Speech

// The render callback only appends to the current request. During prompts it
// discards buffers while capture remains active for background audio execution.
private final class SpeechBufferSink: @unchecked Sendable {
    private let lock=NSLock()
    private var request:SFSpeechAudioBufferRecognitionRequest?
    func set(_ next:SFSpeechAudioBufferRecognitionRequest?) { lock.lock();request=next;lock.unlock() }
    func append(_ buffer:AVAudioPCMBuffer) { lock.lock();defer{lock.unlock()};request?.append(buffer) }
}
@MainActor final class PhoneSpeechInput {
    var onEvent:(([String:Any])->Void)?
    var onActive:((Bool)->Void)?
    private let sink=SpeechBufferSink()
    private var engine:AVAudioEngine?
    private var recognizer:SFSpeechRecognizer?
    private var task:SFSpeechRecognitionTask?
    private var request:SFSpeechAudioBufferRecognitionRequest?
    private var requestID:Int?
    private var generation=0
    private var enabled=false
    private var transcript=""
    private var endpoint:Timer?, deadline:Timer?
    private var observers=[NSObjectProtocol]()
    init() {
        let center=NotificationCenter.default
        observers.append(center.addObserver(forName:AVAudioSession.interruptionNotification,object:nil,queue:.main){[weak self] note in
            guard let value=note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,value==AVAudioSession.InterruptionType.began.rawValue else{return}
            Task{@MainActor in self?.fail("audio-capture","Audio was interrupted. Resume voice when ready.")}
        })
        observers.append(center.addObserver(forName:AVAudioSession.routeChangeNotification,object:nil,queue:.main){[weak self] note in
            guard let value=note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,value==AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue else{return}
            Task{@MainActor in self?.fail("audio-capture","The audio connection changed. Resume voice when ready.")}
        })
        observers.append(center.addObserver(forName:AVAudioSession.mediaServicesWereResetNotification,object:nil,queue:.main){[weak self] _ in
            Task{@MainActor in self?.fail("audio-capture","iPhone audio restarted. Resume voice when ready.")}
        })
    }
    func listen(id:Int) {
        cancelRequest();enabled=true;requestID=id
        let token=generation
        SFSpeechRecognizer.requestAuthorization{[weak self] authorization in
            Task{@MainActor in
                guard let self,self.enabled,self.generation==token else{return}
                guard authorization == .authorized else{self.fail("not-allowed","Allow Speech Recognition for Fretboard in iPhone Settings.");return}
                AVAudioApplication.requestRecordPermission{[weak self] granted in
                    Task{@MainActor in
                        guard let self,self.enabled,self.generation==token else{return}
                        guard granted else{self.fail("not-allowed","Allow microphone access for Fretboard in iPhone Settings.");return}
                        self.begin(id:id)
                    }
                }
            }
        }
    }
    private func begin(id:Int) {
        do {
            if engine == nil {
                let session=AVAudioSession.sharedInstance()
                try session.setCategory(.playAndRecord,mode:.measurement,options:[.defaultToSpeaker,.mixWithOthers,.allowBluetoothA2DP,.allowBluetoothHFP])
                try session.setActive(true)
                // Prefer the connected headset microphone for speech; never select
                // the instrument-only USB input as the voice microphone.
                let inputs=session.availableInputs ?? []
                let mic=inputs.first(where:{$0.portType == .bluetoothHFP || $0.portType == .bluetoothLE})
                    ?? inputs.first(where:{$0.portType == .builtInMic})
                try session.setPreferredInput(mic)
                let audio=AVAudioEngine(),input=audio.inputNode,format=input.outputFormat(forBus:0)
                guard format.sampleRate>0,format.channelCount>0 else{throw NSError(domain:"VoiceInput",code:1,userInfo:[NSLocalizedDescriptionKey:"No microphone is available."])}
                let sink=self.sink
                input.installTap(onBus:0,bufferSize:1024,format:format){buffer,_ in sink.append(buffer)}
                engine=audio;try audio.start();onActive?(true)
            }
            guard let speech=SFSpeechRecognizer(locale:Locale(identifier:"en-US")),speech.isAvailable else{fail("service-not-allowed","Apple speech recognition is unavailable. Try again when connected.");return}
            recognizer=speech
            let request=SFSpeechAudioBufferRecognitionRequest()
            request.shouldReportPartialResults=true
            request.taskHint = .dictation
            if speech.supportsOnDeviceRecognition {request.requiresOnDeviceRecognition=true}
            if let url=Bundle.main.resourceURL?.appendingPathComponent("web/static/data/spoken-note-names.json"),
               let data=try? Data(contentsOf:url),let vocabulary=try? JSONSerialization.jsonObject(with:data) as? [String:Any],
               let hints=vocabulary["nativeHints"] as? [String] {request.contextualStrings=Array(hints.prefix(100))}
            self.request=request;transcript="";let token=generation
            task=speech.recognitionTask(with:request){[weak self] result,error in
                Task{@MainActor in
                    guard let self,self.enabled,self.generation==token,self.requestID==id else{return}
                    if let result {
                        let text=result.bestTranscription.formattedString
                        if text != self.transcript {
                            self.transcript=text
                            self.emit("result",id:id,extra:["transcript":text,"final":false])
                            self.endpoint?.invalidate()
                            // A phrase ends after a quiet gap; each new transcript extends it.
                            self.endpoint=Timer.scheduledTimer(withTimeInterval:1.2,repeats:false){[weak self] _ in Task{@MainActor in self?.finish(id:id)}}
                        }
                        if result.isFinal {self.finish(id:id);return}
                    }
                    if error != nil {
                        if self.transcript.isEmpty {self.cancelRequest();self.emit("error",id:id,extra:["error":"no-speech"])}
                        else {self.finish(id:id)}
                    }
                }
            }
            sink.set(request)
            emit("start",id:id)
            deadline=Timer.scheduledTimer(withTimeInterval:45,repeats:false){[weak self] _ in
                Task{@MainActor in
                    guard let self,self.requestID==id else{return}
                    if self.transcript.isEmpty{self.cancelRequest();self.emit("error",id:id,extra:["error":"no-speech"])}else{self.finish(id:id)}
                }
            }
        } catch {fail("audio-capture",error.localizedDescription)}
    }
    private func finish(id:Int) {
        guard requestID==id,!transcript.isEmpty else{return}
        let text=transcript
        cancelRequest()
        emit("result",id:id,extra:["transcript":text,"final":true])
    }
    func cancel(id:Int) {if requestID==id{cancelRequest()}}
    private func cancelRequest() {
        generation += 1;sink.set(nil)
        endpoint?.invalidate();endpoint=nil;deadline?.invalidate();deadline=nil
        requestID=nil;request?.endAudio();request=nil;task?.cancel();task=nil;recognizer=nil;transcript=""
    }
    func stop() {
        enabled=false;cancelRequest()
        if let engine {engine.inputNode.removeTap(onBus:0);engine.stop()}
        engine=nil;onActive?(false)
        try? AVAudioSession.sharedInstance().setActive(false,options:.notifyOthersOnDeactivation)
    }
    func fail(_ code:String,_ message:String) {
        guard enabled else{return}
        let id=requestID
        stop()
        // Also notify during prompt playback, when no request is outstanding.
        onEvent?(["type":"native-voice-stopped","message":message])
        if let id {emit("error",id:id,extra:["error":code,"message":message])}
    }
    private func emit(_ event:String,id:Int,extra:[String:Any]=[:]) {
        onEvent?(["type":"native-voice-event","event":event,"id":id,"expiresAt":Date().timeIntervalSince1970*1000+2000].merging(extra){_,new in new})
    }
    deinit {observers.forEach(NotificationCenter.default.removeObserver)}
}
