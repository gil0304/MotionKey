import SwiftUI

struct SettingsView: View {
    @EnvironmentObject var lock: AppLockService
    @EnvironmentObject var push: PushNotificationService
    @EnvironmentObject var store: AccountStore

    var body: some View {
        Form {
            Section("登録済みアカウント") {
                Text("\(store.accounts.count) 件")
            }
            Section("通知") {
                Text(push.authorized ? "許可されています" : "未許可")
                if let token = push.pushToken {
                    Text(token).font(.footnote).foregroundStyle(.secondary)
                }
            }
            Section {
                Button("ロックする", role: .destructive) {
                    lock.lock()
                }
            }
        }
        .navigationTitle("設定")
    }
}
