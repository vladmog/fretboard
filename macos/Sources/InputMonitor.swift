import AppKit

func inputDB(_ level: Double) -> Double { max(-90,20*log10(max(level,0.000001))) }

final class InputPlot: NSView {
    var snapshot: InputDiagnostics? { didSet { needsDisplay=true } }
    var history=[Double]()
    override var isFlipped: Bool { true }
    override func draw(_ dirtyRect: NSRect) {
        NSColor.controlBackgroundColor.setFill(); bounds.fill()
        guard let d=snapshot else { return }
        let width=bounds.width-24
        func x(_ level: Double)->CGFloat { 12+width*CGFloat((max(-72,inputDB(level))+72)/72) }
        for (i,level) in d.levels.prefix(2).enumerated() {
            let y=CGFloat(i)*24+8
            NSColor.separatorColor.setFill(); NSRect(x:12,y:y,width:width,height:14).fill()
            (d.peaks[i]>=0.98 ? NSColor.systemRed : i==d.selectedChannel ? NSColor.systemGreen : NSColor.systemGray).setFill()
            NSRect(x:12,y:y,width:max(1,x(level)-12),height:14).fill()
            NSColor.labelColor.setFill(); NSRect(x:min(bounds.width-14,x(d.peaks[i])),y:y,width:2,height:14).fill()
            NSColor.systemOrange.setFill(); NSRect(x:x(d.threshold),y:y-2,width:2,height:18).fill()
        }
        let top=CGFloat(min(2,d.levels.count))*24+16
        let graphHeight: CGFloat=70
        NSColor.separatorColor.setStroke()
        let line=NSBezierPath(); line.move(to:NSPoint(x:12,y:top+graphHeight/2)); line.line(to:NSPoint(x:bounds.width-12,y:top+graphHeight/2)); line.stroke()
        let amplitude=max(0.02,Double(d.waveform.map{abs($0)}.max() ?? 0))
        NSColor.systemBlue.setStroke()
        let wave=NSBezierPath()
        for (i,v) in d.waveform.enumerated() {
            let p=NSPoint(x:12+width*CGFloat(i)/CGFloat(max(1,d.waveform.count-1)),y:top+graphHeight/2-CGFloat(Double(v)/amplitude)*graphHeight/2)
            if i==0 { wave.move(to:p) } else { wave.line(to:p) }
        }
        wave.stroke()
        let bottom=top+100
        let path=NSBezierPath()
        for (i,v) in history.enumerated() {
            let p=NSPoint(x:12+width*CGFloat(i)/99,y:bottom+70-CGFloat((max(-72,inputDB(v))+72)/72)*70)
            if i==0 { path.move(to:p) } else { path.line(to:p) }
        }
        NSColor.systemGreen.setStroke(); path.stroke()
        let thresholdY=bottom+70-CGFloat((max(-72,inputDB(d.threshold))+72)/72)*70
        NSColor.systemOrange.setStroke(); let threshold=NSBezierPath(); threshold.move(to:NSPoint(x:12,y:thresholdY)); threshold.line(to:NSPoint(x:bounds.width-12,y:thresholdY)); threshold.stroke()
    }
}

