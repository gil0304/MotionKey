import SwiftUI

struct LoginView: View {
    @EnvironmentObject var auth: AuthService
    @State private var email = ""
    @State private var password = ""
    @State private var submitting = false
    @State private var error: String?

    var body: some View {
        VStack(spacing: 16) {
            Text("Motion Key")
                .font(.title)
                .bold()
            TextField("メールアドレス", text: $email)
                .textContentType(.emailAddress)
                .keyboardType(.emailAddress)
                .autocapitalization(.none)
                .textFieldStyle(.roundedBorder)
            SecureField("パスワード", text: $password)
                .textContentType(.password)
                .textFieldStyle(.roundedBorder)
            Button {
                Task { await submit() }
            } label: {
                Text(submitting ? "ログイン中..." : "ログイン")
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 10)
            }
            .buttonStyle(.borderedProminent)
            .disabled(submitting)
            if let error {
                Text(error).foregroundStyle(.red).font(.footnote)
            }
        }
        .padding()
    }

    private func submit() async {
        submitting = true
        defer { submitting = false }
        error = nil
        do {
            try await auth.signIn(email: email, password: password)
        } catch {
            self.error = String(describing: error)
        }
    }
}
