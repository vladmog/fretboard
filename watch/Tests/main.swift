import Foundation
let bank = try JSONDecoder().decode([Question].self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
precondition(bank.count == 249)
for question in bank {
    precondition(!question.answers.isEmpty && question.answers.allSatisfy { (0..<12).contains($0) })
    var round = PracticeRound(question: question)
    precondition(!round.submit((question.answers[0]+1)%12))
    precondition(round.accepted.isEmpty && round.mistakes == 1)
    for (index, pitch) in question.answers.enumerated() {
        precondition(round.submit(pitch))
        precondition(round.accepted == Array(question.answers.prefix(index+1)))
    }
    precondition(round.complete)
    precondition(!round.submit(question.answers[0]))
    precondition(round.accepted.count == question.answers.count)
}
let pattern = bank.first { $0.mode == "Degree patterns" && $0.root == "D" && $0.prompt == "1 · 3 · 5" }!
precondition(pattern.answers == [2,5,9]) // Letter counting D F A, not D-major chord spelling.
let seventh = bank.first { $0.mode == "Chords" && $0.root == "C" && $0.prompt == "Major 7th" }!
precondition(seventh.answers == [0,4,7,11])
print("249 rounds passed: wrong-note retries, ordered answers, completion lock, chord and letter-counting examples")
