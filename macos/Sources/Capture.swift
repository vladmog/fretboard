import AVFoundation

final class Capture: NSObject, AVCaptureAudioDataOutputSampleBufferDelegate {
    let audioSession=AVCaptureSession()
    private let control=DispatchQueue(label:"fretboard.capture.control")
    private let audioQueue=DispatchQueue(label:"fretboard.capture.audio",qos:.userInitiated)
    var onPitch: ((Pitch?,Bool)->Void)?
    var onDiagnostics: ((InputDiagnostics)->Void)?
    var onError: ((String)->Void)?
    private var analyzer=InputAnalysis(), channel=0, noiseGate=0.008
    private var reportedFormatError=false, lastMeterTime=0.0
    func setNoiseGate(_ value: Double) { audioQueue.async { self.noiseGate=value } }
    override init() {
        super.init()
        NotificationCenter.default.addObserver(self,selector:#selector(runtimeError(_:)),name:.AVCaptureSessionRuntimeError,object:audioSession)
        NotificationCenter.default.addObserver(self,selector:#selector(disconnected(_:)),name:AVCaptureDevice.wasDisconnectedNotification,object:nil)
    }
    @objc private func runtimeError(_ note: Notification) {
        let message=(note.userInfo?[AVCaptureSessionErrorKey] as? Error)?.localizedDescription ?? "Audio capture interrupted. Stop and refresh devices."
        DispatchQueue.main.async { self.onError?(message) }
    }
    @objc private func disconnected(_ note: Notification) {
        guard let device=note.object as? AVCaptureDevice, device.hasMediaType(.audio) else { return }
        DispatchQueue.main.async { self.onError?("Audio device disconnected. Stop, refresh devices, and start again.") }
    }
    static func devices() -> [AVCaptureDevice] {
        AVCaptureDevice.DiscoverySession(deviceTypes:[.microphone,.external],mediaType:.audio,position:.unspecified).devices
    }
    func start(audio: AVCaptureDevice, channel: Int, noiseGate: Double) {
        control.async {
            self.stopSession()
            self.audioQueue.sync { self.analyzer=InputAnalysis(); self.channel=channel; self.noiseGate=noiseGate; self.reportedFormatError=false; self.lastMeterTime=0 }

            do {
                self.audioSession.beginConfiguration()
                defer { self.audioSession.commitConfiguration() }
                let input=try AVCaptureDeviceInput(device:audio)
                guard self.audioSession.canAddInput(input) else { throw self.captureError("Could not open the selected input.") }
                self.audioSession.addInput(input)
                let output=AVCaptureAudioDataOutput()
                output.audioSettings=[AVFormatIDKey:kAudioFormatLinearPCM,AVSampleRateKey:48000,AVLinearPCMBitDepthKey:32,AVLinearPCMIsFloatKey:true,AVLinearPCMIsNonInterleaved:false,AVLinearPCMIsBigEndianKey:false]
                output.setSampleBufferDelegate(self,queue:self.audioQueue)
                guard self.audioSession.canAddOutput(output) else { throw self.captureError("Audio capture output unavailable.") }
                self.audioSession.addOutput(output)
            } catch {
                self.stopSession()
                DispatchQueue.main.async { self.onError?(error.localizedDescription) }
                return
            }
            self.audioSession.startRunning()
        }
    }
    func stop() { control.async { self.stopSession() } }
    private func stopSession() {
        audioSession.stopRunning(); audioSession.beginConfiguration()
        audioSession.inputs.forEach { audioSession.removeInput($0) }
        audioSession.outputs.forEach { audioSession.removeOutput($0) }
        audioSession.commitConfiguration()
    }
    private func captureError(_ text: String) -> NSError { NSError(domain:"Fretboard",code:1,userInfo:[NSLocalizedDescriptionKey:text]) }
    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        guard let format=CMSampleBufferGetFormatDescription(sampleBuffer), let asbd=CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee,
              asbd.mFormatID == kAudioFormatLinearPCM, asbd.mBitsPerChannel == 32,
              asbd.mFormatFlags & kAudioFormatFlagIsFloat != 0,
              asbd.mFormatFlags & kAudioFormatFlagIsNonInterleaved == 0,
              let block=CMSampleBufferGetDataBuffer(sampleBuffer) else {
            reportAudioError("Unsupported input sample format. Try a different device or PCM format in Audio MIDI Setup.")
            return
        }
        let channels=Int(asbd.mChannelsPerFrame)
        guard channel < channels else { reportAudioError("Selected input channel is unavailable. Choose channel 1 and restart."); return }
        let size=CMBlockBufferGetDataLength(block)
        var data=[Float](repeating:0,count:size/4)
        let result=data.withUnsafeMutableBytes { CMBlockBufferCopyDataBytes(block,atOffset:0,dataLength:size,destination:$0.baseAddress!) }
        guard result == kCMBlockBufferNoErr else { return }
        guard channels>0, asbd.mSampleRate>0, !data.isEmpty else { return }
        let mono=stride(from:channel,to:data.count,by:channels).map { data[$0] }
        let events=analyzer.process(mono,sampleRate:asbd.mSampleRate,threshold:noiseGate)
        for (pitch,onset) in events { DispatchQueue.main.async { self.onPitch?(pitch,onset) } }
        let now=ProcessInfo.processInfo.systemUptime
        if now-lastMeterTime >= 0.08 {
            lastMeterTime=now
            var levels=[Double](), peaks=[Double]()
            for c in 0..<channels {
                let values=stride(from:c,to:data.count,by:channels).map { Double(data[$0]) }
                levels.append(sqrt(values.reduce(0){$0+$1*$1}/Double(max(1,values.count))))
                peaks.append(values.map{abs($0)}.max() ?? 0)
            }
            let recent=Array(mono.suffix(2048)), step=max(1,recent.count/128)
            // Min/max envelopes retain transients when the display is downsampled.
            var wave=[Float]()
            for i in stride(from:0,to:recent.count,by:step) {
                let slice=recent[i..<min(i+step,recent.count)]
                wave.append(slice.min() ?? 0); wave.append(slice.max() ?? 0)
            }
            let snapshot=InputDiagnostics(levels:levels,peaks:peaks,selectedChannel:channel,sampleRate:asbd.mSampleRate,threshold:noiseGate,waveform:wave,analysis:analyzer.last,stage:analyzer.stage,sentCount:analyzer.sentCount)
            DispatchQueue.main.async { self.onDiagnostics?(snapshot) }
        }
    }

    private func reportAudioError(_ message: String) {
        guard !reportedFormatError else { return }
        reportedFormatError=true
        DispatchQueue.main.async { self.onError?(message) }
    }
}
