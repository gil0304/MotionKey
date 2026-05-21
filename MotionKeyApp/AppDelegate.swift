import Foundation
import UIKit

/// SwiftUI's App lifecycle does not deliver the APNs device-token callbacks,
/// so we mount a UIKit delegate via `@UIApplicationDelegateAdaptor` in
/// `MotionKeyApp` and forward the few events we care about through
/// `NotificationCenter` to `PushNotificationService`.
final class AppDelegate: NSObject, UIApplicationDelegate {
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
