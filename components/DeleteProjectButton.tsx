"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { deleteProjectAction } from "@/lib/actions";

function ConfirmDeleteButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-danger px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
    >
      {pending ? "Menghapus..." : "Ya, hapus permanen"}
    </button>
  );
}

export default function DeleteProjectButton({
  slug,
  name,
}: {
  slug: string;
  name: string;
}) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="w-full rounded-lg border border-line px-3.5 py-2 text-sm font-medium text-danger transition-colors hover:border-danger hover:bg-danger-soft"
      >
        Hapus projek
      </button>
    );
  }

  return (
    <form action={deleteProjectAction} className="space-y-3">
      <input type="hidden" name="slug" value={slug} />
      <p className="text-sm">
        Hapus projek <span className="font-semibold">{name}</span>?
      </p>
      <p className="text-xs leading-relaxed text-muted">
        Semua tahap, catatan, dan folder hasil{" "}
        <code className="rounded bg-elevated px-1 py-0.5">
          public/projects/{slug}
        </code>{" "}
        akan dihapus permanen.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated"
        >
          Batal
        </button>
        <ConfirmDeleteButton />
      </div>
    </form>
  );
}
