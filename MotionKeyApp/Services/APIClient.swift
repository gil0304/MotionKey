import Foundation

enum APIError: Error, LocalizedError {
    case http(Int, String?)
    case decoding(Error)
    case transport(Error)

    var errorDescription: String? {
        switch self {
        case .http(let status, let body):
            // The web side returns `{"error": "..."}` on failure. Surface that
            // string verbatim if we can parse it; otherwise show the status.
            if let body,
               let data = body.data(using: .utf8),
               let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let msg = json["error"] as? String {
                return msg
            }
            return "サーバーエラー (HTTP \(status))"
        case .decoding:
            return "サーバーからの応答を解釈できませんでした"
        case .transport(let underlying):
            return underlying.localizedDescription
        }
    }
}

/// Per-RP API client. Authenticator-style: the iPhone has no global user
/// session — every mobile call is scoped to an enrolled Account (and points
/// to whatever base URL that account was enrolled against).
final class APIClient {
    /// Convenience singleton — APIClient is now stateless across accounts so
    /// sharing one instance is fine.
    static let shared = APIClient()

    private let session: URLSession
    private let decoder: JSONDecoder
    private let encoder: JSONEncoder

    init(session: URLSession = .shared) {
        self.session = session
        self.decoder = JSONDecoder()
        self.decoder.dateDecodingStrategy = .iso8601
        self.encoder = JSONEncoder()
        self.encoder.dateEncodingStrategy = .iso8601
    }

    // MARK: - Enrollment (unauthenticated, scoped to an in-flight token)

    func enrollInfo(base: URL, token: String) async throws -> EnrollInfoResponse {
        let url = base
            .appendingPathComponent("/api/2fa/enroll/info")
            .appendingQuery(token: token)
        var req = URLRequest(url: url)
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        return try await send(req)
    }

    func enrollComplete(
        base: URL,
        payload: EnrollCompleteRequest,
    ) async throws -> EnrollCompleteResponse {
        var req = URLRequest(url: base.appendingPathComponent("/api/2fa/enroll/complete"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try encoder.encode(payload)
        return try await send(req)
    }

    // MARK: - Mobile, scoped to an Account

    func pendingChallenges(for account: Account) async throws -> [PendingChallenge] {
        var req = URLRequest(url: account.serviceBaseURL.appendingPathComponent("/api/mobile/challenges/pending"))
        req.setValue(account.id, forHTTPHeaderField: "x-account-id")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        let res: PendingChallengesResponse = try await send(req)
        return res.challenges
    }

    func fetchChallenge(id: String, for account: Account) async throws -> PendingChallenge {
        var req = URLRequest(
            url: account.serviceBaseURL.appendingPathComponent("/api/mobile/challenges/\(id)"),
        )
        req.setValue(account.id, forHTTPHeaderField: "x-account-id")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        return try await send(req)
    }

    func approve(_ payload: ApproveRequest, for account: Account) async throws -> ApproveResponse {
        var req = URLRequest(url: account.serviceBaseURL.appendingPathComponent("/api/mobile/challenges/approve"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(account.id, forHTTPHeaderField: "x-account-id")
        req.httpBody = try encoder.encode(payload)
        return try await send(req)
    }

    func reject(_ payload: RejectRequest, for account: Account) async throws {
        var req = URLRequest(url: account.serviceBaseURL.appendingPathComponent("/api/mobile/challenges/reject"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(account.id, forHTTPHeaderField: "x-account-id")
        req.httpBody = try encoder.encode(payload)
        let _: EmptyResponse = try await send(req)
    }

    /// Late-binding push token update — used when APNs hands us a token
    /// after the enrollment that needs it has already completed.
    func updatePushToken(_ token: String, for account: Account) async throws {
        var req = URLRequest(url: account.serviceBaseURL.appendingPathComponent("/api/mobile/accounts/push-token"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(account.id, forHTTPHeaderField: "x-account-id")
        req.httpBody = try encoder.encode(["pushToken": token])
        let _: EmptyResponse = try await send(req)
    }

    // MARK: - Internals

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

private extension URL {
    func appendingQuery(token: String) -> URL {
        var c = URLComponents(url: self, resolvingAgainstBaseURL: false)!
        c.queryItems = (c.queryItems ?? []) + [URLQueryItem(name: "token", value: token)]
        return c.url ?? self
    }
}
