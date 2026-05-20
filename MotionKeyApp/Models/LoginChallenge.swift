import Foundation

struct PendingChallenge: Identifiable, Decodable, Equatable {
    let challengeId: String
    let nonce: String
    let serviceName: String
    let browser: String
    let os: String
    let createdAt: Date
    let expiresAt: Date

    var id: String { challengeId }
}

struct PendingChallengesResponse: Decodable {
    let challenges: [PendingChallenge]
}

struct ApproveRequest: Encodable {
    let challengeId: String
    let deviceId: String
    let timestamp: Int64 // ms epoch, must match what was signed
    let motionResult: MotionResultDTO
    let signature: String // base64
}

struct ApproveResponse: Decodable {
    let status: String
}

struct RejectRequest: Encodable {
    let challengeId: String
    let deviceId: String
}

/// The exact payload the server will canonicalize and verify.
/// Field order matters here ONLY for documentation — JSONEncoder
/// with `.sortedKeys` produces the canonical (alphabetical) bytes.
struct SignedPayload: Encodable {
    let challengeId: String
    let deviceId: String
    let motionPattern: String
    let nonce: String
    let timestamp: Int64
    let userId: String
}
