import Foundation
import UserNotifications
import UIKit

extension Notification.Name {
    static let motionKeyPushTokenReceived = Notification.Name("motionKey.pushTokenReceived")
    static let motionKeyPushTokenFailed   = Notification.Name("motionKey.pushTokenFailed")
}

/// A push notification the user tapped that we still need to route to its
/// ApprovalRequestView. Set from the UNUserNotificationCenter delegate.
struct PushApprovalRef: Identifiable, Equatable {
    let accountId: String
    let challengeId: String
    var id: String { challengeId }
}

@MainActor
final class PushNotificationService: NSObject, ObservableObject {
    @Published var pushToken: String? = nil
    @Published var authorized: Bool = false
    @Published var lastError: String? = nil
    /// Set when the user taps a push notification. Cleared after the
    /// approval flow finishes (or the user dismisses).
    @Published var pendingApproval: PushApprovalRef? = nil

    private var tokenObserver: NSObjectProtocol?
    private var failObserver: NSObjectProtocol?

    override init() {
        super.init()
        UNUserNotificationCenter.current().delegate = self

        // Bridge from AppDelegate (UIKit lifecycle) → SwiftUI @Published state.
        tokenObserver = NotificationCenter.default.addObserver(
            forName: .motionKeyPushTokenReceived,
            object: nil,
            queue: .main,
        ) { [weak self] note in
            guard let data = note.object as? Data else { return }
            Task { @MainActor [weak self] in
                self?.didRegister(deviceToken: data)
            }
        }
        failObserver = NotificationCenter.default.addObserver(
            forName: .motionKeyPushTokenFailed,
            object: nil,
            queue: .main,
        ) { [weak self] note in
            let msg = (note.object as? Error)?.localizedDescription ?? "unknown"
            Task { @MainActor [weak self] in
                self?.lastError = msg
                print("[push] register failed: \(msg)")
            }
        }
    }

    deinit {
        if let tokenObserver { NotificationCenter.default.removeObserver(tokenObserver) }
        if let failObserver { NotificationCenter.default.removeObserver(failObserver) }
    }

    func requestAuthorization() async {
        do {
            let granted = try await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound, .badge])
            self.authorized = granted
            if granted {
                UIApplication.shared.registerForRemoteNotifications()
            }
        } catch {
            self.authorized = false
            self.lastError = error.localizedDescription
        }
    }

    func didRegister(deviceToken: Data) {
        let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
        self.pushToken = hex
        self.lastError = nil
        print("[push] token received: \(hex.prefix(16))…")
        // Post a second notification so any subscriber (e.g. AccountStore-aware
        // service) can sync the token to every enrolled RP.
        NotificationCenter.default.post(
            name: .motionKeyPushTokenReady,
            object: hex,
        )
    }
}

extension Notification.Name {
    /// Fires once a fully-decoded push token (hex string) is available.
    static let motionKeyPushTokenReady = Notification.Name("motionKey.pushTokenReady")
}

extension PushNotificationService: UNUserNotificationCenterDelegate {
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
    ) async -> UNNotificationPresentationOptions {
        [.banner, .sound]
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
    ) async {
        let userInfo = response.notification.request.content.userInfo
        print("[push] tap received; userInfo keys=\(Array(userInfo.keys))")
        guard let accountId = userInfo["accountId"] as? String,
              let challengeId = userInfo["challengeId"] as? String
        else {
            print("[push] notification tap missing accountId/challengeId; userInfo=\(userInfo)")
            return
        }
        print("[push] routing to account=\(accountId) challenge=\(challengeId)")
        await MainActor.run {
            self.pendingApproval = PushApprovalRef(
                accountId: accountId,
                challengeId: challengeId,
            )
        }
    }
}
