"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { queueStageAction, savePromptAction } from "@/lib/actions";

function ActionButtons({ canQueue }: { canQueue: boolean }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="submit"
        formAction={savePromptAction}
        disabled={pending}
        className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-60"
      >
        Simpan prompt
      </button>
      <button
        type="submit"
        formAction={queueStageAction}
        disabled={pending || !canQueue}
        className="rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-brand-ink transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        Tandai siap dieksekusi
      </button>
      {pending ? <span className="text-xs text-muted">Menyimpan...</span> : null}
    </div>
  );
}

type PromptFormProps = {
  slug: string;
  stage: string;
  initialPrompt: string;
  placeholder: string;
};

export default function PromptForm({
  slug,
  stage,
  initialPrompt,
  placeholder,
}: PromptFormProps) {
  const [prompt, setPrompt] = useState(initialPrompt);

  return (
    <form className="space-y-3">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="stage" value={stage} />
      <label htmlFor={`prompt-${stage}`} className="block text-sm font-medium">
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
      <ActionButtons canQueue={prompt.trim().length > 0} />
    </form>
  );
}
