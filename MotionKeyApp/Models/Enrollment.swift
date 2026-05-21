import Foundation

/// Parsed from a motionkey://enroll?token=...&base=... URL (or pasted by hand).
struct EnrollmentURL: Equatable, Identifiable {
    /// Make it usable with SwiftUI's `.sheet(item:)`.
    var id: String { token }

    let token: String
    let base: URL

    init?(url: URL) {
        // Accept both motionkey://enroll?... and motionkey:enroll?...
        let isOurScheme = url.scheme == Constants.urlScheme
        let isEnroll = url.host == "enroll" || url.path.hasPrefix("enroll")
        guard isOurScheme, isEnroll else { return nil }
        guard let comps = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
        let qs = comps.queryItems ?? []
        guard let token = qs.first(where: { $0.name == "token" })?.value, !token.isEmpty else { return nil }
        guard let baseStr = qs.first(where: { $0.name == "base" })?.value,
              let baseURL = URL(string: baseStr) else { return nil }
        self.token = token
        self.base = baseURL
    }
}

/// Server response from GET /api/2fa/enroll/info — shown to the user before
/// they confirm with Face ID.
struct EnrollInfoResponse: Decodable {
    let serviceName: String
    let userEmail: String
    let expiresAt: Date
}

struct EnrollCompleteRequest: Encodable {
    let token: String
    let label: String
    let publicKey: String
    let pushToken: String?
}

struct EnrollCompleteResponse: Decodable {
    let accountId: String
    let userId: String
    let userEmail: String
    let serviceName: String
    let serviceBaseURL: String
}
