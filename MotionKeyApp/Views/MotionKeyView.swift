import SwiftUI

struct MotionKeyView: View {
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
            Text("iPhone を鍵のように右へ回してください")
                .font(.headline)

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
            Text("進行度: \(Int(motion.progress * 100))%")
                .font(.footnote)
                .foregroundStyle(.secondary)

            if sending {
                ProgressView("送信中...")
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
            onFinish(.error("もう一度ゆっくり回してください"))
            return
        }
        sending = true
        defer { sending = false }

        guard let deviceId = APIClient.shared.deviceId,
              let userId = try? KeychainService.string(for: Constants.Keychain.userIdKey)
        else {
            onFinish(.error("端末が登録されていません"))
            return
        }

        do {
            let timestamp = Int64(Date().timeIntervalSince1970 * 1000)
            let payload = SignedPayload(
                challengeId: challenge.challengeId,
                deviceId: deviceId,
                motionPattern: result.pattern,
                nonce: challenge.nonce,
                timestamp: timestamp,
                userId: userId
            )
            let signature = try CryptoService.sign(payload)
            _ = try await APIClient.shared.approve(
                ApproveRequest(
                    challengeId: challenge.challengeId,
                    deviceId: deviceId,
                    timestamp: timestamp,
                    motionResult: result,
                    signature: signature
                )
            )
            onFinish(.approved)
        } catch {
            onFinish(.error(String(describing: error)))
        }
    }
}
