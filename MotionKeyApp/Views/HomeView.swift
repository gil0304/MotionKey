import SwiftUI

struct HomeView: View {
    @EnvironmentObject var auth: AuthService
    @State private var pending: [PendingChallenge] = []
    @State private var loading = false
    @State private var error: String?
    @State private var showRegister = false

    var body: some View {
        NavigationStack {
            List {
                Section("アカウント") {
                    Text(auth.email.isEmpty ? "未設定" : auth.email)
                    Text("この iPhone はログイン承認端末として登録されています。")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }

                Section("承認待ちログイン") {
                    if pending.isEmpty {
                        Text(loading ? "読み込み中..." : "ありません")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(pending) { challenge in
                            NavigationLink {
                                ApprovalRequestView(challenge: challenge)
                            } label: {
                                VStack(alignment: .leading) {
                                    Text(challenge.serviceName).bold()
                                    Text("\(challenge.browser) on \(challenge.os)")
                                        .font(.footnote)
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
                    Button("端末を登録") { showRegister = true }
                    Button("ログアウト", role: .destructive) {
                        try? auth.logOut()
                    }
                }
            }
            .navigationTitle("Motion Key")
            .refreshable { await reload() }
            .task { await reload() }
            .sheet(isPresented: $showRegister) {
                DeviceRegisterView()
            }
        }
    }

    private func reload() async {
        loading = true
        defer { loading = false }
        do {
            pending = try await APIClient.shared.pendingChallenges()
            error = nil
        } catch {
            self.error = String(describing: error)
        }
    }
}
