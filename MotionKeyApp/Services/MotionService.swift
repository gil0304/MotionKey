import Foundation
import CoreMotion

@MainActor
final class MotionService: ObservableObject {
    @Published var rotationDegrees: Double = 0
    @Published var progress: Double = 0 // 0..1

    private let motion = CMMotionManager()
    private var startedAt: Date?
    private var startAngle: Double?
    private var lastAngle: Double?
    /// Running signed delta from the start angle, with ±180° wrap-around handling.
    /// Positive = one direction, negative = the other. Magnitude is what counts.
    private var accumulatedSigned: Double = 0
    private var maxMagnitude: Double = 0
    private var completion: ((MotionResultDTO) -> Void)?

    func start(targetDegrees: Double = Constants.Motion.minRotationDegrees,
               completion: @escaping (MotionResultDTO) -> Void) {
        guard motion.isDeviceMotionAvailable else {
            completion(.failed())
            return
        }
        self.completion = completion
        self.rotationDegrees = 0
        self.progress = 0
        self.accumulatedSigned = 0
        self.maxMagnitude = 0
        self.startedAt = Date()
        self.startAngle = nil
        self.lastAngle = nil

        motion.deviceMotionUpdateInterval = 1.0 / 60.0
        motion.startDeviceMotionUpdates(to: .main) { [weak self] data, _ in
            guard let self, let data else { return }
            let radians: Double = {
                switch Constants.Motion.axis {
                case .roll:  return data.attitude.roll
                case .pitch: return data.attitude.pitch
                case .yaw:   return data.attitude.yaw
                }
            }()
            self.tick(radians: radians, target: targetDegrees)
        }
    }

    func stop() {
        motion.stopDeviceMotionUpdates()
        completion = nil
    }

    private func tick(radians: Double, target: Double) {
        let deg = radians * 180.0 / .pi
        if startAngle == nil {
            startAngle = deg
            lastAngle = deg
            return
        }
        guard let last = lastAngle else { return }

        // Per-tick delta with wrap-around so crossing ±180° doesn't spike.
        var delta = deg - last
        if delta > 180 { delta -= 360 }
        if delta < -180 { delta += 360 }
        accumulatedSigned += delta
        lastAngle = deg

        // Track magnitude (direction-agnostic). Reverse motion just stops
        // adding to the magnitude — it doesn't auto-fail.
        let magnitude = abs(accumulatedSigned)
        if magnitude > maxMagnitude { maxMagnitude = magnitude }

        rotationDegrees = magnitude
        progress = min(1.0, magnitude / target)

        let elapsedMs = Int(Date().timeIntervalSince(startedAt ?? Date()) * 1000)

        // Reached the target — evaluate immediately. Time-to-target IS the
        // success gate: too fast is rejected as a flick; in-window is success.
        if magnitude >= target {
            if elapsedMs < Constants.Motion.minRotationTimeMs {
                finish(success: false, reason: .tooFast)
            } else {
                finish(success: true, reason: .reachedTarget)
            }
            return
        }

        // Didn't reach target before the deadline.
        if elapsedMs > Constants.Motion.maxDurationMs {
            finish(success: false, reason: .timedOut)
        }
    }

    enum FinishReason {
        case reachedTarget
        case tooFast
        case timedOut
    }

    @Published private(set) var lastReason: FinishReason? = nil

    private func finish(success: Bool, reason: FinishReason) {
        lastReason = reason
        let elapsedMs = Int(Date().timeIntervalSince(startedAt ?? Date()) * 1000)
        let result = MotionResultDTO(
            pattern: "turn-right",
            success: success,
            startAngle: startAngle,
            endAngle: lastAngle,
            rotationAmount: maxMagnitude,
            durationMs: elapsedMs,
        )
        let cb = completion
        stop()
        cb?(result)
    }
}

private extension MotionResultDTO {
    static func failed() -> MotionResultDTO {
        MotionResultDTO(
            pattern: "turn-right",
            success: false,
            startAngle: nil,
            endAngle: nil,
            rotationAmount: 0,
            durationMs: 0,
        )
    }
}
