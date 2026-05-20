import Foundation
import CoreMotion

@MainActor
final class MotionService: ObservableObject {
    @Published var rotationDegrees: Double = 0
    @Published var progress: Double = 0 // 0..1

    private let motion = CMMotionManager()
    private var startedAt: Date?
    private var startYaw: Double?
    private var lastYaw: Double?
    private var accumulated: Double = 0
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
        self.accumulated = 0
        self.startedAt = Date()
        self.startYaw = nil
        self.lastYaw = nil

        motion.deviceMotionUpdateInterval = 1.0 / 60.0
        motion.startDeviceMotionUpdates(to: .main) { [weak self] data, _ in
            guard let self, let data else { return }
            self.tick(yawRadians: data.attitude.yaw, target: targetDegrees)
        }
    }

    func stop() {
        motion.stopDeviceMotionUpdates()
        completion = nil
    }

    private func tick(yawRadians: Double, target: Double) {
        let yawDeg = yawRadians * 180.0 / .pi
        if startYaw == nil {
            startYaw = yawDeg
            lastYaw = yawDeg
            return
        }
        guard let last = lastYaw else { return }
        var delta = yawDeg - last
        // Wrap-around handling for ±180.
        if delta > 180 { delta -= 360 }
        if delta < -180 { delta += 360 }
        // "Right turn" in portrait is a negative yaw change on iOS device frame.
        // Treat right turn as accumulating positive degrees.
        accumulated += -delta
        lastYaw = yawDeg

        // Hard-fail on substantial reverse motion (>15°).
        if accumulated < -15 {
            finish(success: false)
            return
        }

        let positive = max(0, accumulated)
        rotationDegrees = positive
        progress = min(1.0, positive / target)

        let elapsedMs = Int((Date().timeIntervalSince(startedAt ?? Date())) * 1000)
        if elapsedMs > Constants.Motion.maxDurationMs {
            finish(success: false)
            return
        }
        if positive >= target && elapsedMs >= Constants.Motion.minDurationMs {
            finish(success: true)
        }
    }

    private func finish(success: Bool) {
        let elapsedMs = Int((Date().timeIntervalSince(startedAt ?? Date())) * 1000)
        let result = MotionResultDTO(
            pattern: "turn-right",
            success: success,
            startAngle: startYaw,
            endAngle: lastYaw,
            rotationAmount: max(0, accumulated),
            durationMs: elapsedMs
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
            durationMs: 0
        )
    }
}
