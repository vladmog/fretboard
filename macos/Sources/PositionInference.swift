import Foundation

struct Position: Codable, Equatable { let string: Int; let fret: Int }
func pitchPositions(midi: Int,bases: [Int],string: Int? = nil) -> [Position] {
    bases.enumerated().compactMap { index,base in
        let candidate=Position(string:bases.count-index,fret:midi-base)
        return (0...15).contains(candidate.fret) && (string==nil || string==candidate.string) ? candidate : nil
    }
}
