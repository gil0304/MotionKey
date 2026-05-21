import Foundation

enum Constants {
    /// Default API base used during enrollment when the user pastes only a
    /// token. Real enrollments always come with their own `base` parameter
    /// in the motionkey:// URL.
    static let defaultAPIBaseURL = URL(string: "http://localhost:3000")!

    /// URL scheme registered in project.yml — also embedded in QR codes.
    static let urlScheme = "motionkey"

    enum Motion {
        static let minRotationDegrees: Double = 60
        static let minDurationMs: Int = 300
        static let maxDurationMs: Int = 2000
    }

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
