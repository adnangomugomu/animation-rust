"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { queueStageAction, savePromptAction } from "@/lib/actions";
import OpencodePromptModal from "./OpencodePromptModal";

function FormButtons({
  canQueue,
  queuing,
  onQueue,
}: {
  canQueue: boolean;
  queuing: boolean;
  onQueue: () => void;
}) {
  const { pending } = useFormStatus();
  const busy = pending || queuing;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="submit"
        formAction={savePromptAction}
        disabled={busy}
        className="rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-elevated disabled:opacity-60"
      >
        Simpan prompt
      </button>
      <button
        type="button"
        onClick={onQueue}
        disabled={busy || !canQueue}
        className="rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-brand-ink transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {queuing ? "Menyimpan..." : "Tandai siap dieksekusi"}
      </button>
      {pending ? <span className="text-xs text-muted">Menyimpan...</span> : null}
    </div>
  );
}

type PromptFormProps = {
  slug: string;
  stage: string;
  stageTitle: string;
  engine: string;
  initialPrompt: string;
  placeholder: string;
};

export default function PromptForm({
  slug,
  stage,
  stageTitle,
  engine,
  initialPrompt,
  placeholder,
}: PromptFormProps) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [queuing, setQueuing] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [modalPrompt, setModalPrompt] = useState<string | null>(null);

  async function handleQueue() {
    if (!prompt.trim() || queuing) return;
    setQueuing(true);
    setQueueError(null);
    try {
      const formData = new FormData();
      formData.set("slug", slug);
      formData.set("stage", stage);
      formData.set("prompt", prompt);
      const result = await queueStageAction(formData);
      if (!result.ok) {
        setQueueError(result.error);
        return;
      }
      const lines = [
        `Kerjakan projek "${slug}" tahap ${stage} (${stageTitle}) sekarang.`,
        "",
        "Langkah:",
        `1. Baca data projek: npm run pipeline -- project ${slug}`,
        `2. Lihat tahap siap dieksekusi: npm run pipeline -- next ${slug}`,
        `3. Klaim tahap: npm run pipeline -- claim ${slug} ${stage}`,
        `4. Eksekusi memakai MCP ${engine} sesuai prompt tahap di database.`,
        `5. Simpan hasil ke public/projects/${slug}/..., catat artefak, lalu:`,
        `   npm run pipeline -- complete ${slug} ${stage} --notes "<ringkasan>"`,
        "",
        "Prompt tahap:",
        result.prompt,
      ];
      setModalPrompt(lines.join("\n"));
    } catch {
      setQueueError("Gagal menandai tahap siap dieksekusi.");
    } finally {
      setQueuing(false);
    }
  }

  return (
    <>
      <form className="space-y-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="stage" value={stage} />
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
        {queueError ? (
          <p
            role="alert"
            className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {queueError}
          </p>
        ) : null}
        <FormButtons
          canQueue={prompt.trim().length > 0}
          queuing={queuing}
          onQueue={handleQueue}
        />
      </form>
      <OpencodePromptModal
        open={modalPrompt !== null}
        prompt={modalPrompt ?? ""}
        onClose={() => setModalPrompt(null)}
      />
    </>
  );
}
