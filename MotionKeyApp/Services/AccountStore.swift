import Foundation

/// Persists the list of enrolled accounts in UserDefaults. Private keys live
/// in Keychain (one per account) and are referenced via account.id.
@MainActor
final class AccountStore: ObservableObject {
    @Published private(set) var accounts: [Account] = []

    private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        load()
    }

    func add(_ account: Account) {
        accounts.removeAll { $0.id == account.id }
        accounts.insert(account, at: 0)
        persist()
    }

    func remove(_ account: Account) {
        accounts.removeAll { $0.id == account.id }
        // Drop the private key too; the server has already invalidated it.
        try? KeychainService.remove(Constants.Keychain.signingKeyTag(accountId: account.id))
        persist()
    }

    func markUsed(_ id: String) {
        guard let idx = accounts.firstIndex(where: { $0.id == id }) else { return }
        accounts[idx].lastUsedAt = Date()
        persist()
    }

    private func load() {
        guard let data = defaults.data(forKey: Constants.UserDefaultsKeys.accounts) else { return }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        accounts = (try? decoder.decode([Account].self, from: data)) ?? []
    }

    private func persist() {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        guard let data = try? encoder.encode(accounts) else { return }
        defaults.set(data, forKey: Constants.UserDefaultsKeys.accounts)
    }
}
