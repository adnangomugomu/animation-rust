"use client";

import { useEffect, useRef, useState } from "react";
import {
  queueStageAction,
  redoStageAction,
  savePromptAction,
  unqueueStageAction,
} from "@/lib/actions";
import type { StageStatus } from "@/lib/stages";
import OpencodePromptModal from "./OpencodePromptModal";
import { CheckIcon, CopyIcon } from "./CopyIcons";

type PromptFormProps = {
  slug: string;
  stage: string;
  stageTitle: string;
  engine: string;
  status: StageStatus;
  initialPrompt: string;
  placeholder: string;
};

function ReadySwitch({
  checked,
  disabled,
  label,
  onClick,
}: {
  checked: boolean;
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label="Tandai siap dieksekusi"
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

export default function PromptForm({
  slug,
  stage,
  stageTitle,
  engine,
  status,
  initialPrompt,
  placeholder,
}: PromptFormProps) {
  const [savedPrompt, setSavedPrompt] = useState(initialPrompt);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [editing, setEditing] = useState(!initialPrompt.trim());
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalPrompt, setModalPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSavedPrompt(initialPrompt);
  }, [initialPrompt]);

  useEffect(() => {
    if (!menuOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (
        menuRef.current &&
        event.target instanceof Node &&
        !menuRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const busy = saving || toggling;
  const hasSavedPrompt = savedPrompt.trim().length > 0;
  const isDone = status === "done";
  const isRunning = status === "running";
  const isOn = status === "queued" || status === "stale" || status === "running";
  const switchLabel = isRunning
    ? "Sedang dikerjakan"
    : status === "stale"
      ? "Perlu diulang"
      : isOn
        ? "Siap dieksekusi"
        : "Belum siap";

  function buildOpencodePrompt(promptText: string) {
    return [
      `Kerjakan projek "${slug}" tahap ${stage} (${stageTitle}) sekarang.`,
      "",
      "Langkah:",
      `1. Baca data projek: npm run pipeline -- project ${slug}`,
      `2. Lihat tahap siap dieksekusi: npm run pipeline -- next ${slug}`,
      `3. Klaim tahap: npm run pipeline -- claim ${slug} ${stage}`,
      `4. Eksekusi memakai MCP ${engine} sesuai prompt tahap di database.`,
      `5. Simpan hasil ke public/projects/${slug}/..., catat artefak, lalu:`,
      `   npm run pipeline -- complete ${slug} ${stage} --notes "<ringkasan>"`,
      "6. Setelah complete, status tahap di website menjadi Selesai.",
      "",
      "Prompt tahap:",
      promptText,
    ].join("\n");
  }

  async function handleSave() {
    if (busy) return;
    setSaving(true);
    setActionError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("stage", stage);
      formData.set("prompt", prompt);
      await savePromptAction(formData);
      const trimmed = prompt.trim();
      setSavedPrompt(trimmed);
      setPrompt(trimmed);
      setEditing(trimmed.length === 0);
      setMenuOpen(false);
    } catch {
      setActionError("Gagal menyimpan prompt.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyPrompt() {
    const activePrompt = editing ? prompt : savedPrompt;
    const trimmed = activePrompt.trim();
    if (!trimmed) return;
    const text = buildOpencodePrompt(trimmed);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand("copy");
        setCopied(true);
      } catch {
        // biarkan pengguna menyalin manual lewat modal
      }
      textarea.remove();
    }
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function handleQueue() {
    const activePrompt = editing ? prompt : savedPrompt;
    const trimmed = activePrompt.trim();
    if (!trimmed || busy) return;
    setToggling(true);
    setActionError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("stage", stage);
      formData.set("prompt", trimmed);
      const result = await queueStageAction(formData);
      if (!result.ok) {
        setActionError(result.error);
        return;
      }
      setModalPrompt(buildOpencodePrompt(result.prompt));
    } catch {
      setActionError("Gagal menandai tahap siap dieksekusi.");
    } finally {
      setToggling(false);
    }
  }

  async function handleUnqueue() {
    if (busy) return;
    setToggling(true);
    setActionError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("stage", stage);
      const result = await unqueueStageAction(formData);
      if (!result.ok) {
        setActionError(result.error ?? "Gagal membatalkan antrean.");
      }
    } catch {
      setActionError("Gagal membatalkan antrean.");
    } finally {
      setToggling(false);
    }
  }

  async function handleRedo() {
    if (busy) return;
    setToggling(true);
    setActionError(null);
    setMenuOpen(false);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("stage", stage);
      const result = await redoStageAction(formData);
      if (!result.ok) {
        setActionError(result.error ?? "Gagal menandai tahap perlu dikerjakan ulang.");
      }
    } catch {
      setActionError("Gagal menandai tahap perlu dikerjakan ulang.");
    } finally {
      setToggling(false);
    }
  }

  function handleToggle() {
    if (busy || isRunning || isDone) return;
    if (isOn) {
      handleUnqueue();
    } else {
      handleQueue();
    }
  }

  function startEditing() {
    setPrompt(savedPrompt);
    setEditing(true);
    setMenuOpen(false);
    setActionError(null);
  }

  function cancelEditing() {
    setPrompt(savedPrompt);
    setEditing(!hasSavedPrompt);
    setActionError(null);
  }

  function renderSwitch() {
    return (
      <ReadySwitch
        checked={isOn}
        disabled={busy || isRunning}
        label={switchLabel}
        onClick={handleToggle}
      />
    );
  }

  function renderDoneBadge() {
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

  return (
    <>
      {editing ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            handleSave();
          }}
        >
          <label
            htmlFor={`prompt-${stage}`}
            className="block text-sm font-medium"
          >
            Prompt tahap
          </label>
          <textarea
            id={`prompt-${stage}`}
            name="prompt"
            rows={4}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder={placeholder}
            className="w-full resize-y rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-brand"
          />
          {actionError ? (
            <p
              role="alert"
              className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              {actionError}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : "Simpan prompt"}
            </button>
            {isDone ? null : renderSwitch()}
            <button
              type="button"
              onClick={handleCopyPrompt}
              disabled={!prompt.trim()}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-50"
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? "Tersalin" : "Salin prompt OpenCode"}
            </button>
            {hasSavedPrompt ? (
              <button
                type="button"
                onClick={cancelEditing}
                disabled={busy}
                className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-60"
              >
                Batal
              </button>
            ) : null}
            {toggling ? (
              <span className="text-xs text-muted">Menyimpan...</span>
            ) : null}
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-sm font-medium">Prompt tahap</p>
          <div className="relative rounded-xl border border-line bg-elevated p-4 pr-12">
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
              {savedPrompt}
            </p>
            <div ref={menuRef} className="absolute right-3 top-3">
              <button
                type="button"
                aria-label="Opsi prompt"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-muted shadow-sm transition-colors hover:bg-surface hover:text-ink"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="5" r="1.8" />
                  <circle cx="12" cy="12" r="1.8" />
                  <circle cx="12" cy="19" r="1.8" />
                </svg>
              </button>
              {menuOpen ? (
                <div
                  role="menu"
                  aria-label="Opsi prompt"
                  className="absolute right-0 top-11 z-10 w-max min-w-48 rounded-xl border border-line bg-surface p-1.5 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={startEditing}
                    className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-elevated"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                    </svg>
                    Edit prompt
                  </button>
                  {isDone ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleRedo}
                      className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-elevated"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 12a9 9 0 1 0 3-6.7" />
                        <path d="M3 4v5h5" />
                      </svg>
                      Kerjakan ulang
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
          {actionError ? (
            <p
              role="alert"
              className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              {actionError}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            {isDone ? renderDoneBadge() : renderSwitch()}
            <button
              type="button"
              onClick={handleCopyPrompt}
              disabled={!savedPrompt.trim()}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-50"
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? "Tersalin" : "Salin prompt OpenCode"}
            </button>
            {toggling ? (
              <span className="text-xs text-muted">Menyimpan...</span>
            ) : null}
          </div>
        </div>
      )}
      <OpencodePromptModal
        open={modalPrompt !== null}
        prompt={modalPrompt ?? ""}
        onClose={() => setModalPrompt(null)}
      />
    </>
  );
}
