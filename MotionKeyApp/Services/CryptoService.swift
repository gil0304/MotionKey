import Foundation
import CryptoKit

enum CryptoService {
    /// Returns the existing signing key, or creates+stores a new one.
    static func ensureSigningKey() throws -> Curve25519.Signing.PrivateKey {
        if let data = try KeychainService.data(for: Constants.Keychain.signingKeyTag) {
            return try Curve25519.Signing.PrivateKey(rawRepresentation: data)
        }
        let key = Curve25519.Signing.PrivateKey()
        try KeychainService.setData(key.rawRepresentation, for: Constants.Keychain.signingKeyTag)
        return key
    }

    static func publicKeyBase64() throws -> String {
        let key = try ensureSigningKey()
        return key.publicKey.rawRepresentation.base64EncodedString()
    }

    /// Canonicalize + sign. Output is base64 of the raw Ed25519 signature.
    /// IMPORTANT: must produce the same bytes the server's `canonicalize()` produces.
    static func sign(_ payload: SignedPayload) throws -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        let data = try encoder.encode(payload)
        let key = try ensureSigningKey()
        let signature = try key.signature(for: data)
        return signature.base64EncodedString()
    }
}
