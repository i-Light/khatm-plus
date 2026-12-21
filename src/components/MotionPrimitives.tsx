import React, { useEffect, useRef, useState } from "react";
import { FONT_WEIGHT, MOTION, RADIUS } from "../styles/tokens";

export interface SegmentedOption<T extends string> {
  id: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  testId?: string;
}

/**
 * Hardware-accelerated sliding pill segmented control (RTL & LTR aware).
 * Uses `transform: translate3d(...)` on a single active thumb layer with `cubic-bezier(0.22, 1, 0.36, 1)`.
 */
export function SlidingSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  isRtl = true,
  height = 36,
  ariaLabel,
}: {
  options: readonly SegmentedOption<NoInfer<T>>[];
  value: T;
  onChange: (next: NoInfer<T>) => void;
  isRtl?: boolean;
  height?: number;
  ariaLabel?: string;
}): React.ReactElement {
  const count = Math.max(1, options.length);
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  );
  // In RTL flex-row, index 0 sits at the inline-start (right edge), so shifting toward index k moves negative X (-100% * k).
  const shiftPct = (isRtl ? -1 : 1) * activeIdx * 100;

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      dir={isRtl ? "rtl" : "ltr"}
      className="qt-segmented"
      style={{
        height,
        borderRadius: RADIUS.control,
      }}
    >
      <div
        aria-hidden="true"
        className="qt-segmented-thumb"
        style={{
          width: `calc((100% - 6px) / ${count})`,
          transform: `translate3d(${shiftPct}%, 0, 0)`,
        }}
      />
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={opt.testId}
            onClick={() => onChange(opt.id)}
            className={`qt-segmented-btn ${active ? "active" : ""}`}
            style={{
              fontWeight: active ? FONT_WEIGHT.semibold : FONT_WEIGHT.regular,
            }}
          >
            {opt.icon}
            <span className="qt-segmented-label">{opt.label}</span>
            {opt.badge}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Tactile tabular number readout that rolls vertically by 6px when its value changes.
 */
export const RollingNumber: React.FC<{
  value: number | string;
  className?: string;
  style?: React.CSSProperties;
}> = React.memo(({ value, className = "", style }) => {
  const text = String(value);
  const prevRef = useRef<string>(text);
  const [animKey, setAnimKey] = useState<number>(0);

  useEffect(() => {
    if (prevRef.current !== text) {
      prevRef.current = text;
      setAnimKey((k) => k + 1);
    }
  }, [text]);

  return (
    <span
      key={animKey}
      className={`tnum ${animKey > 0 ? "qt-digit-roll" : ""} ${className}`.trim()}
      style={{ display: "inline-block", ...style }}
    >
      {text}
    </span>
  );
});

/**
 * GPU-friendly accordion wrapper using CSS Grid `0fr -> 1fr` + inner opacity transition.
 */
export const AnimatedCollapse: React.FC<{
  open: boolean;
  children: React.ReactNode;
}> = ({ open, children }) => (
  <div
    className={`qt-collapse-grid ${open ? "open" : ""}`}
    aria-hidden={!open}
  >
    <div className="qt-collapse-inner">{children}</div>
  </div>
);

/**
 * Crisp animated checkmark stroke draw-in when completing a prayer Wird or task.
 */
export const AnimatedCheckmark: React.FC<{
  checked: boolean;
  size?: number;
}> = React.memo(({ checked, size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    style={{ flexShrink: 0 }}
  >
    <path
      d="M5 12.5L9.5 17L19 7.5"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{
        strokeDasharray: 22,
        strokeDashoffset: checked ? 0 : 22,
        transition: `stroke-dashoffset 210ms ${MOTION.easeOut}`,
      }}
    />
  </svg>
));
