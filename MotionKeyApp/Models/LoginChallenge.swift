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
    let accountId: String
    let timestamp: Int64 // ms epoch, must match what was signed
    let motionResult: MotionResultDTO
    let signature: String // base64
}

struct ApproveResponse: Decodable {
    let status: String
}

struct RejectRequest: Encodable {
    let challengeId: String
    let accountId: String
}

/// Canonicalized + signed on the iPhone, reconstructed + verified on the server.
/// Field order here is documentary only — JSONEncoder(.sortedKeys) writes the
/// alphabetical bytes that both sides agree on.
struct SignedPayload: Encodable {
    let accountId: String
    let challengeId: String
    let motionPattern: String
    let nonce: String
    let timestamp: Int64
    let userId: String
}
