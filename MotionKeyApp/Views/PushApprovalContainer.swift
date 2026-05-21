import SwiftUI

/// Shown as a full-screen cover when the user taps a push notification.
/// Resolves the matching Account + fetches the challenge, then drops the
/// user straight into the approval flow.
struct PushApprovalContainer: View {
    let ref: PushApprovalRef
    let onClose: () -> Void

    @EnvironmentObject var store: AccountStore
    @State private var account: Account? = nil
    @State private var challenge: PendingChallenge? = nil
    @State private var error: String? = nil

    var body: some View {
        NavigationStack {
            Group {
                if let account, let challenge {
                    ApprovalRequestView(account: account, challenge: challenge)
                } else if let error {
                    errorView(error)
                } else {
                    ProgressView("認証情報を読み込み中…")
                        .controlSize(.large)
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("閉じる") { onClose() }
                }
            }
        }
        .task { await load() }
    }

    private func errorView(_ message: String) -> some View {
        VStack(spacing: 16) {
            Image(systemName: "exclamationmark.triangle.fill")
                .resizable().scaledToFit().frame(width: 48, height: 48)
                .foregroundStyle(.orange)
            Text("承認画面を開けませんでした").font(.headline)
            Text(message)
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal)
            Button("閉じる") { onClose() }
                .buttonStyle(.borderedProminent)
                .padding(.top, 8)
        }
        .padding()
    }

    private func load() async {
        print("[push-container] loading account=\(ref.accountId) challenge=\(ref.challengeId)")
        print("[push-container] store has \(store.accounts.count) accounts: \(store.accounts.map(\.id))")
        guard let acc = store.accounts.first(where: { $0.id == ref.accountId }) else {
            error = "このアカウント (\(ref.accountId)) はこの端末に登録されていません。"
            return
        }
        account = acc
        do {
            challenge = try await APIClient.shared.fetchChallenge(
                id: ref.challengeId,
                for: acc,
            )
            print("[push-container] challenge loaded; ready for approval")
        } catch {
            print("[push-container] fetchChallenge failed: \(error)")
            self.error = error.localizedDescription
        }
    }
}
