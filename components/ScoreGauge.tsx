"use client";

import { useEffect, useRef, useState } from "react";
import { getScoreBand } from "@/lib/scoring/constants";

interface ScoreGaugeProps {
  score: number;
  projectedScore?: number;
  targetScore?: number;
  confidenceRange?: [number, number];
  isThinFile?: boolean;
  size?: "md" | "lg";
  subtitle?: string;
}

function scoreToAngleDeg(score: number): number {
  const clamped = Math.max(300, Math.min(900, score));
  const t = (clamped - 300) / 600;
  return 180 - t * 180;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startScore: number,
  endScore: number,
): string {
  const start = polarToCartesian(cx, cy, r, scoreToAngleDeg(startScore));
  const end = polarToCartesian(cx, cy, r, scoreToAngleDeg(endScore));
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

/**
 * Smoothly interpolates displayed gauge score using requestAnimationFrame
 * with an ease-out-expo curve for crisp 60fps sweeps.
 */
function useAnimatedNumber(target: number, durationMs = 680): number {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === target) return;

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const next = startVal + (target - startVal) * eased;
      setValue(next);
      fromRef.current = next;
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return value;
}

export function ScoreGauge({
  score,
  projectedScore,
  targetScore,
  confidenceRange,
  isThinFile,
  size = "lg",
  subtitle,
}: ScoreGaugeProps) {
  const targetDisplay = projectedScore !== undefined ? projectedScore : score;
  const animatedValue = useAnimatedNumber(targetDisplay, 640);
  const roundedDisplay = Math.round(animatedValue);
  const band = getScoreBand(targetDisplay);
  const delta = projectedScore !== undefined ? projectedScore - score : 0;

  const width = size === "lg" ? 310 : 250;
  const height = size === "lg" ? 190 : 158;
  const cx = width / 2;
  const cy = size === "lg" ? 156 : 130;
  const r = size === "lg" ? 116 : 92;
  const strokeWidth = size === "lg" ? 16 : 13;

  const markerPoint = polarToCartesian(cx, cy, r, scoreToAngleDeg(animatedValue));
  const basePoint =
    projectedScore !== undefined
      ? polarToCartesian(cx, cy, r, scoreToAngleDeg(score))
      : null;
  const targetPoint =
    targetScore !== undefined
      ? polarToCartesian(cx, cy, r + strokeWidth / 2 + 6, scoreToAngleDeg(targetScore))
      : null;

  const segments = [
    { from: 300, to: 646, color: "#FCA5A5" },
    { from: 652, to: 696, color: "#FCD34D" },
    { from: 702, to: 746, color: "#93C5FD" },
    { from: 752, to: 796, color: "#6EE7B7" },
    { from: 802, to: 900, color: "#10B981" },
  ];

  return (
    <div className="flex flex-col items-center">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="overflow-visible"
        role="img"
        aria-label={`Credit score ${targetDisplay} out of 900 (${band.label})`}
      >
        {/* Subtle band backdrop track */}
        {segments.map((seg) => (
          <path
            key={seg.from}
            d={describeArc(cx, cy, r, seg.from, seg.to)}
            fill="none"
            stroke={seg.color}
            strokeOpacity={0.35}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        ))}

        {/* Active filled progress arc */}
        <path
          d={describeArc(cx, cy, r, 300, Math.max(305, Math.min(900, animatedValue)))}
          fill="none"
          stroke={band.color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          style={{ transition: "stroke 320ms ease" }}
        />

        {/* Soft glow halo around active marker */}
        <circle
          cx={markerPoint.x}
          cy={markerPoint.y}
          r={size === "lg" ? 15 : 13}
          fill={band.color}
          fillOpacity={0.14}
          style={{ transition: "fill 320ms ease" }}
        />

        {/* Previous score anchor marker when simulating */}
        {basePoint && projectedScore !== score && (
          <circle
            cx={basePoint.x}
            cy={basePoint.y}
            r={5}
            fill="#64748B"
            stroke="#FFFFFF"
            strokeWidth={2}
          />
        )}

        {/* Current / Projected thumb marker */}
        <circle
          cx={markerPoint.x}
          cy={markerPoint.y}
          r={size === "lg" ? 9 : 7.5}
          fill="#FFFFFF"
          stroke={band.color}
          strokeWidth={4}
          style={{
            filter: "drop-shadow(0 2px 4px rgba(15,27,45,0.22))",
            transition: "stroke 320ms ease",
          }}
        />

        {/* Target score notch */}
        {targetPoint && (
          <circle cx={targetPoint.x} cy={targetPoint.y} r={4} fill="#0F1B2D" />
        )}

        {/* Scale labels */}
        <text
          x={cx - r - 2}
          y={cy + 20}
          textAnchor="middle"
          className="fill-[#64748B] text-[11px] font-medium tabular-nums"
        >
          300
        </text>
        <text
          x={cx + r + 2}
          y={cy + 20}
          textAnchor="middle"
          className="fill-[#64748B] text-[11px] font-medium tabular-nums"
        >
          900
        </text>

        {/* Center animated score value */}
        <text
          x={cx}
          y={cy - (size === "lg" ? 28 : 22)}
          textAnchor="middle"
          className={`fill-[#0F1B2D] font-extrabold tracking-tight tabular-nums ${
            size === "lg" ? "text-[54px]" : "text-[44px]"
          }`}
        >
          {roundedDisplay}
        </text>

        {/* Delta badge when simulating or subtitle */}
        {projectedScore !== undefined && delta !== 0 ? (
          <text
            x={cx}
            y={cy - (size === "lg" ? 2 : 0)}
            textAnchor="middle"
            className={`text-[13px] font-bold tabular-nums transition-colors duration-300 ${
              delta > 0 ? "fill-[#0F9D7A]" : "fill-[#DC2626]"
            }`}
          >
            {delta > 0 ? `+${delta}` : delta} pts from {score}
          </text>
        ) : (
          <text
            x={cx}
            y={cy - (size === "lg" ? 2 : 0)}
            textAnchor="middle"
            className="fill-[#5A6B82] text-[12px] font-medium"
          >
            {subtitle ?? (isThinFile ? "NTC Estimated Range" : "Out of 900 (Simulated)")}
          </text>
        )}
      </svg>

      <div className="-mt-1 flex flex-wrap items-center justify-center gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-300"
          style={{ backgroundColor: band.bgTint, color: band.color }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: band.color }}
          />
          {band.label}
        </span>
        {confidenceRange && (
          <span className="rounded-full border border-[#E4E9F2] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#5A6B82] tabular-nums">
            Est. {confidenceRange[0]}–{confidenceRange[1]}
          </span>
        )}
        {targetScore !== undefined && (
          <span className="rounded-full border border-[#E4E9F2] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F1B2D] tabular-nums">
            Target {targetScore}
          </span>
        )}
      </div>
    </div>
  );
}
