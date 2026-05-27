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
                    // Drain notification-tap that cold-launched the app
                    // *after* the lock screen has dismissed and
                    // AccountsListView has had a tick to lay out.
                    // Mounting AccountsListView + PushApprovalContainer
                    // in the same render pass was crashing on iOS 26.
                    try? await Task.sleep(nanoseconds: 120_000_000)
                    push.drainColdLaunchPayloadIfAny()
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
        // ZStack overlay (not `.fullScreenCover(item:)`) for the push-tap
        // approval screen. `fullScreenCover(item:)` has a well-known
        // SwiftUI quirk: if the bound item is already non-nil at the
        // moment the modifier mounts (= we set pendingApproval while the
        // lock screen was up, then the user unlocks), the cover sometimes
        // never presents. Treating the approval view as a plain conditional
        // layer makes presentation deterministic.
        ZStack {
            if lock.isUnlocked {
                AccountsListView(pendingEnrollment: $pendingEnrollment)
            } else {
                AppLockView()
            }

            if lock.isUnlocked, let ref = push.pendingApproval {
                PushApprovalContainer(ref: ref) {
                    push.pendingApproval = nil
                }
                // Force-inject env: child views are conditionally rendered,
                // SwiftUI normally inherits, but re-asserting here is cheap
                // and immune to iOS-version propagation quirks.
                .environmentObject(lock)
                .environmentObject(store)
                .environmentObject(push)
                .background(Color(uiColor: .systemBackground))
                .transition(.opacity.combined(with: .move(edge: .bottom)))
                .zIndex(1)
            }
        }
        .animation(.easeOut(duration: 0.2), value: push.pendingApproval?.id)
        .animation(.easeOut(duration: 0.2), value: lock.isUnlocked)
    }
}
