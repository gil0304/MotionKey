import SwiftUI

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

    var body: some View {
        VStack(spacing: 24) {
            Text("iPhone を縦に持ったまま、ステアリングのように 90° 傾けてください")
                .font(.headline)
                .multilineTextAlignment(.center)

            ZStack {
                Circle()
                    .stroke(Color.secondary.opacity(0.3), lineWidth: 2)
                    .frame(width: 200, height: 200)
                Image(systemName: "key.fill")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 80, height: 80)
                    .foregroundStyle(.yellow)
                    .rotationEffect(.degrees(min(90, motion.progress * 90)))
                    .animation(.easeOut(duration: 0.1), value: motion.progress)
            }

            ProgressView(value: motion.progress)
                .progressViewStyle(.linear)
            Text("進行度: \(Int(motion.progress * 100))%  ·  \(Int(motion.rotationDegrees))°")
                .font(.footnote)
                .foregroundStyle(.secondary)

            if sending {
                ProgressView("送信中…")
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
            // Detail the actual reached angle so the user can see if they were
            // close or way off.
            let reached = Int(result.rotationAmount)
            let target = Int(Constants.Motion.minRotationDegrees)
            onFinish(.error("\(reached)°/\(target)° — もう一度試してください"))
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
            onFinish(.approved)
        } catch {
            onFinish(.error(error.localizedDescription))
        }
    }
}
