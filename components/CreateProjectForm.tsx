"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { createProjectAction, type FormState } from "@/lib/actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-brand-ink transition-opacity hover:opacity-90 disabled:opacity-60"
    >
      {pending ? "Menyimpan..." : "Buat Projek"}
    </button>
  );
}

const initialState: FormState = {};

export default function CreateProjectForm() {
  const [state, formAction] = useActionState(createProjectAction, initialState);

  return (
    <form action={formAction} className="space-y-5">
      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-transparent bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {state.error}
        </p>
      ) : null}

      <div className="space-y-2">
        <label htmlFor="name" className="block text-sm font-medium">
          Nama projek
        </label>
        <input
          id="name"
          name="name"
          type="text"
          required
          maxLength={100}
          placeholder="Contoh: Robot Kecil"
          className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-brand"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="slug" className="block text-sm font-medium">
          Slug
        </label>
        <input
          id="slug"
          name="slug"
          type="text"
          placeholder="otomatis-dari-nama"
          className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-brand"
        />
        <p className="text-xs text-muted">
          Dipakai pada URL dan folder hasil. Biarkan kosong untuk dibuat dari nama
          projek.
        </p>
      </div>

      <div className="space-y-2">
        <label htmlFor="description" className="block text-sm font-medium">
          Deskripsi
        </label>
        <textarea
          id="description"
          name="description"
          rows={3}
          placeholder="Ceritakan singkat karakter atau objek yang akan dibuat."
          className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-brand"
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="style" className="block text-sm font-medium">
          Gaya visual
        </label>
        <input
          id="style"
          name="style"
          type="text"
          placeholder="Contoh: mainan plastik, warna hangat, latar polos"
          className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-brand"
        />
      </div>

      <div className="pt-2">
        <SubmitButton />
      </div>
    </form>
  );
}
