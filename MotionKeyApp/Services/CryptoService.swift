import Foundation
import CryptoKit

/// Per-account Ed25519 signing. Each enrollment has its own keypair stored
/// in the Keychain — no cross-RP correlation.
enum CryptoService {
    /// Generate + persist a brand new keypair for an enrollment in progress.
    /// Returns the public key (base64 raw 32 bytes) to post to the server.
    /// The accountId is not known yet; we key it under a temporary tag
    /// and rename to the real account tag once /enroll/complete returns.
    static func generatePendingKeypair() throws -> (publicKeyBase64: String, privateKeyData: Data) {
        let key = Curve25519.Signing.PrivateKey()
        return (key.publicKey.rawRepresentation.base64EncodedString(), key.rawRepresentation)
    }

    static func storeKey(_ data: Data, for accountId: String) throws {
        try KeychainService.setData(data, for: Constants.Keychain.signingKeyTag(accountId: accountId))
    }

    /// Canonicalize + sign for a given account. Output is base64 of the raw signature.
    /// Must produce the same bytes as lib/signature.ts#canonicalize on the server.
    static func sign(_ payload: SignedPayload, accountId: String) throws -> String {
        let keyData = try KeychainService.data(for: Constants.Keychain.signingKeyTag(accountId: accountId))
        guard let keyData else { throw NSError(domain: "CryptoService", code: -1, userInfo: [NSLocalizedDescriptionKey: "鍵が見つかりません"]) }
        let key = try Curve25519.Signing.PrivateKey(rawRepresentation: keyData)
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        let data = try encoder.encode(payload)
        return try key.signature(for: data).base64EncodedString()
    }
}
