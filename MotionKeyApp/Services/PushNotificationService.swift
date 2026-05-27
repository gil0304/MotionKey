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

        // Cold-launch from a notification tap — AppDelegate captured the
        // payload before UNUserNotificationCenter.delegate was set; replay it
        // now so we route to the right approval screen even on first launch.
        if let payload = AppDelegate.coldLaunchPushPayload {
            AppDelegate.coldLaunchPushPayload = nil
            ingest(userInfo: payload, origin: "cold-launch")
        }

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
        // Extract the two String fields here (Sendable) so we don't carry
        // the non-Sendable [AnyHashable: Any] across the actor boundary.
        let userInfo = response.notification.request.content.userInfo
        let accountId = userInfo["accountId"] as? String
        let challengeId = userInfo["challengeId"] as? String
        let keyList = userInfo.keys.map { "\($0)" }
        await MainActor.run {
            self.ingest(
                accountId: accountId,
                challengeId: challengeId,
                keyList: keyList,
                origin: "tap",
            )
        }
    }
}

extension PushNotificationService {
    /// Shared parser for both cold-launch and runtime taps.
    func ingest(userInfo: [AnyHashable: Any], origin: String) {
        let keyList = userInfo.keys.map { "\($0)" }
        let accountId = userInfo["accountId"] as? String
        let challengeId = userInfo["challengeId"] as? String
        ingest(accountId: accountId, challengeId: challengeId, keyList: keyList, origin: origin)
    }

    func ingest(accountId: String?, challengeId: String?, keyList: [String], origin: String) {
        print("[push] ingest (\(origin)); keys=\(keyList)")
        guard let accountId, let challengeId else {
            print("[push] ingest skipped: missing accountId/challengeId")
            return
        }
        print("[push] routing (\(origin)) → account=\(accountId) challenge=\(challengeId)")
        self.pendingApproval = PushApprovalRef(
            accountId: accountId,
            challengeId: challengeId,
        )
    }
}
