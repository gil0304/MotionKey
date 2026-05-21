import SwiftUI
import UIKit

struct SettingsView: View {
    @EnvironmentObject var lock: AppLockService
    @EnvironmentObject var push: PushNotificationService
    @EnvironmentObject var store: AccountStore

    var body: some View {
        Form {
            Section("登録済みアカウント") {
                Text("\(store.accounts.count) 件")
            }

            Section("プッシュ通知") {
                HStack {
                    Image(systemName: push.authorized ? "checkmark.circle.fill" : "xmark.circle")
                        .foregroundStyle(push.authorized ? .green : .red)
                    Text(push.authorized ? "iOS で許可されています" : "未許可")
                }
                HStack {
                    Image(systemName: push.pushToken != nil ? "checkmark.circle.fill" : "xmark.circle")
                        .foregroundStyle(push.pushToken != nil ? .green : .orange)
                    Text(push.pushToken != nil ? "APNs トークン取得済み" : "APNs トークン未取得")
                }
                if let token = push.pushToken {
                    Text(token)
                        .font(.system(.caption2, design: .monospaced))
                        .foregroundStyle(.secondary)
                        .textSelection(.enabled)
                }
                if let err = push.lastError {
                    Text(err)
                        .font(.footnote)
                        .foregroundStyle(.red)
                }
                Button("通知設定を開く") {
                    if let url = URL(string: UIApplication.openSettingsURLString) {
                        UIApplication.shared.open(url)
                    }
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
