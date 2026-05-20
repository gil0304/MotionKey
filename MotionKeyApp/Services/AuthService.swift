import Foundation
import LocalAuthentication

@MainActor
final class AuthService: ObservableObject {
    @Published var isLoggedIn: Bool = false
    @Published var email: String = ""

    init() {
        // TODO: hydrate from Keychain (sessionToken + userId) on launch.
        self.isLoggedIn = (try? KeychainService.string(for: Constants.Keychain.sessionTokenKey)) != nil
    }

    /// Hits POST /api/auth/login and persists session.
    func signIn(email: String, password: String) async throws {
        let res = try await APIClient.shared.login(email: email, password: password)
        try persist(email: res.email, sessionToken: res.token, userId: res.userId)
    }

    func persist(email: String, sessionToken: String, userId: String) throws {
        try KeychainService.set(sessionToken, for: Constants.Keychain.sessionTokenKey)
        try KeychainService.set(userId, for: Constants.Keychain.userIdKey)
        self.email = email
        self.isLoggedIn = true
    }

    func logOut() throws {
        try KeychainService.remove(Constants.Keychain.sessionTokenKey)
        // Keep deviceId / signing key so the device can re-register quickly.
        self.isLoggedIn = false
        self.email = ""
    }

    /// Requires Face ID / Touch ID / passcode before continuing.
    func requireBiometrics(reason: String) async throws {
        let ctx = LAContext()
        ctx.localizedFallbackTitle = "パスコードを使う"
        var err: NSError?
        guard ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) else {
            throw err ?? NSError(domain: "AuthService", code: -1)
        }
        try await ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)
    }
}
