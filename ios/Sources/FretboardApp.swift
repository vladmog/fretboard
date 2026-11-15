import SwiftUI
import WebKit

// Match the shared web app’s paper background through the device safe areas.
private let paperColor = UIColor(red: 245/255, green: 244/255, blue: 239/255, alpha: 1)

@main struct FretboardPhoneApp: App {
    @StateObject private var model=PhoneModel()
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            PhoneWebView(host:model.host)
            .ignoresSafeArea(.container, edges: .bottom)
            .background(Color(uiColor: paperColor).ignoresSafeArea())
            .preferredColorScheme(.light)
            .sheet(isPresented:$model.showAudio) { AudioControls(model:model) }
            .onChange(of:phase) { _,value in model.sceneChanged(value) }
        }
    }
}
struct PhoneWebView: UIViewRepresentable {
    let host: WebHost
    func makeUIView(context:Context)->WKWebView {
        host.webView.isOpaque = false
        host.webView.backgroundColor = paperColor
        host.webView.scrollView.backgroundColor = paperColor
        host.webView.scrollView.contentInsetAdjustmentBehavior = .never
        return host.webView
    }
    func updateUIView(_ view:WKWebView,context:Context) {}
}
struct AudioControls: View {
    @ObservedObject var model: PhoneModel
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(model.headline).font(.title3.bold())
                    Text(model.guidance).font(.subheadline)
                    ProgressView(value:model.level).accessibilityLabel("Input loudness")
                    HStack { Text("Quiet"); Spacer(); Text("Strong") }.font(.caption).foregroundStyle(.secondary)
                    LabeledContent("Hearing now",value:model.heardNote)
                    LabeledContent("Last accepted note",value:model.lastNote)
                    NavigationLink("Live note monitor") { NoteMonitorPanel(model:model) }
                    if model.running { Text("Listening to: \(model.route)").font(.caption) }
                    Button(model.running ? "Stop listening" : model.starting ? "Cancel" : "Start listening",action:model.toggle)
                        .disabled(!model.ready).accessibilityIdentifier("start-listening")
                } header: { Text("Live input") }
                Section("Locked-screen practice · experimental") {
                    Toggle("Keep instrument listening when locked",isOn:$model.backgroundPractice)
                        .onChange(of:model.backgroundPractice) { _,_ in model.updateBackgroundMode() }
                    Text("For guitar or bass input, enable before starting a game. Spoken-answer practice keeps listening while locked automatically after you start voice answers. Calls and disconnected audio devices pause listening.").font(.caption)
                }
                Section("Instrument") {
                    Picker("Instrument",selection:$model.instrument) { Text("Bass").tag("bass"); Text("Guitar").tag("guitar") }
                        .onChange(of:model.instrument) { _,_ in model.configure() }
                    Picker("Input",selection:$model.inputID) {
                        Text("Automatic · prefer USB / iRig").tag("")
                        ForEach(model.inputs) { Text($0.name).tag($0.id) }
                    }.disabled(model.running || model.starting)
                    Picker("Channel",selection:$model.channel) { Text("1").tag(0); Text("2").tag(1) }.disabled(model.running || model.starting)
                    Button("Refresh inputs",action:model.refreshInputs).disabled(model.running || model.starting)
                    Text("Connect iRig HD X to your iPhone with a USB-C data cable. Start with channel 1. The active input name appears above after listening starts.").font(.caption)
                }
                Section {
                    Slider(value:$model.gateDB,in:-72 ... -24).onChange(of:model.gateDB) { _,_ in model.updateGate() }
                    Text("Move left to hear quieter notes. Move right to ignore more background noise.").font(.caption)
                } header: { Text("Ignore background noise") }
                Section("Game controls") {
                    Picker("Played string",selection:$model.playedString) {
                        Text("Auto · only unique positions").tag(0)
                        ForEach(1...model.bases.count,id:\.self) { Text("String \($0)\($0==1 ? " · highest":"")").tag($0) }
                    }
                    Text("Choose the string for games that need a specific position. Outside games, rainbow borders show every position with the exact pitch and octave.").font(.caption)
                    Button("Submit chord / arpeggio") { model.send("commit") }
                    Button("Clear played chord") { model.send("clear") }
                    Button("Next question") { model.send("next") }
                    Text(model.gameResponse).font(.caption)
                }
                Section {
                    Text("Fretboard detects clean input; it doesn't amplify or record your instrument. Game sounds use the selected Bluetooth output when available, otherwise the iPhone speaker. A connected iRig can take over output; use its headphone jack. Forcing the phone speaker can disconnect the instrument input. Headphones also keep game sounds from being detected by the phone microphone.").font(.caption)
                    Text("Instrument listening stops in the background unless enabled above. Voice answers use the phone microphone and continue while locked; pause voice answers to stop.").font(.caption)
                }
            }
            .navigationTitle("Audio controls").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement:.confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}


private struct NoteMonitorPanel: View {
    @ObservedObject var model: PhoneModel
    var body: some View {
        Form {
            Section("What the app hears") {
                LabeledContent("Heard now",value:model.heardNote).font(.title2)
                LabeledContent("Last accepted",value:model.lastNote).font(.title2)
                Text("Heard shows the detected note before the stability check. Accepted means it passed that check, not that it was the correct game answer.").font(.subheadline)
            }
            Section("Recent accepted notes · oldest first") {
                if model.recentNotes.isEmpty { Text("Play a few notes to see them here.").foregroundStyle(.secondary) }
                else {
                    Text(model.recentNotes.joined(separator:" → "))
                        .font(.title2.monospaced()).fixedSize(horizontal:false,vertical:true)
                }
                Text("The last six notes, including their octaves. Try a slow phrase, then repeat it faster and compare the sequence.").font(.subheadline)
            }
            Section("Detection timing") {
                Text(model.timingSummary).font(.caption.monospaced())
                Text("These are buffer and processing timings, not a measurement from your pluck to recognition. Share the recent log after a slow or missed note; it contains diagnostic values, not recorded audio.").font(.caption)
                ShareLink("Share recent input diagnostics",item:model.diagnosticReport)
            }
            Section("Input") {
                ProgressView(value:model.level).accessibilityLabel("Input loudness")
                Text(model.headline)
                Text(model.guidance).font(.subheadline)
                Button(model.running ? "Stop listening" : model.starting ? "Cancel" : "Start listening",action:model.toggle).disabled(!model.ready)
            }
        }
        .navigationTitle("Live note monitor")
        .navigationBarTitleDisplayMode(.inline)
    }
}
