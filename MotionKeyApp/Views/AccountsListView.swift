import SwiftUI

struct AccountsListView: View {
    @EnvironmentObject var lock: AppLockService
    @EnvironmentObject var store: AccountStore
    @EnvironmentObject var push: PushNotificationService
    @Binding var pendingEnrollment: EnrollmentURL?
    @State private var showAdd = false

    var body: some View {
        NavigationStack {
            Group {
                if store.accounts.isEmpty {
                    emptyState
                } else {
                    accountList
                }
            }
            .navigationTitle("Motion Key")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    NavigationLink {
                        SettingsView()
                    } label: {
                        Label("設定", systemImage: "gearshape")
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showAdd = true
                    } label: {
                        Label("追加", systemImage: "plus")
                    }
                }
            }
            .sheet(isPresented: $showAdd) {
                EnrollmentView(initialURL: nil)
                    .environmentObject(lock)
                    .environmentObject(store)
                    .environmentObject(push)
            }
            // Deep links from QR / email links pre-fill the EnrollmentView.
            .sheet(item: $pendingEnrollment) { url in
                EnrollmentView(initialURL: url)
                    .environmentObject(lock)
                    .environmentObject(store)
                    .environmentObject(push)
            }
        }
    }

    private var emptyState: some View {
        VStack(spacing: 16) {
            Spacer()
            Image(systemName: "key.viewfinder")
                .resizable()
                .scaledToFit()
                .frame(width: 64, height: 64)
                .foregroundStyle(.secondary)
            Text("登録済みアカウントなし")
                .font(.headline)
            Text("Web 側の「2段階認証」画面で QR を表示し、+ ボタンから追加してください。")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 32)
            Button {
                showAdd = true
            } label: {
                Label("アカウントを追加", systemImage: "plus")
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)
            }
            .buttonStyle(.borderedProminent)
            Spacer()
        }
        .padding()
    }

    private var accountList: some View {
        List {
            ForEach(store.accounts) { account in
                NavigationLink(value: account) {
                    accountRow(account)
                }
            }
            .onDelete(perform: delete)
        }
        .navigationDestination(for: Account.self) { account in
            AccountDetailView(account: account)
        }
    }

    private func accountRow(_ account: Account) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(account.serviceName)
                .font(.headline)
            Text(account.userEmail)
                .font(.subheadline)
                .foregroundStyle(.secondary)
            if let used = account.lastUsedAt {
                Text("最終使用: \(used.formatted(date: .numeric, time: .shortened))")
                    .font(.caption2)
                    .foregroundStyle(.tertiary)
            }
        }
        .padding(.vertical, 4)
    }

    private func delete(at offsets: IndexSet) {
        for idx in offsets {
            store.remove(store.accounts[idx])
        }
    }
}

// Account conforms to Hashable through Equatable + custom — needed for nav.
extension Account: Hashable {
    func hash(into hasher: inout Hasher) {
        hasher.combine(id)
    }
}
