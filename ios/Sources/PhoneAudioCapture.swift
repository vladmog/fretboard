import AVFoundation

struct PhoneInput: Identifiable { let id: String; let name: String }

// The audio callback copies a bounded number of buffers. Pitch work never runs
// on the real-time callback, and input is never connected to a speaker output.
final class PhoneAudioCapture {
    private let queue=DispatchQueue(label:"fretboard.ios.audio",qos:.userInitiated)
    private let slots=DispatchSemaphore(value:3)
    private var engine: AVAudioEngine?
    private var analyzer=InputAnalysis()
    private var callbackGeneration=0 // accessed only by the main-thread caller / deliveries
    private var generation=0, threshold=0.008, lastMeter=0.0
    private var observers=[NSObjectProtocol]()
    var onPitch: ((Pitch?,Bool)->Void)?
    var onDiagnostics: ((InputDiagnostics)->Void)?
    var onError: ((String)->Void)?
    init() {
        let center=NotificationCenter.default
        observers.append(center.addObserver(forName:AVAudioSession.interruptionNotification,object:nil,queue:nil) { [weak self] note in
            guard let value=note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, value==AVAudioSession.InterruptionType.began.rawValue else { return }
            self?.interrupt("Audio was interrupted. Tap Start listening when you're ready.")
        })
        observers.append(center.addObserver(forName:AVAudioSession.routeChangeNotification,object:nil,queue:nil) { [weak self] note in
            guard let value=note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
                  [AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue,AVAudioSession.RouteChangeReason.newDeviceAvailable.rawValue].contains(value) else { return }
            self?.interrupt("The audio connection changed. Refresh inputs, then start listening again.")
        })
        observers.append(center.addObserver(forName:AVAudioSession.mediaServicesWereResetNotification,object:nil,queue:nil) { [weak self] _ in
            self?.interrupt("iPhone audio restarted. Tap Start listening again.")
        })
    }
    private func interrupt(_ message: String) {
        queue.async {
            guard self.engine != nil else { return }
            self.stopOnQueue()
            DispatchQueue.main.async { self.onError?(message) }
        }
    }
    func setThreshold(_ value: Double) { queue.async { self.threshold=value } }
    func start(inputID: String, channel: Int, threshold: Double, completion: @escaping (String?,String)->Void) {
        callbackGeneration += 1; let callbackToken=callbackGeneration
        queue.async { [self] in
            self.stopOnQueue()
            do {
                let session=AVAudioSession.sharedInstance()
                try session.setCategory(.playAndRecord,mode:.measurement,options:[.defaultToSpeaker,.mixWithOthers,.allowBluetoothA2DP])
                try session.setPreferredSampleRate(48000)
                try session.setPreferredIOBufferDuration(0.01)
                try session.setActive(true)
                let inputs=session.availableInputs ?? []
                let selected=inputID.isEmpty ? inputs.first(where:{$0.portType == .usbAudio}) : inputs.first(where:{$0.uid==inputID})
                if !inputID.isEmpty && selected==nil { throw self.error("That input is no longer connected. Refresh inputs and select it again.") }
                try session.setPreferredInput(selected)
                let engine=AVAudioEngine(), input=engine.inputNode
                let format=input.outputFormat(forBus:0)
                guard format.sampleRate>0, format.channelCount>0, channel<Int(format.channelCount) else { throw self.error("This input does not have that channel. Try channel 1.") }
                self.threshold=threshold; self.analyzer=InputAnalysis(); self.lastMeter=0
                let token=self.generation
                input.installTap(onBus:0,bufferSize:512,format:format) { [weak self] buffer,_ in
                    guard let self, self.slots.wait(timeout:.now()) == .success else { return }
                    guard let data=buffer.floatChannelData, buffer.frameLength>0 else { self.slots.signal(); return }
                    let count=Int(buffer.frameLength), channels=Int(buffer.format.channelCount), rate=buffer.format.sampleRate
                    guard channel<channels else { self.slots.signal(); return }
                    let copied=(0..<channels).map { c in (0..<count).map { frame in
                        buffer.format.isInterleaved ? data[0][frame*channels+c] : data[c][frame]
                    } }
                    let capturedAt=ProcessInfo.processInfo.systemUptime
                    self.queue.async {
                        let analysisStarted=ProcessInfo.processInfo.systemUptime
                        defer { self.slots.signal() }
                        guard token==self.generation, self.engine != nil else { return }
                        let events=self.analyzer.process(copied[channel],sampleRate:rate,threshold:self.threshold)
                        for (pitch,sent) in events { DispatchQueue.main.async { if self.callbackGeneration==callbackToken { self.onPitch?(pitch,sent) } } }
                        let now=ProcessInfo.processInfo.systemUptime
                        if now-self.lastMeter>=0.08 {
                            self.lastMeter=now
                            let levels=copied.map { values in sqrt(values.reduce(0.0){$0+Double($1)*Double($1)}/Double(values.count)) }
                            let peaks=copied.map { Double($0.map{abs($0)}.max() ?? 0) }
                            var d=InputDiagnostics(levels:levels,peaks:peaks,selectedChannel:channel,sampleRate:rate,threshold:self.threshold,waveform:[],analysis:self.analyzer.last,stage:self.analyzer.stage,sentCount:self.analyzer.sentCount)
                            d.processingMs=(now-analysisStarted)*1000; d.queueDelayMs=(analysisStarted-capturedAt)*1000; d.bufferFrames=count
                            let diagnostics=d
                            DispatchQueue.main.async { if self.callbackGeneration==callbackToken { self.onDiagnostics?(diagnostics) } }
                        }
                    }
                }
                self.engine=engine
                try engine.start()
                let route=session.currentRoute.inputs.map(\.portName).joined(separator:", ")
                DispatchQueue.main.async { if self.callbackGeneration==callbackToken { completion(nil,route) } }
            } catch {
                self.stopOnQueue()
                DispatchQueue.main.async { if self.callbackGeneration==callbackToken { completion(error.localizedDescription,"") } }
            }
        }
    }
    func stop(completion:(()->Void)? = nil) { callbackGeneration += 1; queue.async { self.stopOnQueue(); if let completion { DispatchQueue.main.async(execute:completion) } } }
    private func stopOnQueue() {
        generation += 1
        if let engine { engine.inputNode.removeTap(onBus:0); engine.stop() }
        engine=nil
        try? AVAudioSession.sharedInstance().setActive(false,options:.notifyOthersOnDeactivation)
    }
    private func error(_ text: String)->NSError { NSError(domain:"FretboardAudio",code:1,userInfo:[NSLocalizedDescriptionKey:text]) }
    deinit { observers.forEach(NotificationCenter.default.removeObserver) }
}
