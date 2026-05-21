import SwiftUI

@main
struct MotionKeyApp: App {
    // Mounts the UIKit AppDelegate so we get APNs token callbacks; the
    // delegate forwards them through NotificationCenter to PushNotificationService.
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    @StateObject private var lock = AppLockService()
    @StateObject private var store = AccountStore()
    @StateObject private var push = PushNotificationService()
    @StateObject private var pushSync = PushTokenSyncService()
    @State private var pendingEnrollment: EnrollmentURL? = nil

    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView(pendingEnrollment: $pendingEnrollment)
                .environmentObject(lock)
                .environmentObject(store)
                .environmentObject(push)
                .task {
                    pushSync.attach(store: store)
                    await push.requestAuthorization()
                    if !lock.isUnlocked {
                        await lock.authenticate()
                    }
                }
                .onChange(of: scenePhase) { phase in
                    if phase == .background {
                        lock.lock()
                    } else if phase == .active && !lock.isUnlocked {
                        Task { await lock.authenticate() }
                    }
                }
                .onOpenURL { url in
                    if let parsed = EnrollmentURL(url: url) {
                        pendingEnrollment = parsed
                    }
                }
        }
    }
}

struct RootView: View {
    @EnvironmentObject var lock: AppLockService
    @EnvironmentObject var store: AccountStore
    @EnvironmentObject var push: PushNotificationService
    @Binding var pendingEnrollment: EnrollmentURL?

    var body: some View {
        Group {
            if lock.isUnlocked {
                AccountsListView(pendingEnrollment: $pendingEnrollment)
                    // Mount only on the unlocked branch — a push tap received
                    // while locked sits in push.pendingApproval and is
                    // presented automatically once the user unlocks.
                    .fullScreenCover(item: $push.pendingApproval) { ref in
                        // Re-inject environment objects: `fullScreenCover`
                        // content lives in a separate presentation host and
                        // doesn't reliably inherit @EnvironmentObject across
                        // every iOS version. Skipping these crashes the app
                        // with "No ObservableObject of type … found" as soon
                        // as the cover tries to render.
                        PushApprovalContainer(ref: ref) {
                            push.pendingApproval = nil
                        }
                        .environmentObject(lock)
                        .environmentObject(store)
                        .environmentObject(push)
                    }
            } else {
                AppLockView()
            }
        }
    }
}
