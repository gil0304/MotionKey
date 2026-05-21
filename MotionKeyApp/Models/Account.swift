import Foundation

/// One enrolled Relying Party (web service). Stored locally in UserDefaults.
/// The matching Ed25519 private key lives in the Keychain under
/// `Constants.Keychain.signingKeyTag(accountId:)`.
struct Account: Codable, Identifiable, Equatable {
    let id: String           // accountId returned by /enroll/complete
    let userId: String       // user id at the RP (not displayed; sent in signed payloads)
    let userEmail: String    // shown in the UI as the account label
    let serviceName: String  // shown in the UI as the service label
    let serviceBaseURL: URL  // where mobile API calls go for this account
    var label: String        // user-chosen, e.g. "Ryogo's iPhone"
    let enrolledAt: Date
    var lastUsedAt: Date?
}
