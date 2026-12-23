"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  uploadReferenceAction,
  type UploadReferenceState,
} from "@/lib/actions";

function SubmitButton({
  disabled,
  hasCurrent,
}: {
  disabled: boolean;
  hasCurrent: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-brand-ink transition-opacity hover:opacity-90 disabled:opacity-50"
    >
      {pending
        ? "Mengunggah..."
        : hasCurrent
          ? "Ganti referensi"
          : "Unggah referensi"}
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
  const [hasFile, setHasFile] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  useEffect(() => {
    if (state.success) {
      setPreview(null);
      setHasFile(false);
      setClientError(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }, [state.success]);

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

  const shown = preview ?? (currentPath ? `/${currentPath}` : null);

  return (
    <div className="space-y-4">
      <div
        data-dropzone
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`overflow-hidden rounded-xl border-2 border-dashed transition-colors ${
          dragOver
            ? "border-brand bg-brand-soft"
            : "border-line bg-elevated"
        }`}
      >
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shown}
            alt="Gambar referensi"
            className="mx-auto max-h-[420px] w-full object-contain"
          />
        ) : (
          <div className="flex h-[220px] flex-col items-center justify-center gap-1 px-4 text-center text-sm text-muted">
            <span>Tarik dan lepas gambar referensi di sini</span>
            <span className="text-xs">atau pilih file lewat tombol di bawah</span>
          </div>
        )}
      </div>
      {dragOver ? (
        <p className="text-xs font-medium text-brand">
          Lepas gambar untuk memilih referensi.
        </p>
      ) : null}

      <form action={formAction} className="space-y-3">
        <input type="hidden" name="slug" value={slug} />
        <div className="space-y-2">
          <label
            htmlFor={`reference-upload-${slug}`}
            className="block text-sm font-medium"
          >
            Gambar referensi
          </label>
          <input
            ref={inputRef}
            id={`reference-upload-${slug}`}
            name="file"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            required
            onChange={handleFileChange}
            className="block w-full rounded-lg border border-line bg-surface text-sm text-muted file:mr-3 file:border-0 file:bg-elevated file:px-3 file:py-2 file:text-sm file:font-medium file:text-ink"
          />
          <p className="text-xs leading-relaxed text-muted">
            Tarik-lepas gambar ke area di atas atau pilih file. PNG, JPG, WebP,
            atau GIF maksimal 10 MB. Tahap referensi selesai setelah gambar
            diunggah.
            {currentPath
              ? " Mengunggah ulang akan mengganti gambar lama dan menandai tahap lanjutan perlu diulang."
              : ""}
          </p>
        </div>

        {clientError || state.error ? (
          <p
            role="alert"
            className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {clientError || state.error}
          </p>
        ) : null}
        {state.success ? (
          <p className="rounded-lg bg-success-soft px-4 py-3 text-sm text-success">
            {state.success}
          </p>
        ) : null}

        <SubmitButton disabled={!hasFile} hasCurrent={Boolean(currentPath)} />
      </form>
    </div>
  );
}
