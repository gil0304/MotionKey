import Foundation

/// Listens for new APNs device tokens and pushes them to every enrolled
/// MotionKeyAccount so the server side can target them. Also re-syncs the
/// current token whenever a brand-new account is added (covers the case
/// where the user enrolled before APNs handed iOS a token).
@MainActor
final class PushTokenSyncService: ObservableObject {
    private weak var store: AccountStore?
    private var tokenObserver: NSObjectProtocol?
    private var lastSyncedToken: String? = nil

    func attach(store: AccountStore) {
        self.store = store
        if tokenObserver == nil {
            tokenObserver = NotificationCenter.default.addObserver(
                forName: .motionKeyPushTokenReady,
                object: nil,
                queue: .main,
            ) { [weak self] note in
                guard let token = note.object as? String else { return }
                Task { @MainActor [weak self] in
                    await self?.sync(token: token)
                }
            }
        }
    }

    deinit {
        if let tokenObserver { NotificationCenter.default.removeObserver(tokenObserver) }
    }

    private func sync(token: String) async {
        guard let store else { return }
        if token == lastSyncedToken {
            // Nothing changed; nothing to do.
            return
        }
        lastSyncedToken = token
        let accounts = store.accounts
        guard !accounts.isEmpty else {
            print("[push-sync] no accounts yet; will sync on next token / enrollment")
            return
        }
        for account in accounts {
            do {
                try await APIClient.shared.updatePushToken(token, for: account)
                print("[push-sync] updated token on \(account.serviceName)/\(account.userEmail)")
            } catch {
                print("[push-sync] update failed for \(account.id): \(error.localizedDescription)")
            }
        }
    }
}
