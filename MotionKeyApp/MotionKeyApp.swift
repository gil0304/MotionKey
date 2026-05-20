import SwiftUI

@main
struct MotionKeyApp: App {
    @StateObject private var auth = AuthService()
    @StateObject private var push = PushNotificationService()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(auth)
                .environmentObject(push)
                .task {
                    await push.requestAuthorization()
                }
        }
    }
}

struct RootView: View {
    @EnvironmentObject var auth: AuthService

    var body: some View {
        if auth.isLoggedIn {
            HomeView()
        } else {
            LoginView()
        }
    }
}
