"use client";

type Props = {
  // 0..100 — drives rotation of the key in the keyhole.
  progress: number;
  unlocked: boolean;
};

export function KeyholeAnimation({ progress, unlocked }: Props) {
  const angle = unlocked ? 90 : Math.min(90, (progress / 100) * 90);
  return (
    <div
      aria-hidden
      style={{
        width: 160,
        height: 160,
        margin: "0 auto 24px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg viewBox="0 0 100 100" width="160" height="160">
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke="#2a2a35"
          strokeWidth="2"
        />
        <g
          style={{
            transformOrigin: "50px 50px",
            transform: `rotate(${angle}deg)`,
            transition: "transform 200ms ease-out",
          }}
        >
          <circle cx="50" cy="42" r="8" fill="var(--accent)" />
          <rect x="46" y="42" width="8" height="22" fill="var(--accent)" />
        </g>
        {unlocked && (
          <text
            x="50"
            y="92"
            textAnchor="middle"
            fill="var(--accent)"
            fontSize="10"
          >
            UNLOCKED
          </text>
        )}
      </svg>
    </div>
  );
}
