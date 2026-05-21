import SwiftUI

/// "Real key in a lock" visual. The keyhole stays still; the key tilts and
/// turns as the user rolls the phone. Done with custom Shapes + gradients +
/// rotation3DEffect so it reads as a physical brass key (no asset needed).
struct KeyTurnView: View {
    /// 0.0 → key vertical (locked). 1.0 → key rotated 90° (unlocked).
    var progress: Double
    var unlocked: Bool

    private var rotationDegrees: Double {
        // Tiny overshoot on unlock for a "snap" feel.
        unlocked ? 95 : min(90, max(0, progress * 90))
    }

    var body: some View {
        ZStack {
            backplate
            keyhole
            keyShape
                .rotationEffect(.degrees(rotationDegrees), anchor: .center)
                // 3D depth: as the key "turns in the lock" the bow tips
                // slightly toward / away from the viewer.
                .rotation3DEffect(
                    .degrees(rotationDegrees * 0.25),
                    axis: (x: 1, y: 0, z: 0),
                    anchor: .center,
                    perspective: 0.6,
                )
                .animation(.interactiveSpring(response: 0.25, dampingFraction: 0.6), value: rotationDegrees)
            if unlocked { unlockBurst }
        }
        .frame(width: 240, height: 240)
        .accessibilityLabel("鍵の回転 \(Int(progress * 100)) パーセント")
    }

    // MARK: - Layers

    /// Brass-on-black plate behind the keyhole, with a subtle inner shadow
    /// to imply depth.
    private var backplate: some View {
        Circle()
            .fill(
                RadialGradient(
                    colors: [
                        Color(white: 0.08),
                        Color(white: 0.16),
                        Color(white: 0.06),
                    ],
                    center: .center,
                    startRadius: 8,
                    endRadius: 130,
                ),
            )
            .overlay(
                Circle()
                    .stroke(
                        LinearGradient(
                            colors: [
                                Color(red: 0.85, green: 0.69, blue: 0.32),
                                Color(red: 0.55, green: 0.40, blue: 0.10),
                            ],
                            startPoint: .topLeading,
                            endPoint: .bottomTrailing,
                        ),
                        lineWidth: 3,
                    ),
            )
            .shadow(color: .black.opacity(0.7), radius: 12, x: 0, y: 6)
    }

    /// Round + slot keyhole, recessed.
    private var keyhole: some View {
        KeyholeShape()
            .fill(
                RadialGradient(
                    colors: [
                        Color.black,
                        Color(white: 0.02),
                    ],
                    center: .center,
                    startRadius: 2,
                    endRadius: 40,
                ),
            )
            .overlay(
                KeyholeShape()
                    .stroke(Color.black.opacity(0.9), lineWidth: 1),
            )
            .frame(width: 36, height: 70)
            .shadow(color: .black.opacity(0.8), radius: 2, x: 0, y: 1)
    }

    /// The brass key — bow (round head), shaft, and bit (teeth).
    private var keyShape: some View {
        ZStack {
            BrassKeyShape()
                .fill(brassFill)
                .overlay(
                    BrassKeyShape()
                        .stroke(
                            LinearGradient(
                                colors: [
                                    Color(red: 0.96, green: 0.82, blue: 0.40).opacity(0.9),
                                    Color(red: 0.45, green: 0.30, blue: 0.08),
                                ],
                                startPoint: .topLeading,
                                endPoint: .bottomTrailing,
                            ),
                            lineWidth: 1.2,
                        ),
                )
                // Highlight glint across the top of the bow.
                .overlay(
                    Capsule()
                        .fill(
                            LinearGradient(
                                colors: [
                                    Color.white.opacity(0.55),
                                    Color.white.opacity(0.0),
                                ],
                                startPoint: .top,
                                endPoint: .bottom,
                            ),
                        )
                        .frame(width: 30, height: 8)
                        .offset(x: -6, y: -52)
                        .blendMode(.screen)
                        .allowsHitTesting(false),
                )
        }
        .frame(width: 80, height: 200)
        .shadow(color: .black.opacity(0.55), radius: 4, x: 2, y: 4)
    }

