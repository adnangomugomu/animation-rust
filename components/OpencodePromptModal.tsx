"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon, CopyIcon } from "./CopyIcons";

export default function OpencodePromptModal({
  open,
  prompt,
  onClose,
}: {
  open: boolean;
  prompt: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const textRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      const textarea = textRef.current;
      if (textarea) {
        textarea.focus();
        textarea.select();
        try {
          document.execCommand("copy");
          setCopied(true);
        } catch {
          // biarkan pengguna menyalin manual dari kotak teks
        }
      }
    }
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="opencode-modal-title"
        className="w-full max-w-2xl rounded-2xl border border-line bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="opencode-modal-title" className="text-lg font-semibold">
              Prompt untuk OpenCode
            </h2>
            <p className="mt-1 text-sm text-muted">
              Salin prompt ini lalu tempel di OpenCode untuk mengeksekusi tahap
              yang sudah ditandai siap.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted transition-colors hover:bg-elevated hover:text-ink"
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <textarea
          ref={textRef}
          readOnly
          value={prompt}
          rows={12}
          aria-label="Prompt untuk OpenCode"
          className="mt-4 w-full resize-none rounded-xl border border-line bg-elevated p-4 text-sm leading-relaxed text-ink outline-none focus:border-brand"
        />

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium transition-colors hover:bg-elevated"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={copyPrompt}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90 ${
              copied
                ? "bg-success text-white"
                : "bg-brand text-brand-ink"
            }`}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? "Tersalin" : "Salin prompt"}
          </button>
        </div>
      </div>
    </div>
  );
}
