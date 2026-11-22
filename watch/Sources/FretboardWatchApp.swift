import SwiftUI
import WatchKit

@main
struct FretboardWatchApp: App {
    var body: some Scene { WindowGroup { WatchHome() } }
}

struct WatchHome: View {
    @AppStorage("watch-circle-fifths") private var fifths = false
    private let modes = ["Intervals", "Chords", "Degree patterns"]
    private let questions: [Question] = {
        guard let url = Bundle.main.url(forResource: "questions", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let bank = try? JSONDecoder().decode([Question].self, from: data) else { return [] }
        return bank
    }()
    var body: some View {
        NavigationStack {
            #if DEBUG
            if ProcessInfo.processInfo.arguments.contains("--preview-circle") {
                PracticeView(bank: questions.filter { $0.mode == "Chords" && $0.root == "C" && $0.prompt == "Major" }, fifths: fifths)
            } else { menu }
            #else
            menu
            #endif
        }
    }
    private var menu: some View {
            List {
                Section("Practice") {
                    ForEach(modes, id: \.self) { mode in
                        NavigationLink(mode) {
                            PracticeView(bank: questions.filter { $0.mode == mode }, fifths: fifths)
                        }
                    }
                }
                Section("Circle") { Toggle("Circle of fifths", isOn: $fifths) }
                Text("Tap notes in order. Degree patterns count letters, without scale accidentals.")
                    .font(.footnote).foregroundStyle(.secondary)
                Text("Version " + ((try? String(contentsOf: Bundle.main.url(forResource: "version", withExtension: "txt")!, encoding: .utf8)) ?? ""))
                    .font(.caption2).foregroundStyle(.secondary)
            }.navigationTitle("Fretboard")
    }
}

struct PracticeView: View {
    let bank: [Question]
    let fifths: Bool
    @State private var round: PracticeRound?
    @State private var feedback = ""
    @State private var completed = 0
    @State private var transition: Task<Void, Never>?
    @Environment(\.scenePhase) private var scenePhase
    private let names = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"]

    var body: some View {
        GeometryReader { geometry in
            let diameter = min(geometry.size.width, geometry.size.height)
            let buttonSize = min(33.0, diameter * 0.195)
            let radius = max(0, diameter / 2 - buttonSize / 2 - 2)
            ZStack {
                if let round {
                    VStack(spacing: 3) {
                        Text(round.question.root).font(.system(size: 22, weight: .bold))
                        Text(round.question.prompt).font(.system(size: 11, weight: .medium))
                            .multilineTextAlignment(.center).lineLimit(3).minimumScaleFactor(0.8)
                        Text(feedback.isEmpty ? "\(round.accepted.count)/\(round.question.answers.count)" : feedback)
                            .font(.system(size: 10)).foregroundStyle(round.complete ? .green : .secondary)
                        Text("\(completed) done").font(.system(size: 9)).foregroundStyle(.secondary)
                    }.frame(width: max(55, diameter - 90))
                    ForEach(0..<12) { slot in
                        let pitch = fifths ? (slot * 7) % 12 : slot
                        let angle = Double(slot) * .pi / 6 - .pi / 2
                        let selected = round.accepted.contains(pitch)
                        Button { answer(pitch) } label: {
                            Text(names[pitch]).font(.system(size: 12, weight: .semibold))
                                .frame(width: buttonSize, height: buttonSize)
                                .foregroundStyle(selected ? Color.black : Color.white)
                                .background(selected ? Color.green : Color(white: 0.16), in: Circle())
                                .overlay(Circle().strokeBorder(selected ? Color.green : Color(white: 0.5), lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(names[pitch])
                        .accessibilityValue(selected ? "Accepted" : "")
                        .disabled(round.complete)
                        .position(x: geometry.size.width/2 + radius*cos(angle), y: geometry.size.height/2 + radius*sin(angle))
                    }
                } else { Text("No questions available").font(.caption) }
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .navigationTitle("Practice")
        .toolbarTitleDisplayMode(.inline)
        .onAppear { if round == nil { next() } }
        .onDisappear { transition?.cancel() }
        .onChange(of: scenePhase) { _, phase in
            if phase != .active { transition?.cancel() }
            else if round?.complete == true { next() }
        }
    }
    private func next() {
        transition?.cancel()
        let choices = bank.filter { $0 != round?.question }
        guard let question = (choices.isEmpty ? bank : choices).randomElement() else { return }
        round = PracticeRound(question: question)
        feedback = ""
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--preview-partial") {
            _ = round?.submit(question.answers[0])
        }
        #endif
    }
    private func answer(_ pitch: Int) {
        guard var current = round, !current.complete else { return }
        let correct = current.submit(pitch)
        round = current
        feedback = correct ? "" : "Try again"
        WKInterfaceDevice.current().play(correct ? .click : .failure)
        if current.complete {
            completed += 1
            feedback = "Correct"
            WKInterfaceDevice.current().play(.success)
            transition = Task { @MainActor in
                do { try await Task.sleep(for: .milliseconds(700)) } catch { return }
                guard !Task.isCancelled else { return }
                next()
            }
        }
    }
}