    private var brassFill: LinearGradient {
        LinearGradient(
            colors: [
                Color(red: 0.99, green: 0.83, blue: 0.38),
                Color(red: 0.85, green: 0.62, blue: 0.20),
                Color(red: 0.62, green: 0.42, blue: 0.10),
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing,
        )
    }

    /// Brief glow + outward ring on success.
    private var unlockBurst: some View {
        ZStack {
            Circle()
                .stroke(Color.green.opacity(0.7), lineWidth: 3)
                .frame(width: 220, height: 220)
                .scaleEffect(unlocked ? 1.1 : 0.6)
                .opacity(unlocked ? 0 : 1)
                .animation(.easeOut(duration: 0.8), value: unlocked)
            Image(systemName: "lock.open.fill")
                .resizable().scaledToFit()
                .frame(width: 40, height: 40)
                .foregroundStyle(.green)
                .offset(y: -90)
                .transition(.scale.combined(with: .opacity))
        }
        .allowsHitTesting(false)
    }
}

// MARK: - Custom Shapes

/// Classic keyhole: a circle on top with a thin trapezoid slot going down.
struct KeyholeShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        let circleRadius = rect.width * 0.40
        let circleCenter = CGPoint(x: rect.midX, y: rect.minY + circleRadius + 2)
        p.addEllipse(in: CGRect(
            x: circleCenter.x - circleRadius,
            y: circleCenter.y - circleRadius,
            width: circleRadius * 2,
            height: circleRadius * 2,
        ))
        // Slot widens slightly at the bottom.
        let topWidth = circleRadius * 0.6
        let bottomWidth = circleRadius * 0.95
        let slotTopY = circleCenter.y
        let slotBottomY = rect.maxY - 2
        p.move(to: CGPoint(x: rect.midX - topWidth / 2, y: slotTopY))
        p.addLine(to: CGPoint(x: rect.midX + topWidth / 2, y: slotTopY))
        p.addLine(to: CGPoint(x: rect.midX + bottomWidth / 2, y: slotBottomY))
        p.addLine(to: CGPoint(x: rect.midX - bottomWidth / 2, y: slotBottomY))
        p.closeSubpath()
        return p
    }
}

/// A skeleton-key silhouette: a hollow ring (bow) at the top, a vertical
/// shaft, and two square teeth (bit) on the lower right.
struct BrassKeyShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        let cx = rect.midX
        // Bow (round head with a hole).
        let bowRadius: CGFloat = rect.width * 0.42
        let bowCenter = CGPoint(x: cx, y: rect.minY + bowRadius + 4)
        let bowOuter = CGRect(
            x: bowCenter.x - bowRadius,
            y: bowCenter.y - bowRadius,
            width: bowRadius * 2,
            height: bowRadius * 2,
        )
        let bowInnerRadius: CGFloat = bowRadius * 0.45
        let bowInner = CGRect(
            x: bowCenter.x - bowInnerRadius,
            y: bowCenter.y - bowInnerRadius,
            width: bowInnerRadius * 2,
            height: bowInnerRadius * 2,
        )
        p.addEllipse(in: bowOuter)
        p.addEllipse(in: bowInner)

        // Shaft.
        let shaftWidth: CGFloat = rect.width * 0.24
        let shaftTop = bowCenter.y + bowRadius - 2
        let shaftBottom = rect.maxY - 4
        let shaftRect = CGRect(
            x: cx - shaftWidth / 2,
            y: shaftTop,
            width: shaftWidth,
            height: shaftBottom - shaftTop,
        )
        p.addRoundedRect(in: shaftRect, cornerSize: CGSize(width: 3, height: 3))

        // Two teeth (bit) on the right side near the tip.
        let toothWidth: CGFloat = shaftWidth * 0.7
        let toothHeight: CGFloat = 10
        let tooth1 = CGRect(
            x: cx + shaftWidth / 2 - 1,
            y: shaftBottom - 36,
            width: toothWidth,
            height: toothHeight,
        )
        let tooth2 = CGRect(
            x: cx + shaftWidth / 2 - 1,
            y: shaftBottom - 18,
            width: toothWidth * 0.7,
            height: toothHeight,
        )
        p.addRect(tooth1)
        p.addRect(tooth2)

        return p
    }
}

#Preview {
    VStack(spacing: 24) {
        KeyTurnView(progress: 0, unlocked: false)
        KeyTurnView(progress: 0.5, unlocked: false)
        KeyTurnView(progress: 1, unlocked: true)
    }
    .padding()
    .background(Color.black)
}
