import SwiftUI

struct ApprovalRequestView: View {
    let account: Account
    let challenge: PendingChallenge

    @EnvironmentObject var lock: AppLockService
    @EnvironmentObject var store: AccountStore
    @Environment(\.dismiss) private var dismiss

    @State private var stage: Stage = .review
    @State private var error: String?

    enum Stage: Equatable {
        case review
        case motion
        case approved
        case rejected
    }

    var body: some View {
        VStack(spacing: 24) {
            switch stage {
            case .review:
                reviewView
            case .motion:
                MotionKeyView(account: account, challenge: challenge) { outcome in
                    switch outcome {
                    case .approved:
                        store.markUsed(account.id)
                        stage = .approved
                    case .rejected:
                        stage = .rejected
                    case .error(let m):
                        error = m
                        stage = .rejected
                    }
                }
            case .approved:
                Image(systemName: "lock.open.fill")
                    .resizable().scaledToFit().frame(width: 80, height: 80)
                    .foregroundStyle(.green)
                Text("ログインを承認しました").font(.title3).bold()
                Button("閉じる") { dismiss() }
                    .padding(.top, 8)
            case .rejected:
                Image(systemName: "xmark.octagon.fill")
                    .resizable().scaledToFit().frame(width: 80, height: 80)
                    .foregroundStyle(.red)
                Text(error ?? "ログインを拒否しました").font(.title3)
                Button("閉じる") { dismiss() }
                    .padding(.top, 8)
            }
            Spacer()
        }
        .padding()
        .navigationTitle("ログイン承認")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var reviewView: some View {
        VStack(alignment: .leading, spacing: 16) {
            label("サービス", challenge.serviceName)
            label("アカウント", account.userEmail)
            label("ログイン元", "\(challenge.browser) on \(challenge.os)")
            label("時刻", DateFormatter.short.string(from: challenge.createdAt))

            Spacer().frame(height: 16)

            Button {
                Task { await requireBio() }
            } label: {
                Text("承認する").frame(maxWidth: .infinity).padding(.vertical, 10)
            }
            .buttonStyle(.borderedProminent)

            Button(role: .destructive) {
                Task { await reject() }
            } label: {
                Text("拒否する").frame(maxWidth: .infinity).padding(.vertical, 10)
            }
            .buttonStyle(.bordered)

            if let error {
                Text(error).foregroundStyle(.red).font(.footnote)
            }
        }
    }

    private func label(_ k: String, _ v: String) -> some View {
        VStack(alignment: .leading) {
            Text(k).font(.caption).foregroundStyle(.secondary)
            Text(v).font(.body)
        }
    }

    private func requireBio() async {
        do {
            try await lock.requireBiometrics(reason: "ログイン承認のために本人確認します")
            stage = .motion
        } catch {
            self.error = "本人確認に失敗しました"
        }
    }

    private func reject() async {
        do {
            try await APIClient.shared.reject(
                RejectRequest(challengeId: challenge.challengeId, accountId: account.id),
                for: account,
            )
            stage = .rejected
        } catch {
            self.error = error.localizedDescription
        }
    }
}

private extension DateFormatter {
    static let short: DateFormatter = {
        let df = DateFormatter()
        df.locale = Locale(identifier: "ja_JP")
        df.dateFormat = "yyyy/MM/dd HH:mm"
        return df
    }()
}
