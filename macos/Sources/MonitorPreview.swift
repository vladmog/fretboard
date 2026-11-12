import AppKit

// Explicit synthetic UI check; never opens an input device or records audio.
func previewInputMonitor(_ monitor: InputMonitor) {
    monitor.show(); monitor.start(device:"Synthetic preview",channel:0)
    let pitch=Pitch(midi:33,frequency:55.3,cents:9,confidence:0.97,rms:0.08)
    for i in 0..<100 {
        let rms=0.04+0.03*sin(Double(i)*0.1)
        monitor.receive(InputDiagnostics(levels:[rms,0.0001],peaks:[0.99,0.0003],selectedChannel:0,sampleRate:48000,threshold:0.008,waveform:(0..<256).map{Float(0.1*sin(Double($0)*0.13))},analysis:PitchAnalysis(pitch:pitch,rms:rms,confidence:0.97,reason:"Pitch detected"),stage:"Held note · mute briefly before repeating",sentCount:4))
    }
    monitor.sent(pitch); monitor.response("Played note submitted. Mute briefly before repeating the same note.")
    DispatchQueue.main.asyncAfter(deadline:.now()+0.4) {
        if let window=NSApp.windows.first(where:{$0.title=="Fretboard · Input monitor"}), let view=window.contentView,
           let bitmap=view.bitmapImageRepForCachingDisplay(in:view.bounds) {
            view.cacheDisplay(in:view.bounds,to:bitmap)
            if let png=bitmap.representation(using:.png,properties:[:]) { try? png.write(to:Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent("input-monitor-preview.png")) }
        }
        NSApp.terminate(nil)
    }
}
