import SwiftUI

struct AppLockView: View {
    @EnvironmentObject var lock: AppLockService

    var body: some View {
        VStack(spacing: 24) {
            Spacer()
            Image(systemName: "lock.fill")
                .resizable()
                .scaledToFit()
                .frame(width: 64, height: 64)
                .foregroundStyle(.secondary)
            Text("Motion Key")
                .font(.title2)
                .bold()
            Text("ロック解除には Face ID / Touch ID / パスコードを使います")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 32)
            if let err = lock.lastError {
                Text(err)
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .padding(.horizontal)
                    .multilineTextAlignment(.center)
            }
            Button {
                Task { await lock.authenticate() }
            } label: {
                Label("ロック解除", systemImage: "faceid")
                    .padding(.horizontal, 24)
                    .padding(.vertical, 12)
            }
            .buttonStyle(.borderedProminent)
            Spacer()
        }
        .padding()
    }
}
