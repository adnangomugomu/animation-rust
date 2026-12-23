export function ReadySwitch({
  checked,
  disabled,
  label,
  ariaLabel = "Tandai siap dieksekusi",
  onClick,
}: {
  checked: boolean;
  disabled: boolean;
  label: string;
  ariaLabel?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center gap-2.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium transition-colors hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-70"
    >
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
          checked ? "bg-success" : "bg-danger"
        }`}
      >
        <span
          className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </span>
      <span>{label}</span>
    </button>
  );
}

export function DoneBadge() {
  return (
    <span className="inline-flex items-center gap-2 rounded-lg bg-success-soft px-3.5 py-2 text-sm font-medium text-success">
      <svg
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m5 12 4 4L19 6" />
      </svg>
      Selesai
    </span>
  );
}

export function CompletionIcon({ done }: { done: boolean }) {
  if (done) {
    return (
      <span
        aria-label="Selesai"
        title="Selesai"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success"
      >
        <svg
          viewBox="0 0 24 24"
          width="15"
          height="15"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m5 12 4 4L19 6" />
        </svg>
      </span>
    );
  }
  return (
    <span
      aria-label="Belum selesai"
      title="Belum selesai"
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-muted"
    >
      <svg
        viewBox="0 0 24 24"
        width="15"
        height="15"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="7" />
      </svg>
    </span>
  );
}

export function MoreDotsIcon({ label }: { label: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="currentColor"
      aria-label={label}
      role="img"
    >
      <circle cx="12" cy="5" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="12" cy="19" r="1.8" />
    </svg>
  );
}
