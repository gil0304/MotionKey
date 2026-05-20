import Foundation

struct MotionResultDTO: Codable, Equatable {
    let pattern: String // "turn-right"
    let success: Bool
    let startAngle: Double?
    let endAngle: Double?
    let rotationAmount: Double
    let durationMs: Int
}
