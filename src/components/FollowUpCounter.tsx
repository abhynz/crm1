import { useState, type MouseEvent } from "react";

interface Props {
  count: number;
  disabled?: boolean;
  compact?: boolean;
  onAdjust: (delta: 1 | -1) => Promise<void>;
}

export function FollowUpCounter({
  count,
  disabled,
  compact,
  onAdjust,
}: Props) {
  const [busy, setBusy] = useState(false);

  async function click(e: MouseEvent, delta: 1 | -1) {
    e.stopPropagation();
    if (disabled || busy) return;
    if (delta < 0 && count <= 0) return;
    setBusy(true);
    try {
      await onAdjust(delta);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`followup-stepper${compact ? " followup-stepper-compact" : ""}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="followup-step-btn"
        title="Decrease follow-up count"
        aria-label="Decrease follow-up count"
        disabled={disabled || busy || count <= 0}
        onClick={(e) => void click(e, -1)}
      >
        −
      </button>
      <span className="followup-count" aria-live="polite">
        {count}
      </span>
      <button
        type="button"
        className="followup-step-btn"
        title="Increase follow-up count"
        aria-label="Increase follow-up count"
        disabled={disabled || busy}
        onClick={(e) => void click(e, 1)}
      >
        +
      </button>
    </div>
  );
}