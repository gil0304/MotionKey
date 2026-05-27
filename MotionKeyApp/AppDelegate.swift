import Foundation
import UIKit

/// SwiftUI's App lifecycle does not deliver the APNs token callbacks AND
/// silently drops the cold-launch notification payload if no UNUserNotification
/// delegate is set yet at the moment iOS hands it over. We mount this
/// UIApplicationDelegate via `@UIApplicationDelegateAdaptor` so both happen
/// before SwiftUI's @StateObject services initialize.
final class AppDelegate: NSObject, UIApplicationDelegate {

    /// userInfo from a notification that launched the app (cold start tap).
    /// PushNotificationService picks this up in its init and replays it.
    static var coldLaunchPushPayload: [AnyHashable: Any]?

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?,
    ) -> Bool {
        if let payload = launchOptions?[.remoteNotification] as? [AnyHashable: Any] {
            print("[push] cold launch from notification; userInfo keys=\(Array(payload.keys))")
            Self.coldLaunchPushPayload = payload
        }
        return true
    }

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data,
    ) {
        NotificationCenter.default.post(
            name: .motionKeyPushTokenReceived,
            object: deviceToken,
        )
    }

    func application(
        _ application: UIApplication,
        didFailToRegisterForRemoteNotificationsWithError error: Error,
    ) {
        NotificationCenter.default.post(
            name: .motionKeyPushTokenFailed,
            object: error,
        )
    }
}
