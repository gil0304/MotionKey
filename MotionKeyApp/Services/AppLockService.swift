import Foundation
import LocalAuthentication

/// App-level lock. The Motion Key app has no user account — it just holds a
/// list of enrollments and gates them behind the device's biometrics/passcode.
@MainActor
final class AppLockService: ObservableObject {
    @Published private(set) var isUnlocked: Bool = false
    @Published private(set) var lastError: String? = nil

    /// Call on app launch / when returning from background.
    func authenticate() async {
        lastError = nil
        let ctx = LAContext()
        ctx.localizedFallbackTitle = "パスコードを使う"
        var policyError: NSError?
        guard ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &policyError) else {
            // No biometrics + no passcode set → we still need to gate, fail closed.
            lastError = policyError?.localizedDescription ?? "認証が利用できません"
            return
        }
        do {
            try await ctx.evaluatePolicy(
                .deviceOwnerAuthentication,
                localizedReason: "Motion Key を開くために本人確認します",
            )
            isUnlocked = true
        } catch {
            isUnlocked = false
            lastError = error.localizedDescription
        }
    }

    /// Use this for sensitive actions inside the app (approving a login,
    /// adding a new account).
    func requireBiometrics(reason: String) async throws {
        let ctx = LAContext()
        ctx.localizedFallbackTitle = "パスコードを使う"
        var err: NSError?
        guard ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) else {
            throw err ?? NSError(domain: "AppLockService", code: -1)
        }
        try await ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)
    }

    func lock() {
        isUnlocked = false
    }
}