final class InputMonitor: NSObject {
    private var window: NSWindow?
    private let device=NSTextField(wrappingLabelWithString:"Your instrument input")
    private let headline=NSTextField(wrappingLabelWithString:"Ready when you are")
    private let action=NSTextField(wrappingLabelWithString:"Open the audio controls at the right edge of Fretboard and click Start audio.")
    private let sound=NSTextField(wrappingLabelWithString:"1. Sound: not listening yet")
    private let recognized=NSTextField(wrappingLabelWithString:"2. Note: none yet")
    private let lastSent=NSTextField(wrappingLabelWithString:"3. Last note sent to game: none yet")
    private let game=NSTextField(wrappingLabelWithString:"Game: start an exercise to use your notes.")
    private let meter=NSProgressIndicator()
    private let details=NSStackView()
    private let levels=NSTextField(wrappingLabelWithString:"")
    private let detection=NSTextField(wrappingLabelWithString:"")
    private let plot=InputPlot()
    private var feedback=InputFeedback()
    private var timer: Timer?
    private var lastUpdate=0.0, running=false
    func show() {
        if let window { window.makeKeyAndOrderFront(nil); return }
        let stack=NSStackView(); stack.orientation = .vertical; stack.alignment = .leading; stack.spacing=14
        func add(_ view: NSView) { stack.addArrangedSubview(view); view.widthAnchor.constraint(equalToConstant:440).isActive=true }
        headline.font = .boldSystemFont(ofSize:24); add(headline)
        action.font = .systemFont(ofSize:15); add(action); action.heightAnchor.constraint(equalToConstant:64).isActive=true
        device.textColor = .secondaryLabelColor; add(device)
        add(sound)
        meter.isIndeterminate=false; meter.minValue=0; meter.maxValue=1; meter.style = .bar; add(meter)
        add(NSTextField(labelWithString:"Quiet                                                        Strong"))
        add(recognized); add(lastSent)
        add(game); game.heightAnchor.constraint(equalToConstant:48).isActive=true
        add(NSTextField(wrappingLabelWithString:"“Sent” means the game received your note. It does not mean the answer was correct."))
        let toggle=NSButton(checkboxWithTitle:"Show technical details",target:self,action:#selector(toggleDetails(_:))); add(toggle)
        details.orientation = .vertical; details.alignment = .leading; details.spacing=8
        for view in [levels,plot,detection] { details.addArrangedSubview(view); view.widthAnchor.constraint(equalToConstant:440).isActive=true }
        plot.heightAnchor.constraint(equalToConstant:230).isActive=true
        levels.heightAnchor.constraint(equalToConstant:60).isActive=true
        detection.heightAnchor.constraint(equalToConstant:45).isActive=true
        add(details); details.isHidden=true
        let root=NSView(); root.addSubview(stack); stack.translatesAutoresizingMaskIntoConstraints=false
        NSLayoutConstraint.activate([stack.leadingAnchor.constraint(equalTo:root.leadingAnchor,constant:20),stack.trailingAnchor.constraint(equalTo:root.trailingAnchor,constant:-20),stack.topAnchor.constraint(equalTo:root.topAnchor,constant:20),stack.bottomAnchor.constraint(equalTo:root.bottomAnchor,constant:-20)])
        let controller=NSViewController(); controller.view=root
        let window=NSWindow(contentViewController:controller); window.title="Fretboard · Input monitor"
        window.styleMask=[.titled,.closable,.miniaturizable]; window.isReleasedWhenClosed=false
        window.setContentSize(root.fittingSize); window.center(); window.makeKeyAndOrderFront(nil); self.window=window
        timer=Timer.scheduledTimer(withTimeInterval:0.5,repeats:true) { [weak self] _ in
            guard let self, self.running, ProcessInfo.processInfo.systemUptime-self.lastUpdate>1.5 else { return }
            self.headline.stringValue="Audio isn't reaching the app"
            self.action.stringValue="Stop and start audio. If this continues, reconnect your interface and refresh the device list."
            self.sound.stringValue="1. Sound: connection interrupted"; self.recognized.stringValue="2. Note: waiting for audio"
            self.meter.doubleValue=0; self.plot.snapshot=nil
        }
    }
    @objc private func toggleDetails(_ sender: NSButton) {
        details.isHidden=sender.state != .on
        if let root=window?.contentView { root.layoutSubtreeIfNeeded(); window?.setContentSize(root.fittingSize) }
    }
    func start(device: String, channel: Int) {
        self.device.stringValue="\(device) · input channel \(channel+1)"
        feedback=InputFeedback()
        running=true; lastUpdate=ProcessInfo.processInfo.systemUptime
        plot.history=[]; plot.snapshot=nil; meter.doubleValue=0
        headline.stringValue="Play a note"; action.stringValue="Play one string and let it ring briefly. This window will tell you what the app hears."
        sound.stringValue="1. Sound: connecting…"; recognized.stringValue="2. Note: none yet"
        lastSent.stringValue="3. Last note sent to game: none yet"; game.stringValue="Game: start an exercise to use your notes."
    }
    func stop() {
        running=false; plot.snapshot=nil; meter.doubleValue=0
        headline.stringValue="Listening is off"; action.stringValue="Click Start audio in Fretboard's audio controls to listen again."
        sound.stringValue="1. Sound: not listening"; recognized.stringValue="2. Note: not listening"
    }
    @discardableResult func receive(_ d: InputDiagnostics) -> String {
        guard running else { return headline.stringValue }
        lastUpdate=ProcessInfo.processInfo.systemUptime
        let guidance=feedback.update(d,now:lastUpdate)
        headline.stringValue=guidance.title; action.stringValue=guidance.action
        sound.stringValue="1. \(guidance.sound)"; recognized.stringValue="2. \(guidance.note)"
        meter.doubleValue=max(0,min(1,(inputDB(d.levels[d.selectedChannel])+72)/72))
        levels.stringValue=d.levels.prefix(2).enumerated().map { i,level in
            String(format:"Channel %d: RMS %+.1f dB · peak %+.1f dB",i+1,inputDB(level),inputDB(d.peaks[i]))
        }.joined(separator:"\n")+String(format:"\nGate %+.1f dB · %.0f Hz",inputDB(d.threshold),d.sampleRate)
        plot.history.append(d.levels[d.selectedChannel]); if plot.history.count>100 { plot.history.removeFirst() }; plot.snapshot=d
        detection.stringValue="\(d.stage)\n\(d.sentCount) notes sent · pitch confidence \(Int(max(0,d.analysis?.confidence ?? 0)*100))%"
        return guidance.title
    }
    func sent(_ pitch: Pitch) {
        feedback.sent(pitch,now:ProcessInfo.processInfo.systemUptime)
        lastSent.stringValue="3. Last note sent to game: \(noteName(pitch.midi))"
    }
    func response(_ text: String) { game.stringValue="Game: \(text)" }
    deinit { timer?.invalidate() }
}
