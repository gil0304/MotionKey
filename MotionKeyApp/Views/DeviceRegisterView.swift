import SwiftUI
import UIKit

struct DeviceRegisterView: View {
    @EnvironmentObject var push: PushNotificationService
    @Environment(\.dismiss) private var dismiss
    @State private var deviceName: String = UIDevice.current.name
    @State private var submitting = false
    @State private var error: String?
    @State private var registered = false

    var body: some View {
        NavigationStack {
            Form {
                Section("この端末の名前") {
                    TextField("Ryogo's iPhone", text: $deviceName)
                }
                if let error {
                    Section { Text(error).foregroundStyle(.red) }
                }
                if registered {
                    Section { Text("登録しました").foregroundStyle(.green) }
                }
                Section {
                    Button {
                        Task { await register() }
                    } label: {
                        Text(submitting ? "登録中..." : "登録")
                            .frame(maxWidth: .infinity)
                    }
                    .disabled(submitting || deviceName.isEmpty)
                }
            }
            .navigationTitle("端末登録")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("閉じる") { dismiss() }
                }
            }
        }
    }

    private func register() async {
        submitting = true
        defer { submitting = false }
        error = nil
        do {
            let publicKey = try CryptoService.publicKeyBase64()
            let payload = DeviceRegisterRequest(
                deviceName: deviceName,
                deviceType: "ios",
                publicKey: publicKey,
                pushToken: push.pushToken
            )
            let res = try await APIClient.shared.registerDevice(payload)
            try KeychainService.set(res.deviceId, for: Constants.Keychain.deviceIdKey)
            registered = true
        } catch {
            self.error = String(describing: error)
        }
    }
}
