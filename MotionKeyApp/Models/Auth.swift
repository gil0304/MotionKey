import Foundation

struct LoginAPIRequest: Encodable {
    let email: String
    let password: String
}

struct LoginResponse: Decodable {
    let userId: String
    let email: String
    let token: String
    let expiresAt: Date
}
