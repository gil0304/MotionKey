import SwiftUI
import UIKit

struct EnrollmentView: View {
    let initialURL: EnrollmentURL?

    @EnvironmentObject var store: AccountStore
    @EnvironmentObject var lock: AppLockService
    @EnvironmentObject var push: PushNotificationService
    @Environment(\.dismiss) private var dismiss

    @State private var pastedURL: String = ""
    @State private var label: String = UIDevice.current.name
    @State private var stage: Stage = .input
    @State private var info: EnrollInfoResponse? = nil
    @State private var parsed: EnrollmentURL? = nil
    @State private var error: String? = nil
    @State private var enrolledAccount: Account? = nil
    @State private var showScanner: Bool = false

    enum Stage: Equatable {
        case input
        case confirming
        case submitting
        case done
    }

    var body: some View {
        NavigationStack {
            Group {
                switch stage {
                case .input:        inputForm
                case .confirming:   confirmForm
                case .submitting:   ProgressView("登録中…")
                case .done:         doneView
                }
            }
            .padding()
            .navigationTitle("アカウント追加")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("閉じる") { dismiss() }
                }
            }
            .task(id: initialURL) {
                if let url = initialURL {
                    pastedURL = motionkeyURLString(url)
                    await loadInfo(url)
                }
            }
            .sheet(isPresented: $showScanner) {
                QRScanView(isPresented: $showScanner) { code in
                    pastedURL = code
                    Task { await parseAndLoad() }
                }
            }
        }
    }

    // MARK: - Stage views

    private var inputForm: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Web の「2段階認証」画面に表示された QR をスキャンするか、リンクを貼り付けてください。")
                .font(.footnote)
                .foregroundStyle(.secondary)

            Button {
                showScanner = true
            } label: {
                Label("QR をスキャン", systemImage: "qrcode.viewfinder")
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
            }
            .buttonStyle(.borderedProminent)

            HStack {
                Rectangle().fill(.secondary.opacity(0.3)).frame(height: 1)
                Text("または").font(.caption).foregroundStyle(.secondary)
                Rectangle().fill(.secondary.opacity(0.3)).frame(height: 1)
            }

            TextField("motionkey://enroll?token=...&base=...", text: $pastedURL, axis: .vertical)
                .textFieldStyle(.roundedBorder)
                .autocapitalization(.none)
                .autocorrectionDisabled()
                .lineLimit(3, reservesSpace: true)
            if let error {
                Text(error).foregroundStyle(.red).font(.footnote)
            }
            Button {
                Task { await parseAndLoad() }
            } label: {
                Text("リンクから進む")
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
            }
            .buttonStyle(.bordered)
            .disabled(pastedURL.isEmpty)
            Spacer()
        }
    }

    private var confirmForm: some View {
        VStack(alignment: .leading, spacing: 16) {
            if let info, let parsed {
                row("サービス", info.serviceName)
                row("アカウント", info.userEmail)
                row("有効期限", info.expiresAt.formatted())
                row("接続先", parsed.base.absoluteString)
                Divider()
                Text("この端末の名前")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                TextField("Ryogo's iPhone", text: $label)
                    .textFieldStyle(.roundedBorder)
                if let error {
                    Text(error).foregroundStyle(.red).font(.footnote)
                }
                Button {
                    Task { await confirm() }
                } label: {
                    Label("Face ID で登録する", systemImage: "faceid")
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                }
                .buttonStyle(.borderedProminent)
                .disabled(label.isEmpty)
            }
            Spacer()
        }
    }

    private var doneView: some View {
        VStack(spacing: 16) {
            Spacer()
            Image(systemName: "checkmark.seal.fill")
                .resizable().scaledToFit().frame(width: 64, height: 64)
                .foregroundStyle(.green)
            Text("登録しました").font(.title3).bold()
            if let account = enrolledAccount {
                Text("\(account.serviceName) / \(account.userEmail)")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            Button("閉じる") { dismiss() }
                .padding(.top, 8)
            Spacer()
        }
    }

    private func row(_ k: String, _ v: String) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(k).font(.caption).foregroundStyle(.secondary).frame(width: 80, alignment: .leading)
            Text(v).font(.body).fixedSize(horizontal: false, vertical: true)
        }
    }

    // MARK: - Actions

    private func parseAndLoad() async {
        error = nil
        guard let url = URL(string: pastedURL.trimmingCharacters(in: .whitespacesAndNewlines)),
              let parsed = EnrollmentURL(url: url) else {
            error = "URL の形式が違います"
            return
        }
        await loadInfo(parsed)
    }

    private func loadInfo(_ parsed: EnrollmentURL) async {
        do {
            let info = try await APIClient.shared.enrollInfo(base: parsed.base, token: parsed.token)
            self.info = info
            self.parsed = parsed
            self.stage = .confirming
        } catch {
            self.error = error.localizedDescription
            self.stage = .input
        }
    }

    private func confirm() async {
        guard let parsed, info != nil else { return }
        error = nil
        do {
            try await lock.requireBiometrics(reason: "新しいアカウントを追加するために本人確認します")
            stage = .submitting
            let (publicKeyB64, privateKeyData) = try CryptoService.generatePendingKeypair()
            let req = EnrollCompleteRequest(
                token: parsed.token,
                label: label,
                publicKey: publicKeyB64,
                pushToken: push.pushToken,
            )
            let res = try await APIClient.shared.enrollComplete(base: parsed.base, payload: req)
            try CryptoService.storeKey(privateKeyData, for: res.accountId)
            let baseURL = URL(string: res.serviceBaseURL) ?? parsed.base
            let account = Account(
                id: res.accountId,
                userId: res.userId,
                userEmail: res.userEmail,
                serviceName: res.serviceName,
                serviceBaseURL: baseURL,
                label: label,
                enrolledAt: Date(),
                lastUsedAt: nil,
            )
            store.add(account)
            enrolledAccount = account
            stage = .done
        } catch {
            self.error = error.localizedDescription
            stage = .confirming
        }
    }

    private func motionkeyURLString(_ e: EnrollmentURL) -> String {
        "\(Constants.urlScheme)://enroll?token=\(e.token)&base=\(e.base.absoluteString.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")"
    }
}
