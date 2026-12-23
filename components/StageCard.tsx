import type { AnimationRow, ArtifactRow, StageRow } from "@/lib/queries";
import type { StageDefinition } from "@/lib/stages";
import { formatDate } from "@/lib/format";
import PromptForm from "./PromptForm";
import ReferenceUploader from "./ReferenceUploader";
import ArtifactGallery from "./ArtifactGallery";
import AnimationsPanel from "./AnimationsPanel";
import RenderPanel from "./RenderPanel";
import { StageStatusBadge } from "./StatusBadge";
import StageIcon from "./StageIcon";

type StageCardProps = {
  slug: string;
  stage: StageRow;
  definition: StageDefinition;
  animations: AnimationRow[];
  artifacts: ArtifactRow[];
  renderArtifacts: ArtifactRow[];
  prereqMet: boolean;
};

export default function StageCard({
  slug,
  stage,
  definition,
  animations,
  artifacts,
  renderArtifacts,
  prereqMet,
}: StageCardProps) {
  const blocked =
    !prereqMet && (stage.status === "queued" || stage.status === "stale");
  const isReference = stage.stage === "reference";
  const isAnimation = stage.stage === "animation";
  const isRender = stage.stage === "render";
  const referenceArtifact =
    artifacts.find((artifact) => artifact.kind === "image") ??
    artifacts[0] ??
    null;

  const headerBlock = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
          <StageIcon icon={definition.icon} className="h-[18px] w-[18px]" />
        </span>
        <div>
          <p className="text-xs font-medium text-muted">
            Tahap {definition.order}
          </p>
          <h2 className="text-lg font-semibold">{definition.title}</h2>
          <p className="mt-0.5 text-sm text-muted">{definition.summary}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="rounded-full border border-line bg-elevated px-2.5 py-1 text-xs font-medium text-muted">
          {definition.engine}
        </span>
        <StageStatusBadge status={stage.status} />
      </div>
    </div>
  );

  const warningBlock = blocked ? (
    <p className="mt-4 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
      Tahap sebelumnya belum selesai. Prompt tetap bisa disimpan, tetapi tahap
      ini belum bisa dieksekusi.
    </p>
  ) : null;

  const notesBlock = stage.notes ? (
    <div className="mt-4 rounded-lg border border-line bg-elevated px-4 py-3 text-sm">
      <p className="font-medium">Catatan eksekusi</p>
      <p className="mt-1 whitespace-pre-wrap text-muted">{stage.notes}</p>
    </div>
  ) : null;

  const metaBlock = (
    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
      <span>Diperbarui {formatDate(stage.updated_at)}</span>
      {stage.started_at ? <span>Mulai {formatDate(stage.started_at)}</span> : null}
      {stage.completed_at ? (
        <span>Selesai {formatDate(stage.completed_at)}</span>
      ) : null}
    </div>
  );

  if (isAnimation || isRender) {
    return (
      <div id={`stage-${stage.stage}`} className="scroll-mt-44 space-y-4">
        <section className="rounded-2xl border border-line bg-surface p-6">
          {headerBlock}
          {warningBlock}
          {notesBlock}
          {metaBlock}
        </section>

        {isAnimation ? (
          <AnimationsPanel
            slug={slug}
            animations={animations}
            artifacts={artifacts}
            renderArtifacts={renderArtifacts}
          />
        ) : (
          <RenderPanel
            slug={slug}
            stagePrompt={stage.prompt}
            placeholder={definition.promptHint}
            animations={animations}
            artifacts={artifacts}
          />
        )}
      </div>
    );
  }

  return (
    <section
      id={`stage-${stage.stage}`}
      className="scroll-mt-44 rounded-2xl border border-line bg-surface p-6"
    >
      {headerBlock}
      {warningBlock}

      <div className="mt-5">
        {isReference ? (
          <ReferenceUploader
            slug={slug}
            currentPath={referenceArtifact?.path ?? null}
          />
        ) : (
          <>
            <PromptForm
              slug={slug}
              stage={stage.stage}
              stageTitle={definition.title}
              engine={definition.engine}
              status={stage.status}
              initialPrompt={stage.prompt}
              placeholder={definition.promptHint}
            />
            {stage.status === "done" ? (
              <p className="mt-2 text-xs text-muted">
                Mengubah prompt tahap yang sudah selesai akan menandai tahap ini
                dan tahap setelahnya perlu diulang.
              </p>
            ) : null}
          </>
        )}
      </div>

      {notesBlock}
      {metaBlock}

      {isReference ? null : (
        <div className="mt-5 border-t border-line pt-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Hasil tahap</h3>
            <span className="text-xs text-muted">
              {artifacts.length} artefak
            </span>
          </div>
          <ArtifactGallery artifacts={artifacts} />
        </div>
      )}
    </section>
  );
}
