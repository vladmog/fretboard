import AppKit
import AVFoundation

final class AppDelegate: NSObject, NSApplicationDelegate {
    var window: NSWindow!, host: WebHost!
    let capture=Capture(), inputMonitor=InputMonitor()
    let input=NSPopUpButton(), channel=NSPopUpButton(), instrument=NSPopUpButton(), stringLock=NSPopUpButton()
    let status=NSTextField(wrappingLabelWithString:"Connect your iRig, then Start audio.")
    let note=NSTextField(labelWithString:"—"), feedback=NSTextField(wrappingLabelWithString:"Open Games and start an exercise.")
    let gate=NSSlider(value:20*log10(0.008),minValue:-72,maxValue:-24,target:nil,action:nil)
    let gateLabel=NSTextField(labelWithString:"Ignore background noise · lower for quiet notes")
    let inputLevel=NSTextField(wrappingLabelWithString:"Input level: stopped")
    let startButton=NSButton(title:"Start audio",target:nil,action:nil)
    var audioDevices=[AVCaptureDevice](), running=false, starting=false, startGeneration=0
    private var previewMidi: Int?, lastPreviewTime=0.0
    var bases: [Int] { instrument.indexOfSelectedItem==0 ? [28,33,38,43] : [40,45,50,55,59,64] }
    func applicationDidFinishLaunching(_ notification: Notification) {
        host=WebHost(root:Bundle.main.resourceURL!.appendingPathComponent("web"))
        window=NSWindow(contentRect:NSRect(x:0,y:0,width:1420,height:900),styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        window.title="Fretboard · Audio Practice"; window.minSize=NSSize(width:1050,height:760)
        let sidebar=NSStackView(); sidebar.orientation = .vertical; sidebar.alignment = .leading; sidebar.spacing=10
        sidebar.edgeInsets=NSEdgeInsets(top:16,left:16,bottom:16,right:16)
        sidebar.widthAnchor.constraint(equalToConstant:370).isActive=true
        func add(_ view: NSView) { sidebar.addArrangedSubview(view); view.widthAnchor.constraint(equalTo:sidebar.widthAnchor,constant:-32).isActive=true }
        func label(_ text: String) { add(NSTextField(wrappingLabelWithString:text)) }
        label("INSTRUMENT AUDIO")
        instrument.addItems(withTitles:["Bass · E1 A1 D2 G2","Guitar · E2 A2 D3 G3 B3 E4"])
        instrument.target=self; instrument.action=#selector(instrumentChanged); add(instrument)
        label("Input"); add(input)
        channel.addItems(withTitles:["Input channel 1","Input channel 2"]); add(channel)
        add(NSButton(title:"Refresh devices",target:self,action:#selector(refreshDevices)))
        startButton.target=self; startButton.action=#selector(toggleCapture); add(startButton)
        add(NSButton(title:"Show input monitor",target:self,action:#selector(showInputMonitor))); add(inputLevel)
        label("Played string (needed when a pitch has multiple positions)")
        stringLock.target=self; stringLock.action=#selector(lockChanged); add(stringLock); updateStrings()
        add(gateLabel); gate.target=self; gate.action=#selector(gateChanged); gate.isContinuous=true; add(gate)
        note.font=NSFont.monospacedSystemFont(ofSize:22,weight:.semibold); add(note); add(status)
        add(NSButton(title:"Submit chord / arpeggio",target:self,action:#selector(commitChord)))
        add(NSButton(title:"Clear played chord",target:self,action:#selector(clearChord)))
        add(NSButton(title:"Next question",target:self,action:#selector(nextQuestion)))
        add(feedback)
        label("Games listen to the clean instrument input. Use your standalone amp app to hear yourself. Game sounds use the macOS system output. After answering, mute briefly and pluck any note to advance.")
        let scroll=NSScrollView(); scroll.hasVerticalScroller=true; scroll.documentView=sidebar
        sidebar.translatesAutoresizingMaskIntoConstraints=false
        sidebar.topAnchor.constraint(equalTo:scroll.contentView.topAnchor).isActive=true
        sidebar.leadingAnchor.constraint(equalTo:scroll.contentView.leadingAnchor).isActive=true
        window.contentView=AudioDrawer(content:host.webView,drawer:scroll); window.center(); window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps:true)
        let menu=NSMenu(), appMenu=NSMenu(), item=NSMenuItem(); item.submenu=appMenu; menu.addItem(item)
        appMenu.addItem(withTitle:"Quit Fretboard",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q"); NSApp.mainMenu=menu
        refreshDevices()
        if CommandLine.arguments.contains("--input-monitor") { inputMonitor.show() }
        if CommandLine.arguments.contains("--monitor-preview") { previewInputMonitor(inputMonitor) }
        capture.onDiagnostics = { [weak self] data in
            guard let self, self.running else { return }
            self.inputLevel.stringValue=self.inputMonitor.receive(data)
        }
        capture.onPitch = { [weak self] pitch,onset in self?.received(pitch,onset:onset) }
        capture.onError = { [weak self] error in self?.stop(); self?.status.stringValue=error }
        host.onMessage = { [weak self] data in
            guard let self else { return }
            if data["type"] as? String=="ready" {
                self.sendInstrument()
                if CommandLine.arguments.contains("--smoke-test") { runSmokeTest(self.host,window:self.window) }
            }
            if let text=data["status"] as? String { self.feedback.stringValue=text; self.inputMonitor.response(text) }
            if let name=data["instrument"] as? String {
                let index=name=="bass" ? 0 : 1
                if self.instrument.indexOfSelectedItem != index { self.instrument.selectItem(at:index); self.updateStrings() }
            }
        }
    }
    @objc func refreshDevices() {
        guard !running && !starting else { return }
        let oldInput=input.titleOfSelectedItem
        audioDevices=Capture.devices()
        input.removeAllItems(); input.addItems(withTitles:audioDevices.map(\.localizedName))
        if let oldInput, input.itemTitles.contains(oldInput) { input.selectItem(withTitle:oldInput) }
        else if let i=audioDevices.firstIndex(where:{$0.localizedName.lowercased().contains("irig")}) { input.selectItem(at:i) }
    }
    @objc func toggleCapture() {
        if running || starting { stop(); return }
        guard audioDevices.indices.contains(input.indexOfSelectedItem) else { status.stringValue="Connect iRig and refresh devices."; return }
        startGeneration += 1; let token=startGeneration
        starting=true; startButton.title="Cancel start"; setDeviceControls(false)
        Task { @MainActor in
            let granted=await AVCaptureDevice.requestAccess(for:.audio)
            guard token==self.startGeneration else { return }
            guard granted else { self.stop(); self.status.stringValue="Allow Fretboard in System Settings → Privacy & Security → Microphone."; return }
            self.beginInput()
        }
    }
    func beginInput() {
        starting=false; running=true; startButton.title="Stop audio"
        host.send(["type":"listening","active":true])
        inputMonitor.start(device:audioDevices[input.indexOfSelectedItem].localizedName,channel:channel.indexOfSelectedItem)
        capture.start(audio:audioDevices[input.indexOfSelectedItem],channel:channel.indexOfSelectedItem,noiseGate:pow(10,gate.doubleValue/20))
        status.stringValue="Listening to clean input."
    }
    func setDeviceControls(_ enabled: Bool) { [input,channel].forEach { $0.isEnabled=enabled } }
    func stop() {
        host.send(["type":"listening","active":false])
        previewMidi=nil; host.send(["type":"preview-clear"])
        startGeneration += 1; starting=false; running=false; capture.stop(); inputMonitor.stop(); inputLevel.stringValue="Input level: stopped"
        startButton.title="Start audio"; setDeviceControls(true); note.stringValue="—"; status.stringValue="Stopped."
    }
    @objc func showInputMonitor() { inputMonitor.show() }
    @objc func gateChanged() {
        capture.setNoiseGate(pow(10,gate.doubleValue/20))
        gateLabel.stringValue="Ignore background noise · adjusts as you slide"
    }
    @objc func instrumentChanged() { updateStrings(); sendInstrument() }
    func sendInstrument() { previewMidi=nil; host.send(["type":"preview-clear"]); host.send(["type":"configure","instrument":bases.count==4 ? "bass":"guitar"]); host.send(["type":"listening","active":running]) }
    func updateStrings() { stringLock.removeAllItems(); stringLock.addItem(withTitle:"Auto · only unique pitch positions"); for i in 1...bases.count { stringLock.addItem(withTitle:"String \(i) (1 = highest)") } }
    @objc func lockChanged() {}
    func received(_ pitch: Pitch?, onset: Bool) {
        guard running else { return }
        guard let pitch else { note.stringValue="—"; status.stringValue="No stable pitch · see input monitor for the reason."; return }
        let names=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"]
        note.stringValue=String(format:"%@%d  %+.0f¢  %.1f Hz",names[pitch.midi%12],pitch.midi/12-1,pitch.cents,pitch.frequency)
        let positions=pitchPositions(midi:pitch.midi,bases:bases,string:stringLock.indexOfSelectedItem==0 ? nil:stringLock.indexOfSelectedItem)
        status.stringValue="Clean input · \(Int(pitch.confidence*100))% · \(positions.map { "S\($0.string)/F\($0.fret)" }.joined(separator:" · "))\n\(positions.count==1 ? "Position resolved" : "Choose the played string for position games")"
        let instrument=bases.count==4 ? "bass":"guitar"
        if onset { previewMidi=pitch.midi }
        let now=ProcessInfo.processInfo.systemUptime
        if previewMidi==pitch.midi && (onset || now-lastPreviewTime>=0.1) {
            lastPreviewTime=now
            host.send(["type":"preview","midi":pitch.midi,"instrument":instrument])
        }
        guard onset else { return }
        inputMonitor.sent(pitch)
        host.send(["type":"note","midi":pitch.midi,"instrument":instrument])
        if positions.count==1 { let p=positions[0]; host.send(["type":"position","midi":pitch.midi,"string":p.string,"fret":p.fret,"instrument":instrument]) }
    }
    @objc func commitChord() { host.send(["type":"commit"]) }
    @objc func clearChord() { host.send(["type":"clear"]) }
    @objc func nextQuestion() { host.send(["type":"next"]) }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { capture.stop() }
}
