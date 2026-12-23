"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  uploadReferenceAction,
  type UploadReferenceState,
} from "@/lib/actions";

function SubmitButton({
  label,
  pendingLabel,
}: {
  label: string;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-brand-ink transition-opacity hover:opacity-90 disabled:opacity-50"
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

export default function ReferenceUploader({
  slug,
  currentPath,
}: {
  slug: string;
  currentPath: string | null;
}) {
  const [state, formAction] = useActionState(uploadReferenceAction, {});
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [hasFile, setHasFile] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  useEffect(() => {
    if (state.success) {
      setPreview(null);
      setFileName(null);
      setHasFile(false);
      setClientError(null);
      setMenuOpen(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }, [state]);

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

  function acceptFile(file: File | null | undefined) {
    if (!file) return;
    const allowedType = [
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
    ].includes(file.type);
    const allowedExt = /\.(png|jpe?g|webp|gif)$/i.test(file.name);
    if (!allowedType && !allowedExt) {
      setClientError("Format gambar harus PNG, JPG, WebP, atau GIF.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setClientError("Ukuran gambar maksimal 10 MB.");
      return;
    }
    setClientError(null);
    if (preview) URL.revokeObjectURL(preview);
    setHasFile(true);
    setFileName(file.name);
    setPreview(URL.createObjectURL(file));
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    acceptFile(file);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      if (inputRef.current) inputRef.current.files = transfer.files;
    } catch {
      // input file tetap bisa dipilih manual bila DataTransfer tidak tersedia
    }
    acceptFile(file);
  }

  function cancelSelection() {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setFileName(null);
    setHasFile(false);
    setClientError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function openFilePicker() {
    setMenuOpen(false);
    inputRef.current?.click();
  }

  const shown = preview ?? (currentPath ? `/${currentPath}` : null);
  const hasExisting = Boolean(currentPath);

  return (
    <div className="space-y-4">
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="slug" value={slug} />

        <div
          data-dropzone
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`relative overflow-hidden rounded-xl border-2 border-dashed transition-colors ${
            dragOver ? "border-brand bg-brand-soft" : "border-line bg-elevated"
          }`}
        >
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={shown}
              alt="Gambar referensi"
              className="mx-auto max-h-[520px] w-full object-contain"
            />
          ) : (
            <div className="flex h-[260px] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-muted">
              <svg
                viewBox="0 0 24 24"
                width="28"
                height="28"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 16V4" />
                <path d="m7 9 5-5 5 5" />
                <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
              </svg>
              <span>Tarik dan lepas gambar referensi di sini</span>
              <span className="text-xs">
                atau pilih file lewat tombol di bawah
              </span>
            </div>
          )}

          {hasExisting && shown ? (
            <div
              ref={menuRef}
              className="absolute right-3 top-3 z-10"
              data-reference-menu
            >
              <button
                type="button"
                aria-label="Opsi referensi"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-muted shadow-sm transition-colors hover:bg-elevated hover:text-ink"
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
                  aria-label="Opsi referensi"
                  className="absolute right-0 top-11 w-max min-w-48 rounded-xl border border-line bg-surface p-1.5 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={openFilePicker}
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
                      <path d="M12 16V4" />
                      <path d="m7 9 5-5 5 5" />
                      <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                    </svg>
                    Ganti referensi
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {dragOver ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-brand-soft/85 text-sm font-medium text-brand">
              Lepas gambar untuk {hasExisting ? "mengganti" : "memilih"}{" "}
              referensi
            </div>
          ) : null}
        </div>

        {!hasExisting ? (
          <div className="space-y-1">
            <label
              htmlFor={`reference-upload-${slug}`}
              className="block text-sm font-medium"
            >
              Gambar referensi
            </label>
            <p className="text-xs leading-relaxed text-muted">
              Tarik-lepas gambar ke area di atas atau pilih file. PNG, JPG,
              WebP, atau GIF maksimal 10 MB. Tahap referensi selesai setelah
              gambar diunggah.
            </p>
          </div>
        ) : null}

        <input
          ref={inputRef}
          id={`reference-upload-${slug}`}
          name="file"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          required
          onChange={handleFileChange}
          className={
            hasExisting
              ? "hidden"
              : "block w-full rounded-lg border border-line bg-surface text-sm text-muted file:mr-3 file:border-0 file:bg-elevated file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink"
          }
        />

        {clientError || state.error ? (
          <p
            role="alert"
            className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {clientError || state.error}
          </p>
        ) : null}

        {!hasExisting ? (
          <SubmitButton
            label="Unggah referensi"
            pendingLabel="Mengunggah..."
          />
        ) : hasFile ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{fileName}</p>
              <p className="text-xs text-muted">
                Gambar baru dipilih. Simpan untuk mengganti referensi lama.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openFilePicker}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium transition-colors hover:bg-elevated"
              >
                Pilih lain
              </button>
              <button
                type="button"
                onClick={cancelSelection}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium transition-colors hover:bg-elevated"
              >
                Batal
              </button>
              <SubmitButton
                label="Simpan referensi"
                pendingLabel="Menyimpan..."
              />
            </div>
          </div>
        ) : state.success ? (
          <p className="rounded-lg bg-success-soft px-4 py-3 text-sm text-success">
            {state.success}
          </p>
        ) : null}
      </form>
    </div>
  );
}
