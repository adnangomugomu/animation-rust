"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { createProjectAction, type FormState } from "@/lib/actions";
import { slugify } from "@/lib/stages";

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
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugEdited) setSlug(slugify(value));
  }

  function handleSlugChange(value: string) {
    setSlug(value);
    setSlugEdited(value.trim().length > 0);
  }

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
          value={name}
          onChange={(event) => handleNameChange(event.target.value)}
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
          value={slug}
          onChange={(event) => handleSlugChange(event.target.value)}
          placeholder="otomatis-dari-nama"
          className="w-full rounded-lg border border-line bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-brand"
        />
        <p className="text-xs text-muted">
          Terisi otomatis dari nama projek. Bisa diubah manual sebelum dibuat.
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
