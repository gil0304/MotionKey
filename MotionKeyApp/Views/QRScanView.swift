import SwiftUI
import AVFoundation
import UIKit

/// SwiftUI wrapper for an AVCaptureSession-based QR scanner.
/// Calls `onScan` with the decoded payload (typically a motionkey:// URL)
/// and then auto-dismisses via the binding.
struct QRScanView: View {
    @Binding var isPresented: Bool
    let onScan: (String) -> Void

    @State private var permission: Permission = .undetermined

    enum Permission {
        case undetermined
        case authorized
        case denied
        case unsupported // simulator / no camera
    }

    var body: some View {
        NavigationStack {
            Group {
                switch permission {
                case .undetermined:
                    ProgressView("カメラ準備中…")
                case .authorized:
                    ScannerRepresentable { code in
                        onScan(code)
                        isPresented = false
                    }
                    .ignoresSafeArea()
                    .overlay(alignment: .bottom) { hintBar }
                case .denied:
                    permissionDeniedView
                case .unsupported:
                    unsupportedView
                }
            }
            .navigationTitle("QR をスキャン")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("閉じる") { isPresented = false }
                }
            }
            .task { await checkPermission() }
        }
    }

    private var hintBar: some View {
        Text("Web の「2段階認証」画面に表示された QR をフレーム内に")
            .font(.footnote)
            .padding(12)
            .background(.ultraThinMaterial)
            .clipShape(Capsule())
            .padding(.bottom, 32)
    }

    private var permissionDeniedView: some View {
        VStack(spacing: 16) {
            Image(systemName: "video.slash")
                .resizable().scaledToFit().frame(width: 48, height: 48)
                .foregroundStyle(.secondary)
            Text("カメラへのアクセスが許可されていません")
                .font(.headline)
            Text("設定アプリで Motion Key にカメラ権限を与えてください。")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal)
            Button("設定を開く") {
                if let url = URL(string: UIApplication.openSettingsURLString) {
                    UIApplication.shared.open(url)
                }
            }
            .buttonStyle(.borderedProminent)
        }
        .padding()
    }

    private var unsupportedView: some View {
        VStack(spacing: 16) {
            Image(systemName: "iphone.gen3.slash")
                .resizable().scaledToFit().frame(width: 48, height: 48)
                .foregroundStyle(.secondary)
            Text("このデバイスではカメラが使えません")
                .font(.headline)
            Text("シミュレータで試している場合は、登録 URL を貼り付けて進めてください。")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .padding(.horizontal)
        }
        .padding()
    }

    private func checkPermission() async {
        // Detect simulator / no camera.
        guard AVCaptureDevice.default(for: .video) != nil else {
            permission = .unsupported
            return
        }
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            permission = .authorized
        case .denied, .restricted:
            permission = .denied
        case .notDetermined:
            let granted = await AVCaptureDevice.requestAccess(for: .video)
            permission = granted ? .authorized : .denied
        @unknown default:
            permission = .denied
        }
    }
}

// MARK: - UIKit camera plumbing

private struct ScannerRepresentable: UIViewControllerRepresentable {
    let onScan: (String) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onScan: onScan) }

    func makeUIViewController(context: Context) -> ScannerViewController {
        let vc = ScannerViewController()
        vc.delegate = context.coordinator
        return vc
    }

    func updateUIViewController(_ uiViewController: ScannerViewController, context: Context) {}

    final class Coordinator: ScannerViewControllerDelegate {
        let onScan: (String) -> Void
        init(onScan: @escaping (String) -> Void) { self.onScan = onScan }
        func scanner(_: ScannerViewController, didFind code: String) {
            onScan(code)
        }
    }
}

protocol ScannerViewControllerDelegate: AnyObject {
    func scanner(_ controller: ScannerViewController, didFind code: String)
}

final class ScannerViewController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    weak var delegate: ScannerViewControllerDelegate?

    private let session = AVCaptureSession()
    private var preview: AVCaptureVideoPreviewLayer?
    private var hasFired = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        setup()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        preview?.frame = view.bounds
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        if !session.isRunning {
            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                self?.session.startRunning()
            }
        }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        if session.isRunning {
            session.stopRunning()
        }
    }

    private func setup() {
        guard let device = AVCaptureDevice.default(for: .video),
              let input = try? AVCaptureDeviceInput(device: device),
              session.canAddInput(input)
        else { return }
        session.addInput(input)

        let output = AVCaptureMetadataOutput()
        guard session.canAddOutput(output) else { return }
        session.addOutput(output)
        output.metadataObjectTypes = [.qr]
        output.setMetadataObjectsDelegate(self, queue: .main)

        let layer = AVCaptureVideoPreviewLayer(session: session)
        layer.videoGravity = .resizeAspectFill
        layer.frame = view.bounds
        view.layer.addSublayer(layer)
        preview = layer
    }

    func metadataOutput(
        _ output: AVCaptureMetadataOutput,
        didOutput metadataObjects: [AVMetadataObject],
        from connection: AVCaptureConnection,
    ) {
        guard !hasFired,
              let obj = metadataObjects.first as? AVMetadataMachineReadableCodeObject,
              let value = obj.stringValue
        else { return }
        hasFired = true
        // Haptic feedback so user knows the scan registered.
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        delegate?.scanner(self, didFind: value)
    }
}
