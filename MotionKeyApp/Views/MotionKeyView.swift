import SwiftUI
import UIKit

struct MotionKeyView: View {
    let account: Account
    let challenge: PendingChallenge
    let onFinish: (Outcome) -> Void

    enum Outcome {
        case approved
        case rejected
        case error(String)
    }

    @StateObject private var motion = MotionService()
    @State private var sending = false
    @State private var unlocked = false

    var body: some View {
        VStack(spacing: 24) {
            Text("iPhone を縦に持ったまま、ステアリングのように 90° 傾けてください")
                .font(.headline)
                .multilineTextAlignment(.center)

            KeyTurnView(progress: motion.progress, unlocked: unlocked)
                .frame(width: 240, height: 240)

            ProgressView(value: motion.progress)
                .progressViewStyle(.linear)
                .tint(.yellow)
            Text("\(Int(motion.rotationDegrees))° / \(Int(Constants.Motion.minRotationDegrees))°")
                .font(.system(.footnote, design: .monospaced))
                .foregroundStyle(.secondary)

            if sending {
                ProgressView("送信中…")
                    .controlSize(.small)
            }
        }
        .padding()
        .onAppear {
            motion.start { result in
                Task { await handle(result) }
            }
        }
        .onDisappear { motion.stop() }
    }

    private func handle(_ result: MotionResultDTO) async {
        guard result.success else {
            let reached = Int(result.rotationAmount)
            let target = Int(Constants.Motion.minRotationDegrees)
            let msg: String
            if reached >= target
               && result.durationMs < Constants.Motion.minRotationTimeMs
            {
                msg = "速すぎます（\(result.durationMs)ms）— もう少しゆっくり回してください"
            } else {
                msg = "\(reached)°/\(target)° — もう一度試してください"
            }
            onFinish(.error(msg))
            return
        }
        sending = true
        defer { sending = false }

        do {
            let timestamp = Int64(Date().timeIntervalSince1970 * 1000)
            let payload = SignedPayload(
                accountId: account.id,
                challengeId: challenge.challengeId,
                motionPattern: result.pattern,
                nonce: challenge.nonce,
                timestamp: timestamp,
                userId: account.userId,
            )
            let signature = try CryptoService.sign(payload, accountId: account.id)
            _ = try await APIClient.shared.approve(
                ApproveRequest(
                    challengeId: challenge.challengeId,
                    accountId: account.id,
                    timestamp: timestamp,
                    motionResult: result,
                    signature: signature,
                ),
                for: account,
            )
            // Show the unlock burst before handing back to the parent so the
            // user gets the satisfying "click" before the sheet dismisses.
            withAnimation(.spring(response: 0.35, dampingFraction: 0.55)) {
                unlocked = true
            }
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            try? await Task.sleep(nanoseconds: 600_000_000)
            onFinish(.approved)
        } catch {
            onFinish(.error(error.localizedDescription))
        }
    }
}
