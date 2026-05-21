import SwiftUI

/// Shown when the user taps an account in AccountsListView. Polls /pending
/// for that account and lets them tap into ApprovalRequestView. Also has the
/// "remove this enrollment" affordance.
struct AccountDetailView: View {
    let account: Account

    @EnvironmentObject var store: AccountStore
    @State private var pending: [PendingChallenge] = []
    @State private var loading = false
    @State private var error: String?
    @State private var pollTask: Task<Void, Never>?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        List {
            Section("アカウント") {
                row("サービス", account.serviceName)
                row("メール", account.userEmail)
                row("端末名", account.label)
                if let used = account.lastUsedAt {
                    row("最終使用", used.formatted())
                }
            }

            Section("承認待ち") {
                if loading && pending.isEmpty {
                    HStack {
                        ProgressView().controlSize(.small)
                        Text("読み込み中…").foregroundStyle(.secondary)
                    }
                } else if pending.isEmpty {
                    Text("ありません").foregroundStyle(.secondary)
                } else {
                    ForEach(pending) { challenge in
                        NavigationLink {
                            ApprovalRequestView(account: account, challenge: challenge)
                        } label: {
                            VStack(alignment: .leading) {
                                Text(challenge.serviceName).bold()
                                Text("\(challenge.browser) on \(challenge.os)")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }

            if let error {
                Section { Text(error).foregroundStyle(.red) }
            }

            Section {
                Button("このアカウントを削除", role: .destructive) {
                    store.remove(account)
                    dismiss()
                }
            }
        }
        .navigationTitle(account.userEmail)
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await reload() }
        .onAppear { startPolling() }
        .onDisappear { stopPolling() }
    }

    private func row(_ k: String, _ v: String) -> some View {
        HStack {
            Text(k).foregroundStyle(.secondary)
            Spacer()
            Text(v).font(.callout)
        }
    }

    private func startPolling() {
        stopPolling()
        pollTask = Task {
            while !Task.isCancelled {
                await reload()
                try? await Task.sleep(nanoseconds: 3_000_000_000)
            }
        }
    }

    private func stopPolling() {
        pollTask?.cancel()
        pollTask = nil
    }

    private func reload() async {
        loading = true
        defer { loading = false }
        do {
            pending = try await APIClient.shared.pendingChallenges(for: account)
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
    }
}
