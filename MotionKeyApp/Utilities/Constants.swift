import Foundation

enum Constants {
    /// Default API base used during enrollment when the user pastes only a
    /// token. Real enrollments always come with their own `base` parameter
    /// in the motionkey:// URL.
    static let defaultAPIBaseURL = URL(string: "http://localhost:3000")!

    /// URL scheme registered in project.yml — also embedded in QR codes.
    static let urlScheme = "motionkey"

    enum Motion {
        /// How much rotation (in either direction) is required to count as success.
        static let minRotationDegrees: Double = 60
        /// Below this, treat the motion as an accidental flick.
        static let minDurationMs: Int = 250
        /// Generous upper bound so a slow, deliberate turn still passes.
        static let maxDurationMs: Int = 8000
        /// Which Euler axis to track.
        /// - `.roll`  → tilting the phone like a steering wheel ("vertical" turn)
        /// - `.pitch` → tipping the top edge forward / back
        /// - `.yaw`   → twisting around the screen-perpendicular axis (the old behavior)
        static let axis: MotionAxis = .roll
    }

    enum MotionAxis { case roll, pitch, yaw }

    enum Keychain {
        static let service = "com.gil.MotionKeyApp"
        /// Per-account signing keys are stored with a tag like
        /// "signingKey.<accountId>" so each enrollment has its own Ed25519 keypair.
        static func signingKeyTag(accountId: String) -> String {
            "signingKey.\(accountId)"
        }
    }

    enum UserDefaultsKeys {
        /// JSON-encoded array of Account values.
        static let accounts = "motionkey.accounts.v1"
    }
}
