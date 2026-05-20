import Foundation

enum APIError: Error {
    case http(Int, String?)
    case decoding(Error)
    case transport(Error)
}

final class APIClient {
    static let shared = APIClient()

    private let session: URLSession
    private let decoder: JSONDecoder

    init(session: URLSession = .shared) {
        self.session = session
        self.decoder = JSONDecoder()
        self.decoder.dateDecodingStrategy = .iso8601
    }

    var deviceId: String? {
        (try? KeychainService.string(for: Constants.Keychain.deviceIdKey)) ?? nil
    }

    var sessionToken: String? {
        (try? KeychainService.string(for: Constants.Keychain.sessionTokenKey)) ?? nil
    }

    // MARK: - Public

    func login(email: String, password: String) async throws -> LoginResponse {
        var req = try makeRequest("/api/auth/login", method: "POST", mobile: false, authed: false)
        let payload = LoginAPIRequest(email: email, password: password)
        req.httpBody = try JSONEncoder().encode(payload)
        return try await send(req)
    }

    func pendingChallenges() async throws -> [PendingChallenge] {
        let req = try makeRequest("/api/mobile/challenges/pending", method: "GET", mobile: true)
        let res: PendingChallengesResponse = try await send(req)
        return res.challenges
    }

    func approve(_ payload: ApproveRequest) async throws -> ApproveResponse {
        var req = try makeRequest("/api/mobile/challenges/approve", method: "POST", mobile: true)
        req.httpBody = try JSONEncoder().encode(payload)
        return try await send(req)
    }

    func reject(_ payload: RejectRequest) async throws {
        var req = try makeRequest("/api/mobile/challenges/reject", method: "POST", mobile: true)
        req.httpBody = try JSONEncoder().encode(payload)
        let _: EmptyResponse = try await send(req)
    }

    func registerDevice(_ payload: DeviceRegisterRequest) async throws -> DeviceRegisterResponse {
        var req = try makeRequest("/api/devices/register", method: "POST", mobile: false)
        req.httpBody = try JSONEncoder().encode(payload)
        return try await send(req)
    }

    // MARK: - Internals

    private func makeRequest(
        _ path: String,
        method: String,
        mobile: Bool,
        authed: Bool = true
    ) throws -> URLRequest {
        var req = URLRequest(url: Constants.apiBaseURL.appendingPathComponent(path))
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if mobile, let id = deviceId {
            req.setValue(id, forHTTPHeaderField: "x-device-id")
        }
        if !mobile, authed, let token = sessionToken {
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        return req
    }

    private func send<T: Decodable>(_ req: URLRequest) async throws -> T {
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: req)
        } catch {
            throw APIError.transport(error)
        }
        let http = response as? HTTPURLResponse
        let status = http?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            throw APIError.http(status, String(data: data, encoding: .utf8))
        }
        if T.self == EmptyResponse.self {
            return EmptyResponse() as! T
        }
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            throw APIError.decoding(error)
        }
    }
}

struct EmptyResponse: Decodable {}
