import Foundation

enum Constants {
    // Adjust to your local dev IP when testing on a real iPhone.
    // The simulator can use http://localhost:3000 but a physical device cannot.
    static let apiBaseURL = URL(string: "http://localhost:3000")!

    enum Motion {
        // Mirror lib/types & server constants.
        static let minRotationDegrees: Double = 60
        static let minDurationMs: Int = 300
        static let maxDurationMs: Int = 2000
    }

    enum Keychain {
        static let service = "com.example.MotionKeyApp"
        static let signingKeyTag = "com.example.MotionKeyApp.signingKey"
        static let deviceIdKey = "deviceId"
        static let userIdKey = "userId"
        static let sessionTokenKey = "sessionToken"
    }
}
