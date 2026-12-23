"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationRow, ArtifactRow } from "@/lib/queries";
import {
  addAnimationAction,
  setAnimationStateAction,
  updateAnimationAction,
} from "@/lib/actions";
import {
  buildAnimationOpencodePrompt,
  formatDuration,
} from "@/lib/opencode-prompts";
import { copyTextToClipboard } from "@/lib/clipboard";
import { isVideoArtifact } from "@/lib/artifacts";
import ArtifactGallery from "./ArtifactGallery";
import ExportVideoButton from "./ExportVideoButton";
import OpencodePromptModal from "./OpencodePromptModal";
import { StageStatusBadge } from "./StatusBadge";
import {
  CompletionIcon,
  DoneBadge,
  MoreDotsIcon,
  ReadySwitch,
} from "./StageSwitch";
import { CheckIcon, CopyIcon } from "./CopyIcons";

function AddAnimationForm({
  slug,
  canCancel,
  onDone,
  onCancel,
}: {
  slug: string;
  canCancel: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("3");
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("title", title);
      formData.set("duration", duration);
      formData.set("prompt", prompt);
      const result = await addAnimationAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setTitle("");
      setDuration("3");
      setPrompt("");
      onDone();
    } catch {
      setError("Gagal menambah animasi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-xl border border-dashed border-line bg-elevated p-4"
    >
      <p className="text-sm font-medium">Tambah animasi</p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
        <div className="space-y-1">
          <label
            htmlFor={`animation-title-${slug}`}
            className="block text-xs font-medium text-muted"
          >
            Judul animasi
          </label>
          <input
            id={`animation-title-${slug}`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            placeholder="Contoh: Anak Melompat"
            className="w-full rounded-lg border border-line bg-surface px-3.5 py-2 text-sm outline-none focus:border-brand"
          />
        </div>
        <div className="space-y-1">
          <label
            htmlFor={`animation-duration-${slug}`}
            className="block text-xs font-medium text-muted"
          >
            Durasi (detik)
          </label>
          <input
            id={`animation-duration-${slug}`}
            type="number"
            min="0.1"
            max="120"
            step="0.1"
            value={duration}
            onChange={(event) => setDuration(event.target.value)}
            required
            className="w-full rounded-lg border border-line bg-surface px-3.5 py-2 text-sm outline-none focus:border-brand"
          />
        </div>
      </div>
      <div className="space-y-1">
        <label
          htmlFor={`animation-prompt-${slug}`}
          className="block text-xs font-medium text-muted"
        >
          Prompt gerakan
        </label>
        <textarea
          id={`animation-prompt-${slug}`}
          rows={4}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          required
          placeholder="Contoh: anak melompat gembira selama 4 detik, 24 fps, kembali berdiri di akhir."
          className="w-full resize-y rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-brand"
        />
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-brand-ink transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Menyimpan..." : "Simpan animasi"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving || !canCancel}
          className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-50"
        >
          Batal
        </button>
      </div>
    </form>
  );
}

function AnimationCard({
  slug,
  animation,
  artifacts,
  renderArtifacts,
}: {
  slug: string;
  animation: AnimationRow;
  artifacts: ArtifactRow[];
  renderArtifacts: ArtifactRow[];
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(animation.title);
  const [duration, setDuration] = useState(String(animation.duration_seconds));
  const [prompt, setPrompt] = useState(animation.prompt);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalPrompt, setModalPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (editing) return;
    setTitle(animation.title);
    setDuration(String(animation.duration_seconds));
    setPrompt(animation.prompt);
  }, [animation, editing]);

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
  const isDone = animation.status === "done";
  const isRunning = animation.status === "running";
  const isOn =
    animation.status === "queued" ||
    animation.status === "stale" ||
    animation.status === "running";
  const switchLabel = isRunning
    ? "Sedang dikerjakan"
    : animation.status === "stale"
      ? "Perlu diulang"
      : isOn
        ? "Siap dieksekusi"
        : "Belum siap";

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setSaving(true);
    setActionError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("animation_id", String(animation.id));
      formData.set("title", title);
      formData.set("duration", duration);
      formData.set("prompt", prompt);
      const result = await updateAnimationAction(formData);
      if (!result.ok) {
        setActionError(result.error);
        return;
      }
      setEditing(false);
      setMenuOpen(false);
    } catch {
      setActionError("Gagal menyimpan animasi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle() {
    if (busy || isRunning || isDone) return;
    setToggling(true);
    setActionError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("animation_id", String(animation.id));
      formData.set("job", "animation");
      formData.set("action", isOn ? "unqueue" : "queue");
      const result = await setAnimationStateAction(formData);
      if (!result.ok) {
        setActionError(result.error);
        return;
      }
      if (!isOn) {
        setModalPrompt(
          buildAnimationOpencodePrompt({
            slug,
            animationId: animation.id,
            title: animation.title,
            duration: Number(animation.duration_seconds),
            prompt: animation.prompt,
          }),
        );
      }
    } catch {
      setActionError("Gagal mengubah status animasi.");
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
      formData.set("animation_id", String(animation.id));
      formData.set("job", "animation");
      formData.set("action", "redo");
      const result = await setAnimationStateAction(formData);
      if (!result.ok) setActionError(result.error);
    } catch {
      setActionError("Gagal menandai animasi perlu dikerjakan ulang.");
    } finally {
      setToggling(false);
    }
  }

  async function handleCopy() {
    const text = buildAnimationOpencodePrompt({
      slug,
      animationId: animation.id,
      title: animation.title,
      duration: Number(animation.duration_seconds),
      prompt: animation.prompt,
    });
    const ok = await copyTextToClipboard(text);
    if (ok) setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  function startEditing() {
    setTitle(animation.title);
    setDuration(String(animation.duration_seconds));
    setPrompt(animation.prompt);
    setEditing(true);
    setMenuOpen(false);
    setActionError(null);
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <CompletionIcon done={isDone} />
          <h3 className="truncate text-sm font-semibold">
            {animation.title}
          </h3>
          <span className="rounded-full bg-elevated px-2.5 py-1 text-xs font-medium text-muted">
            {formatDuration(Number(animation.duration_seconds))}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <StageStatusBadge status={animation.status} />
          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-label={`Opsi animasi ${animation.id}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-muted transition-colors hover:bg-elevated hover:text-ink"
            >
              <MoreDotsIcon label={`Opsi animasi ${animation.id}`} />
            </button>
            {menuOpen ? (
              <div
                role="menu"
                aria-label={`Opsi animasi ${animation.id}`}
                className="absolute right-0 top-11 z-10 w-max min-w-48 rounded-xl border border-line bg-surface p-1.5 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={startEditing}
                  className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-elevated"
                >
                  Edit animasi
                </button>
                {isDone ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleRedo}
                    className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-elevated"
                  >
                    Kerjakan ulang
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
            <div className="space-y-1">
              <label
                htmlFor={`animation-edit-title-${animation.id}`}
                className="block text-xs font-medium text-muted"
              >
                Judul animasi
              </label>
              <input
                id={`animation-edit-title-${animation.id}`}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                className="w-full rounded-lg border border-line bg-surface px-3.5 py-2 text-sm outline-none focus:border-brand"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor={`animation-edit-duration-${animation.id}`}
                className="block text-xs font-medium text-muted"
              >
                Durasi (detik)
              </label>
              <input
                id={`animation-edit-duration-${animation.id}`}
                type="number"
                min="0.1"
                max="120"
                step="0.1"
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                required
                className="w-full rounded-lg border border-line bg-surface px-3.5 py-2 text-sm outline-none focus:border-brand"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label
              htmlFor={`animation-edit-prompt-${animation.id}`}
              className="block text-xs font-medium text-muted"
            >
              Prompt gerakan
            </label>
            <textarea
              id={`animation-edit-prompt-${animation.id}`}
              rows={4}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              required
              className="w-full resize-y rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-brand"
            />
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
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : "Simpan animasi"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setActionError(null);
              }}
              disabled={busy}
              className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-60"
            >
              Batal
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="rounded-xl border border-line bg-elevated p-4">
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
              {animation.prompt}
            </p>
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
            {isDone ? (
              <DoneBadge />
            ) : (
              <ReadySwitch
                checked={isOn}
                disabled={busy || isRunning}
                label={switchLabel}
                ariaLabel={`Siap dieksekusi animasi ${animation.id}`}
                onClick={handleToggle}
              />
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated"
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? "Tersalin" : "Salin prompt OpenCode"}
            </button>
            <ExportVideoButton
              slug={slug}
              animationId={animation.id}
              hasVideo={renderArtifacts.some(
                (artifact) =>
                  artifact.animation_id === animation.id &&
                  isVideoArtifact(artifact),
              )}
            />
            {toggling ? (
              <span className="text-xs text-muted">Menyimpan...</span>
            ) : null}
          </div>
        </>
      )}

      {animation.notes ? (
        <div className="rounded-lg border border-line bg-elevated px-4 py-3 text-sm">
          <p className="font-medium">Catatan eksekusi</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-muted">
            {animation.notes}
          </p>
        </div>
      ) : null}

      <div className="border-t border-line pt-4">
        {artifacts.length > 0 ? (
          <ArtifactGallery artifacts={artifacts} />
        ) : (
          <p className="rounded-lg border border-dashed border-line bg-elevated px-4 py-4 text-sm text-muted">
            Belum ada hasil untuk animasi ini.
          </p>
        )}
      </div>

      <OpencodePromptModal
        open={modalPrompt !== null}
        prompt={modalPrompt ?? ""}
        onClose={() => setModalPrompt(null)}
      />
    </div>
  );
}

export default function AnimationsPanel({
  slug,
  animations,
  artifacts,
  renderArtifacts,
}: {
  slug: string;
  animations: AnimationRow[];
  artifacts: ArtifactRow[];
  renderArtifacts: ArtifactRow[];
}) {
  const [showAdd, setShowAdd] = useState(animations.length === 0);

  useEffect(() => {
    if (animations.length === 0) setShowAdd(true);
  }, [animations.length]);

  const legacyArtifacts = artifacts.filter(
    (artifact) => artifact.animation_id == null,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Skenario animasi</p>
          <p className="text-xs text-muted">
            Tambahkan beberapa animasi dengan durasi masing-masing. Setiap
            animasi dieksekusi dan dirender terpisah.
          </p>
        </div>
        {!showAdd ? (
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-brand-ink transition-opacity hover:opacity-90"
          >
            Tambah animasi
          </button>
        ) : null}
      </div>

      {showAdd ? (
        <AddAnimationForm
          slug={slug}
          canCancel={animations.length > 0}
          onDone={() => setShowAdd(false)}
          onCancel={() => setShowAdd(false)}
        />
      ) : null}

      {animations.length === 0 && !showAdd ? (
        <p className="rounded-lg border border-dashed border-line bg-elevated px-4 py-5 text-sm text-muted">
          Belum ada animasi. Klik Tambah animasi untuk membuat skenario.
        </p>
      ) : null}

      <div className="space-y-3">
        {animations.map((animation) => (
          <AnimationCard
            key={animation.id}
            slug={slug}
            animation={animation}
            artifacts={artifacts.filter(
              (artifact) => artifact.animation_id === animation.id,
            )}
            renderArtifacts={renderArtifacts}
          />
        ))}
      </div>

      {legacyArtifacts.length > 0 ? (
        <div className="border-t border-line pt-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Hasil tahap</h3>
            <span className="text-xs text-muted">
              {legacyArtifacts.length} artefak
            </span>
          </div>
          <ArtifactGallery artifacts={legacyArtifacts} />
        </div>
      ) : null}
    </div>
  );
}
