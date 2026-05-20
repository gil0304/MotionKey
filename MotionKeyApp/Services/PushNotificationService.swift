import Foundation
import UserNotifications
import UIKit

@MainActor
final class PushNotificationService: NSObject, ObservableObject {
    @Published var pushToken: String? = nil
    @Published var authorized: Bool = false

    override init() {
        super.init()
        UNUserNotificationCenter.current().delegate = self
    }

    func requestAuthorization() async {
        do {
            let granted = try await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound, .badge])
            self.authorized = granted
            if granted {
                await UIApplication.shared.registerForRemoteNotifications()
            }
        } catch {
            self.authorized = false
        }
    }

    func didRegister(deviceToken: Data) {
        self.pushToken = deviceToken.map { String(format: "%02x", $0) }.joined()
    }
}

extension PushNotificationService: UNUserNotificationCenterDelegate {
    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        [.banner, .sound]
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        // TODO: extract challengeId from response.notification.request.content.userInfo
        // and route to ApprovalRequestView.
    }
}
