import Foundation

struct InputGuidance {
    let title: String
    let action: String
    let sound: String
    let note: String
    static func describe(_ d: InputDiagnostics) -> InputGuidance {
        let level=d.analysis?.rms ?? d.levels[d.selectedChannel]
        let other=d.levels.enumerated().first { $0.offset != d.selectedChannel && $0.element>=d.threshold }
        let pitch=d.analysis?.pitch
        let name=pitch.map { noteName($0.midi) }
        if pitch == nil, level<d.threshold, let other {
            return Self(title:"Try the other input channel",action:"Sound is arriving on channel \(other.offset+1). Choose that channel in the audio controls.",sound:"Sound found on another channel",note:"No note recognized on the selected channel")
        }
        if d.peaks[d.selectedChannel]>=0.98 {
            return Self(title:"The input is too loud",action:"Turn down the input gain on your audio interface a little, then play again.",sound:"Sound is arriving, but may be distorted",note:name.map{"Recognized: \($0)"} ?? "A clear note is needed")
        }
        if pitch == nil && (d.analysis?.reason=="Below noise gate" || level<d.threshold) {
            let silent=level<0.00003
            return Self(title:silent ? "Waiting for sound" : "The input is too quiet",action:silent ? "Play a note. If this stays here while you play, check the cable and selected input." : "If you're playing, raise the interface's input gain or lower “Ignore background noise” in the audio controls.",sound:silent ? "No sound reaching the selected input" : "Sound arrives, but is below the listening threshold",note:"No note recognized right now")
        }
        guard let name else {
            return Self(title:"Sound is arriving",action:"Play one note and let it ring briefly. Mute the other strings so the app can recognize it.",sound:"Sound is loud enough",note:"Still trying to recognize a note")
        }
        if d.stage=="Note sent to game" {
            return Self(title:"Sent \(name) to the game",action:"Check the exercise for your result. To repeat this note, mute briefly and pluck again.",sound:"Sound is loud enough",note:"Recognized: \(name)")
        }
        let held=d.stage.contains("Held note")
        return Self(title:held ? "Recognized \(name) — already sent" : "Recognizing \(name)",action:held ? "To send this same note again, mute the string briefly, then pluck it again." : "Let the note ring for a moment so the app can confirm it.",sound:"Sound is loud enough",note:"Recognized: \(name)")
    }
}
func noteName(_ midi: Int) -> String {
    let names=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"]
    return "\(names[midi%12])\(midi/12-1)"
}

// Stabilize explanatory text only. Raw meters and actual note events remain live.
struct InputFeedback {
    private var current: InputGuidance?
    private var pending: InputGuidance?
    private var pendingSince=0.0
    private var sentUntil=0.0
    private var lastSentTime = -Double.infinity
    mutating func sent(_ pitch: Pitch, now: Double) {
        current=InputGuidance(title:"Sent \(noteName(pitch.midi)) to the game",action:"Check the exercise for your result. Mute briefly before playing this note again.",sound:"Sound reached the app",note:"Recognized: \(noteName(pitch.midi))")
        lastSentTime=now; sentUntil=now+1.5; pending=nil
    }
    mutating func update(_ d: InputDiagnostics, now: Double) -> InputGuidance {
        var next=InputGuidance.describe(d)
        // A plucked note fading away is normal, not evidence of a bad input.
        if lastSentTime.isFinite && (next.title=="The input is too quiet" || next.title=="Waiting for sound") {
            next=InputGuidance(title:"Ready for your next note",action:"Fading sound is normal. If you're playing and this stays here, raise the input gain a little.",sound:"Quiet now — waiting for you to play",note:"Last recognized note is shown below")
        }
        if now<sentUntil, let current { return current }
        guard let shown=current else { current=next; return next }
        if shown.title==next.title { pending=nil; return shown }
        if pending?.title != next.title { pending=next; pendingSince=now }
        // Only show a problem or changed recognition after it persists.
        if now-pendingSince>=0.7 { current=next; pending=nil; return next }
        return shown
    }
}
