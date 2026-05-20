import SwiftUI

struct SettingsView: View {
    @EnvironmentObject var auth: AuthService
    @EnvironmentObject var push: PushNotificationService

    var body: some View {
        Form {
            Section("アカウント") {
                Text(auth.email.isEmpty ? "未設定" : auth.email)
            }
            Section("通知") {
                Text(push.authorized ? "許可されています" : "未許可")
                if let token = push.pushToken {
                    Text(token).font(.footnote).foregroundStyle(.secondary)
                }
            }
            Section {
                Button("ログアウト", role: .destructive) {
                    try? auth.logOut()
                }
            }
        }
        .navigationTitle("設定")
    }
}
