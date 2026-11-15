import SwiftUI
import AVFoundation
import WebKit

@MainActor final class PhoneModel: ObservableObject {
    let host=WebHost(root:Bundle.main.resourceURL!.appendingPathComponent("web"))
    private let capture=PhoneAudioCapture()
    private let playback=BackgroundPlayback()
    private let speechInput=PhoneSpeechInput()
    private var voiceSession=false
    private var voiceRequestGeneration=0
    private var backgroundAudioActive:Bool {running || voiceSession}
    private var allowsBackground:Bool {backgroundPractice || voiceSession}
    @Published var backgroundPractice=false
    private var inBackground=false
    private var backgroundToken=0
    private var lastGameReply=0.0
    private var backgroundTimer: Timer?
    func updateBackgroundMode() {
        host.webView.configuration.preferences.inactiveSchedulingPolicy = allowsBackground ? .none : .suspend
        host.send(["type":"background-mode","enabled":allowsBackground])
        host.send(["type":"native-voices","voices":AVSpeechSynthesisVoice.speechVoices().filter{$0.language.hasPrefix("en")}.map { voice in
            ["voiceURI":voice.identifier,"name":voice.name + (voice.quality == .premium ? " (Premium)" : voice.quality == .enhanced ? " (Enhanced)" : ""),"lang":voice.language,"localService":true] as [String:Any]
        }])
        if !allowsBackground { playback.stop(); if inBackground { stop() } }
    }
    func sceneChanged(_ phase:ScenePhase) {
        guard phase != .inactive else { return }
        inBackground=phase == .background
        backgroundTimer?.invalidate(); backgroundTimer=nil
        backgroundToken += 1
        host.send(["type":"background-running","active":inBackground && allowsBackground && backgroundAudioActive])
        if !inBackground { return }
        guard allowsBackground && backgroundAudioActive else { stop(); return }
        lastGameReply=ProcessInfo.processInfo.systemUptime
        checkBackgroundGame()
        backgroundTimer=Timer.scheduledTimer(withTimeInterval:0.5,repeats:true) { [weak self] _ in
            Task { @MainActor in self?.checkBackgroundGame() }
        }
    }
    private func checkBackgroundGame() {
        guard inBackground && backgroundAudioActive else { return }
        if ProcessInfo.processInfo.systemUptime-lastGameReply>2 {
            stop(); headline="Locked-screen practice paused"
            guidance="The game stopped responding while locked. Unlock, then start listening again."
            return
        }
        host.send(["type":"background-ping","token":backgroundToken])
    }
    @Published var showAudio=CommandLine.arguments.contains("--show-audio-controls")
    @Published var running=false
    @Published var starting=false
    @Published var ready=false
    @Published var instrument="bass"
    @Published var inputID=""
    @Published var channel=0
    @Published var playedString=0
    @Published var inputs=[PhoneInput]()
    @Published var gateDB=20*log10(0.008)
    @Published var headline="Ready when you are"
    @Published var guidance="Connect your iRig, or use the phone microphone, then tap Start listening."
    @Published var route="No active input"
    @Published var level=0.0
    @Published var lastNote="—"
    @Published var heardNote="—"
    @Published var recentNotes=[String]()
    private var lastHeard=0.0
    @Published var gameResponse="Choose an exercise or play on the main fretboard."
    @Published var smokeResult=""
    @Published var timingSummary="Start listening to measure input timing."
    private var diagnosticRows=[String]()
    private var diagnosticStart=ProcessInfo.processInfo.systemUptime
    var diagnosticReport:String {
        "Fretboard input timing (no audio recorded)\nWindow: \(InputAnalysis.windowSize) downsampled samples; hop: \(InputAnalysis.hopSize)\nRoute: \(route); channel: \(channel+1)\nTime_s\tbuffer_frames\tsample_rate\tprocessing_ms\tqueue_ms\trms\tcandidate_midi\tconfidence\tsent_count\tstage\n"+diagnosticRows.joined(separator:"\n")
    }
    private var generation=0, previewMidi: Int?, lastPreview=0.0
    private var feedback=InputFeedback()
    private var lastBuffer=0.0
    private var timer: Timer?
    var bases: [Int] { instrument=="bass" ? [28,33,38,43] : [40,45,50,55,59,64] }
    init() {
        speechInput.onEvent = { [weak self] data in self?.host.send(data) }
        speechInput.onActive = { [weak self] active in
            guard let self else{return}
            if !active {self.voiceSession=false;self.host.webView.configuration.preferences.inactiveSchedulingPolicy = self.backgroundPractice ? .none : .suspend}
        }
        playback.onSpeechEnd = { [weak self] id,success in self?.host.send(["type":"native-speech-ended","id":id,"success":success]) }
        host.onMessage = { [weak self] data in
            guard let self else { return }
            if data["type"] as? String=="native-voice-input" { self.receiveVoiceInput(data);return }
            if data["type"] as? String=="native-playback" && (!self.inBackground || (self.allowsBackground && self.backgroundAudioActive)) { self.playback.receive(data) }
            if data["type"] as? String=="background-pong", data["token"] as? Int == self.backgroundToken, self.inBackground {
                if data["active"] as? Bool == true { self.lastGameReply=ProcessInfo.processInfo.systemUptime }
                else { self.stop() }
            }
            if data["type"] as? String=="ready" {
                self.ready=true; self.configure()
                if CommandLine.arguments.contains("--smoke-test") { self.runSmoke() }
            }
            if data["type"] as? String=="open-audio" { self.showAudio=true }
            if let instrument=data["instrument"] as? String { self.instrument=instrument; self.playedString=0; self.previewMidi=nil }
            if let response=data["status"] as? String { self.gameResponse=response }
        }
        capture.onPitch = { [weak self] pitch,sent in self?.received(pitch,sent:sent) }
        capture.onDiagnostics = { [weak self] data in
            guard let self, self.running else { return }
            self.lastBuffer=ProcessInfo.processInfo.systemUptime
            self.timingSummary=String(format:"Audio buffer %.0f ms · analysis %.1f ms · queue %.1f ms",Double(data.bufferFrames)/max(1,data.sampleRate)*1000,data.processingMs,data.queueDelayMs)
            self.diagnosticRows.append(String(format:"%.3f\t%d\t%.0f\t%.2f\t%.2f\t%.5f\t%@\t%.3f\t%d\t%@",self.lastBuffer-self.diagnosticStart,data.bufferFrames,data.sampleRate,data.processingMs,data.queueDelayMs,data.analysis?.rms ?? 0,data.analysis?.pitch.map{String($0.midi)} ?? "—",data.analysis?.confidence ?? 0,data.sentCount,data.stage))
            if self.diagnosticRows.count>750 {self.diagnosticRows.removeFirst(self.diagnosticRows.count-750)}
            if self.lastBuffer-self.lastHeard>0.35 { self.heardNote="—" }
            let message=self.feedback.update(data,now:self.lastBuffer)
            self.headline=message.title; self.guidance=message.action
            self.level=max(0,min(1,(20*log10(max(0.000001,data.levels[data.selectedChannel]))+72)/72))
        }
        capture.onError = { [weak self] message in self?.stop(); self?.headline="Check the audio connection"; self?.guidance=message }
        refreshInputs()
        timer=Timer.scheduledTimer(withTimeInterval:0.5,repeats:true) { [weak self] _ in
            Task { @MainActor in
                guard let self, self.running, ProcessInfo.processInfo.systemUptime-self.lastBuffer>2 else { return }
                self.headline="Audio isn't reaching the app"; self.guidance="Check the cable and input channel, then stop and start listening."; self.level=0; self.heardNote="—"
                self.host.send(["type":"preview-clear"])
            }
        }
    }
    func refreshInputs() {
        guard !running && !starting else { return }
        do { try AVAudioSession.sharedInstance().setCategory(.playAndRecord,mode:.measurement,options:[.defaultToSpeaker,.mixWithOthers,.allowBluetoothA2DP]) }
        catch { guidance=error.localizedDescription }
        inputs=(AVAudioSession.sharedInstance().availableInputs ?? []).map { PhoneInput(id:$0.uid,name:$0.portName) }
        if !inputID.isEmpty && !inputs.contains(where:{$0.id==inputID}) { inputID="" }
    }
    func configure() {
        playedString=0; previewMidi=nil
        host.send(["type":"preview-clear"])
        host.send(["type":"configure","instrument":instrument,"platform":"ios"])
        host.send(["type":"native-voice-capability","enabled":true])
        updateBackgroundMode()
        host.send(["type":"listening","active":running])
    }
    func updateGate() { capture.setThreshold(pow(10,gateDB/20)) }
    func toggle() {
        if running || starting { stop(); return }
        if voiceSession {speechInput.fail("audio-capture","Instrument listening started. Resume voice to switch back.")}
        generation += 1; let token=generation
        starting=true; headline="Preparing audio"
        AVAudioApplication.requestRecordPermission { [weak self] granted in
            Task { @MainActor in
                guard let self, self.generation==token else { return }
                guard granted else { self.starting=false; self.headline="Microphone permission is off"; self.guidance="Allow microphone access for Fretboard in iPhone Settings. This permission also covers your iRig."; return }
                self.capture.start(inputID:self.inputID,channel:self.channel,threshold:pow(10,self.gateDB/20)) { [weak self] error,route in
                    guard let self, self.generation==token else { return }
                    self.starting=false
                    if let error { self.headline="Couldn't start listening"; self.guidance=error; return }
                    self.host.send(["type":"listening","active":true])
                    self.running=true; self.route=route; self.feedback=InputFeedback(); self.lastNote="—"; self.heardNote="—"; self.recentNotes=[]
                    self.lastBuffer=ProcessInfo.processInfo.systemUptime
                    self.headline="Play a note"; self.guidance="Play one string and let it ring briefly."
                    self.inputs=(AVAudioSession.sharedInstance().availableInputs ?? []).map { PhoneInput(id:$0.uid,name:$0.portName) }
                }
            }
        }
    }
    private func receiveVoiceInput(_ data:[String:Any]) {
        switch data["action"] as? String {
        case "session":
            let enabled=data["enabled"] as? Bool == true
            voiceSession=enabled
            if !enabled {voiceRequestGeneration += 1;speechInput.stop()}
            updateBackgroundMode()
        case "listen":
            guard voiceSession,let id=data["id"] as? Int else{return}
            let phraseGap=data["phraseGap"] as? Double ?? 1.2
            voiceRequestGeneration += 1;let token=voiceRequestGeneration
            if running || starting {
                generation += 1;running=false;starting=false
                host.send(["type":"listening","active":false]);host.send(["type":"preview-clear"])
                capture.stop { [weak self] in
                    guard let self,self.voiceSession,self.voiceRequestGeneration==token else{return}
                    self.speechInput.listen(id:id,phraseGap:phraseGap)
                }
            }else{speechInput.listen(id:id,phraseGap:phraseGap)}
        case "cancel":
            voiceRequestGeneration += 1
            if let id=data["id"] as? Int {speechInput.cancel(id:id)}
        default:break
        }
    }
    func stop() {
        voiceRequestGeneration += 1
        if voiceSession {speechInput.fail("audio-capture","Listening stopped. Tap Resume voice when ready.")}
        voiceSession=false
        host.webView.configuration.preferences.inactiveSchedulingPolicy = backgroundPractice ? .none : .suspend

        backgroundTimer?.invalidate(); backgroundTimer=nil; backgroundToken += 1; playback.stop()
        host.send(["type":"background-running","active":false])
        host.send(["type":"listening","active":false])
        generation += 1; starting=false; running=false; capture.stop(); previewMidi=nil; level=0
        heardNote="—"; lastNote="—"; recentNotes=[]
        host.send(["type":"preview-clear"])
        headline="Listening is off"; guidance="Tap Start listening when you're ready."
    }
    private func received(_ pitch: Pitch?, sent: Bool) {
        guard running, let pitch else { return }
        let now=ProcessInfo.processInfo.systemUptime
        lastHeard=now; heardNote=noteName(pitch.midi)
        if sent {
            recentNotes.append(noteName(pitch.midi))
            recentNotes=Array(recentNotes.suffix(6))
        }
        if sent { previewMidi=pitch.midi; feedback.sent(pitch,now:now); lastNote=noteName(pitch.midi) }
        if previewMidi==pitch.midi && (sent || now-lastPreview>=0.1) {
            lastPreview=now; host.send(["type":"preview","midi":pitch.midi,"instrument":instrument])
        }
        guard sent else { return }
        host.send(["type":"note","midi":pitch.midi,"instrument":instrument,"expiresAt":Date().timeIntervalSince1970*1000+1500])
        let positions=pitchPositions(midi:pitch.midi,bases:bases,string:playedString==0 ? nil:playedString)
        if positions.count==1 { let p=positions[0]; host.send(["type":"position","midi":pitch.midi,"string":p.string,"fret":p.fret,"instrument":instrument,"expiresAt":Date().timeIntervalSince1970*1000+1500]) }
    }
    func send(_ type: String) { host.send(["type":type]) }
    private func runSmoke() {
        // Smoke tests play silent fixtures but never capture live input.
        try? AVAudioSession.sharedInstance().setCategory(.playback,mode:.default,options:[.mixWithOthers])
        guard let url=Bundle.main.url(forResource:"smoke",withExtension:"js"), let script=try? String(contentsOf:url) else { smokeResult="Missing smoke test"; return }
        let phoneScript = """
        const result = await \(script);
        const transport=await import('./static/js/core/native-playback.js');
        const sound=await import('./static/js/core/sound.js');
        const session=await import('./static/js/games/session.js');
        const soundEnabled=session.gameState.soundEnabled;session.gameState.soundEnabled=true;
        const {createIntervalVoice}=await import('./static/js/games/interval-voice.js');
        transport.configureNativePlayback(true);
        let callbacks,index=0,feedback;
        const controller={enabled:true,say:(...args)=>{feedback=args;}};
        sound.setNoteLevel(0);
        try {
            createIntervalVoice({getState:()=>({currentRoot:'C',currentRootIndex:0,activeMode:'chord-builder',chordNotes:[0,4,7],currentDegreeIndex:index,answered:index===3}),question:()=>'',submit:()=>index++,next(){},restart(){},roundSounds(){},inputFactory:o=>(callbacks=o,controller),wait:async()=>{}});
            callbacks.onSequence([{note:0,spelling:'C'},{note:4,spelling:'E'},{note:7,spelling:'G'}]);
            await feedback[2](()=>true);
            await new Promise(resolve=>setTimeout(resolve,250));
            result.spokenChordSubmitted=index===3;
        } finally {sound.setNoteLevel(1);session.gameState.soundEnabled=soundEnabled;transport.configureNativePlayback(false);}
        const panel = document.querySelector('#info-panel');
        const metrics = () => ({height: panel.getBoundingClientRect().height, bottom: panel.getBoundingClientRect().bottom, paddingBottom: getComputedStyle(panel).paddingBottom, viewport: innerHeight});
        result.nativeLayout = metrics();
        document.documentElement.classList.add('standalone');
        result.pwaLayout = metrics();
        document.documentElement.classList.remove('standalone');
        if (Math.abs(result.nativeLayout.height-result.pwaLayout.height)>1 || Math.abs(result.nativeLayout.bottom-result.pwaLayout.bottom)>1) throw new Error('Native reference panel differs from PWA spacing');
        const audio = document.querySelector('#app-settings .native-audio-controls');
        if (!audio) throw new Error('Audio settings button missing');
        audio.click();
        await new Promise(resolve => setTimeout(resolve, 150));
        return result;
        """
        host.webView.callAsyncJavaScript(phoneScript,arguments:[:],in:nil,in:.page) { [weak self] result in
            var output: [String:Any]
            switch result {
            case .success(let value): output=value as? [String:Any] ?? ["error":"Invalid result"]
            case .failure(let error): output=["error":String(describing:(error as NSError).userInfo)]
            }
            output["renderedChordPlaybackPassed"] = (self?.playback.renderedChordStarts ?? 0)>0
            if output["renderedChordPlaybackPassed"] as? Bool != true && output["error"] == nil {output["error"]="Rendered spoken chord did not start native playback"}
            output["audioSettingsOpened"] = self?.showAudio == true
            if self?.showAudio != true && output["error"] == nil { output["error"] = "Settings did not open native audio controls" }
            self?.showAudio=false
            if let self {
                self.running=true; self.lastNote="—"; self.recentNotes=[]
                let pitch=Pitch(midi:40,frequency:82.41,cents:0,confidence:0.99,rms:0.1)
                self.received(pitch,sent:false)
                let candidatePassed=self.heardNote==noteName(40) && self.lastNote=="—" && self.recentNotes.isEmpty
                for _ in 0..<8 { self.received(pitch,sent:true) }
                output["liveNoteMonitorPassed"]=candidatePassed && self.lastNote==noteName(40) && self.recentNotes.count==6
                self.stop()
            }
            let target=FileManager.default.urls(for:.documentDirectory,in:.userDomainMask)[0].appendingPathComponent("smoke.json")
            if let data=try? JSONSerialization.data(withJSONObject:output,options:[.prettyPrinted,.sortedKeys]) { try? data.write(to:target) }
            if CommandLine.arguments.contains("--layout-comparison") { self?.captureLayoutComparison() }
            if CommandLine.arguments.contains("--phrase-trail-preview") {
                self?.host.webView.evaluateJavaScript("const picker=document.getElementById('mode-select');picker.value='phrase-trail';picker.dispatchEvent(new Event('change',{bubbles:true}));document.dispatchEvent(new CustomEvent('fretboard-instrument',{detail:{type:'note',midi:43,instrument:'bass'}}));",completionHandler:nil)
            }
            if CommandLine.arguments.contains("--gauntlet-results") {
                self?.host.webView.evaluateJavaScript("const picker=document.getElementById('games-select'); document.getElementById('mode-select').value='games'; document.getElementById('mode-select').dispatchEvent(new Event('change',{bubbles:true})); picker.value='gauntlet'; picker.dispatchEvent(new Event('change',{bubbles:true})); [...document.querySelectorAll('#game-content button')].find(b=>b.textContent==='Last results')?.click();",completionHandler:nil)
            }
            self?.smokeResult=output["error"] as? String ?? "Smoke check finished"
        }
    }
    // Capture the same WebKit viewport with native and PWA CSS for comparison.
    // This emulates PWA styling; it does not launch an installed Safari PWA.
    private func captureLayoutComparison() {
        let directory=FileManager.default.urls(for:.documentDirectory,in:.userDomainMask)[0]
        host.webView.takeSnapshot(with:nil) { [weak self] image,_ in
            try? image?.pngData()?.write(to:directory.appendingPathComponent("native-layout.png"))
            self?.host.webView.evaluateJavaScript("document.documentElement.classList.remove('native-ios'); document.documentElement.classList.add('standalone')") { _,_ in
                self?.host.webView.takeSnapshot(with:nil) { image,_ in
                    try? image?.pngData()?.write(to:directory.appendingPathComponent("pwa-layout.png"))
                    self?.host.webView.evaluateJavaScript("document.documentElement.classList.remove('standalone'); document.documentElement.classList.add('native-ios')",completionHandler:nil)
                }
            }
        }
    }
    deinit { timer?.invalidate() }
}
