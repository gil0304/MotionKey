import Foundation

struct DeviceRegisterRequest: Encodable {
    let deviceName: String
    let deviceType: String // "ios"
    let publicKey: String  // base64 raw Ed25519
    let pushToken: String?
}

struct DeviceRegisterResponse: Decodable {
    let deviceId: String
}
