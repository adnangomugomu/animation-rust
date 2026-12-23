"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationRow, ArtifactRow } from "@/lib/queries";
import {
  savePromptAction,
  setAnimationStateAction,
  setRenderPresetAction,
} from "@/lib/actions";
import { buildRenderOpencodePrompt, formatDuration } from "@/lib/opencode-prompts";
import { copyTextToClipboard } from "@/lib/clipboard";
import { isVideoArtifact } from "@/lib/artifacts";
import {
  ORIENTATION_LABEL,
  RENDER_GROUPS,
  RENDER_PRESETS,
  getRenderPresetForAnimation,
  type RenderPreset,
} from "@/lib/render-presets";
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

function PresetShape({ preset }: { preset: RenderPreset }) {
  const ratio = preset.width / preset.height;
  const width = ratio >= 1 ? 20 : Math.max(7, Math.round(20 * ratio));
  const height = ratio >= 1 ? Math.max(7, Math.round(20 / ratio)) : 20;
  return (
    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center">
      <span
        aria-hidden="true"
        className="block rounded-[3px] border-[1.5px] border-current"
        style={{ width, height }}
      />
    </span>
  );
}

function RenderSizeSelector({
  slug,
  animation,
}: {
  slug: string;
  animation: AnimationRow;
}) {
  const current = getRenderPresetForAnimation(animation);
  const running = animation.render_status === "running";
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choosePreset(preset: RenderPreset) {
    if (savingId || running || preset.id === current.id) return;
    setSavingId(preset.id);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("animation_id", String(animation.id));
      formData.set("preset", preset.id);
      const result = await setRenderPresetAction(formData);
      if (!result.ok) setError(result.error);
    } catch {
      setError("Gagal menyimpan ukuran video.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-line bg-elevated p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium">Ukuran video</p>
          <p className="text-xs text-muted">
            Pilih orientasi dan resolusi sesuai kemampuan PC. Preset ini
            dipakai oleh prompt OpenCode, render, dan encode.
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium tabular-nums">
            {ORIENTATION_LABEL[current.orientation]} · {current.width}×
            {current.height}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {current.tier} · {current.note}
          </p>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {RENDER_GROUPS.map((group) => (
          <div
            key={group.orientation}
            className="rounded-lg border border-line bg-surface p-2.5"
          >
            <p className="px-1 pb-1.5 text-xs font-medium">
              {group.title}{" "}
              <span className="font-normal text-muted">({group.ratio})</span>
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {RENDER_PRESETS.filter(
                (preset) => preset.orientation === group.orientation,
              ).map((preset) => {
                const selected = preset.id === current.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Pilih ukuran ${group.title} ${preset.label} ${preset.width} kali ${preset.height}`}
                    title={preset.note}
                    disabled={running || savingId !== null}
                    onClick={() => choosePreset(preset)}
                    className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected
                        ? "border-brand bg-brand-soft text-ink"
                        : "border-line bg-elevated text-ink hover:border-brand"
                    }`}
                  >
                    <PresetShape preset={preset} />
                    <span className="min-w-0">
                      <span className="block text-xs font-medium">
                        {preset.label}{" "}
                        <span className="font-normal text-muted">
                          {preset.tier}
                        </span>
                      </span>
                      <span className="block text-[11px] tabular-nums text-muted">
                        {preset.width}×{preset.height}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          Mengubah ukuran pada animasi yang sudah dirender menandai render
          perlu diulang.
        </span>
        {savingId ? <span>Menyimpan ukuran...</span> : null}
        {running ? <span>Render sedang berjalan; ukuran terkunci.</span> : null}
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

function RenderPromptBox({
  slug,
  idSuffix,
  initialPrompt,
  placeholder,
  onSaved,
}: {
  slug: string;
  idSuffix: string;
  initialPrompt: string;
  placeholder: string;
  onSaved: (prompt: string) => void;
}) {
  const [savedPrompt, setSavedPrompt] = useState(initialPrompt);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [editing, setEditing] = useState(!initialPrompt.trim());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSavedPrompt(initialPrompt);
    if (initialPrompt.trim()) setEditing(false);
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

  const hasSavedPrompt = savedPrompt.trim().length > 0;

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("stage", "render");
      formData.set("prompt", prompt);
      await savePromptAction(formData);
      const trimmed = prompt.trim();
      setSavedPrompt(trimmed);
      setPrompt(trimmed);
      setEditing(trimmed.length === 0);
      setMenuOpen(false);
      onSaved(trimmed);
    } catch {
      setError("Gagal menyimpan prompt render.");
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <form onSubmit={handleSave} className="space-y-3">
        <label
          htmlFor={`prompt-render-${slug}-${idSuffix}`}
          className="block text-sm font-medium"
        >
          Prompt tahap
        </label>
        <textarea
          id={`prompt-render-${slug}-${idSuffix}`}
          rows={4}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder={placeholder}
          className="w-full resize-y rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-brand"
        />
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
            className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-60"
          >
            {saving ? "Menyimpan..." : "Simpan prompt"}
          </button>
          {hasSavedPrompt ? (
            <button
              type="button"
              onClick={() => {
                setPrompt(savedPrompt);
                setEditing(false);
                setError(null);
              }}
              disabled={saving}
              className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-60"
            >
              Batal
            </button>
          ) : null}
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Prompt tahap</p>
      <div className="relative rounded-xl border border-line bg-elevated p-4 pr-12">
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
          {savedPrompt}
        </p>
        <div ref={menuRef} className="absolute right-3 top-3">
          <button
            type="button"
            aria-label={`Opsi prompt render ${idSuffix}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-muted shadow-sm transition-colors hover:text-ink"
          >
            <MoreDotsIcon label={`Opsi prompt render ${idSuffix}`} />
          </button>
          {menuOpen ? (
            <div
              role="menu"
              aria-label={`Opsi prompt render ${idSuffix}`}
              className="absolute right-0 top-11 z-10 w-max min-w-48 rounded-xl border border-line bg-surface p-1.5 shadow-lg"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setPrompt(savedPrompt);
                  setEditing(true);
                  setMenuOpen(false);
                  setError(null);
                }}
                className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-elevated"
              >
                Edit prompt
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function RenderJobCard({
  slug,
  animation,
  renderPrompt,
  placeholder,
  onRenderPromptSaved,
  artifacts,
}: {
  slug: string;
  animation: AnimationRow;
  renderPrompt: string;
  placeholder: string;
  onRenderPromptSaved: (prompt: string) => void;
  artifacts: ArtifactRow[];
}) {
  const [toggling, setToggling] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalPrompt, setModalPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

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

  const status = animation.render_status;
  const isDone = status === "done";
  const isRunning = status === "running";
  const isOn = status === "queued" || status === "stale" || status === "running";
  const lockedByAnimation = animation.status !== "done";
  const switchLabel = isRunning
    ? "Sedang dikerjakan"
    : status === "stale"
      ? "Perlu diulang"
      : isOn
        ? "Siap dirender"
        : lockedByAnimation
          ? "Menunggu animasi"
          : "Belum siap";

  function buildPrompt() {
    return buildRenderOpencodePrompt({
      slug,
      animationId: animation.id,
      title: animation.title,
      duration: Number(animation.duration_seconds),
      renderPrompt,
      renderPreset: getRenderPresetForAnimation(animation),
    });
  }

  async function handleToggle() {
    if (toggling || isRunning || isDone || lockedByAnimation) return;
    setToggling(true);
    setActionError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("animation_id", String(animation.id));
      formData.set("job", "render");
      formData.set("action", isOn ? "unqueue" : "queue");
      const result = await setAnimationStateAction(formData);
      if (!result.ok) {
        setActionError(result.error);
        return;
      }
      if (!isOn) setModalPrompt(buildPrompt());
    } catch {
      setActionError("Gagal mengubah status render.");
    } finally {
      setToggling(false);
    }
  }

  async function handleRedo() {
    if (toggling) return;
    setToggling(true);
    setActionError(null);
    setMenuOpen(false);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("animation_id", String(animation.id));
      formData.set("job", "render");
      formData.set("action", "redo");
      const result = await setAnimationStateAction(formData);
      if (!result.ok) setActionError(result.error);
    } catch {
      setActionError("Gagal menandai render perlu dikerjakan ulang.");
    } finally {
      setToggling(false);
    }
  }

  async function handleCopy() {
    const ok = await copyTextToClipboard(buildPrompt());
    if (ok) setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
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
          <StageStatusBadge status={status} />
          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-label={`Opsi render animasi ${animation.id}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-muted transition-colors hover:bg-elevated hover:text-ink"
            >
              <MoreDotsIcon label={`Opsi render animasi ${animation.id}`} />
            </button>
            {menuOpen ? (
              <div
                role="menu"
                aria-label={`Opsi render animasi ${animation.id}`}
                className="absolute right-0 top-11 z-10 w-max min-w-48 rounded-xl border border-line bg-surface p-1.5 shadow-lg"
              >
                {isDone ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleRedo}
                    className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-elevated"
                  >
                    Kerjakan ulang
                  </button>
                ) : (
                  <p className="px-3 py-2 text-xs text-muted">
                    Render belum selesai.
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <RenderSizeSelector slug={slug} animation={animation} />

      <RenderPromptBox
        slug={slug}
        idSuffix={String(animation.id)}
        initialPrompt={renderPrompt}
        placeholder={placeholder}
        onSaved={onRenderPromptSaved}
      />

      {lockedByAnimation && !isDone ? (
        <p className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          Render bisa dijalankan setelah animasi #{animation.id} selesai
          dikerjakan.
        </p>
      ) : null}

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
            disabled={toggling || isRunning || lockedByAnimation}
            label={switchLabel}
            ariaLabel={`Siap dirender animasi ${animation.id}`}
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
          hasVideo={artifacts.some(isVideoArtifact)}
        />
        {toggling ? (
          <span className="text-xs text-muted">Menyimpan...</span>
        ) : null}
      </div>

      {animation.render_notes ? (
        <div className="rounded-lg border border-line bg-elevated px-4 py-3 text-sm">
          <p className="font-medium">Catatan render</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-muted">
            {animation.render_notes}
          </p>
        </div>
      ) : null}

      <div className="border-t border-line pt-4">
        {artifacts.length > 0 ? (
          <ArtifactGallery artifacts={artifacts} />
        ) : (
          <p className="rounded-lg border border-dashed border-line bg-elevated px-4 py-4 text-sm text-muted">
            Belum ada video atau preview untuk animasi ini.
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

export default function RenderPanel({
  slug,
  stagePrompt,
  placeholder,
  animations,
  artifacts,
}: {
  slug: string;
  stagePrompt: string;
  placeholder: string;
  animations: AnimationRow[];
  artifacts: ArtifactRow[];
}) {
  const [renderPrompt, setRenderPrompt] = useState(stagePrompt);
  useEffect(() => {
    setRenderPrompt(stagePrompt);
  }, [stagePrompt]);

  const legacyArtifacts = artifacts.filter(
    (artifact) => artifact.animation_id == null,
  );

  return (
    <div className="space-y-4">
      {animations.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <RenderPromptBox
            slug={slug}
            idSuffix="umum"
            initialPrompt={renderPrompt}
            placeholder={placeholder}
            onSaved={(value) => setRenderPrompt(value)}
          />
        </div>
      ) : null}

      <div
        className={`space-y-3 ${
          animations.length === 0 ? "border-t border-line pt-5" : ""
        }`}
      >
        <div>
          <p className="text-sm font-medium">Render per animasi</p>
          <p className="text-xs text-muted">
            Setiap animasi dirender sesuai judul, prompt, durasi, dan ukuran
            video masing-masing.
          </p>
        </div>

        {animations.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line bg-elevated px-4 py-5 text-sm text-muted">
            Belum ada animasi. Tambahkan skenario animasi di tahap Animasi
            terlebih dahulu.
          </p>
        ) : null}

        {animations.map((animation) => (
          <RenderJobCard
            key={animation.id}
            slug={slug}
            animation={animation}
            renderPrompt={renderPrompt}
            placeholder={placeholder}
            onRenderPromptSaved={(value) => setRenderPrompt(value)}
            artifacts={artifacts.filter(
              (artifact) =>
                artifact.stage === "render" &&
                artifact.animation_id === animation.id,
            )}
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
