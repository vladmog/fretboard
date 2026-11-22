import Foundation

struct Question: Codable, Equatable {
    let mode: String
    let root: String
    let prompt: String
    let answers: [Int]
}

struct PracticeRound {
    let question: Question
    private(set) var accepted: [Int] = []
    private(set) var mistakes = 0
    var complete: Bool { accepted.count == question.answers.count }
    mutating func submit(_ pitch: Int) -> Bool {
        guard !complete else { return false }
        guard question.answers[accepted.count] == pitch else {
            mistakes += 1
            return false
        }
        accepted.append(pitch)
        return true
    }
}
