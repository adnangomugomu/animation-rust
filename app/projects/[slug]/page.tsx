import Link from "next/link";
import { notFound } from "next/navigation";
import StageCard from "@/components/StageCard";
import StageStepper from "@/components/StageStepper";
import EventList from "@/components/EventList";
import DeleteProjectButton from "@/components/DeleteProjectButton";
import { ProjectStatusBadge } from "@/components/StatusBadge";
import { getProjectDetail } from "@/lib/queries";
import { STAGE_BY_SLUG, isStageSlug } from "@/lib/stages";
import { formatDate, formatFileSize } from "@/lib/format";
import { getProjectDirSize } from "@/lib/project-fs";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ stage?: string | string[] }>;
};

export default async function ProjectPage({ params, searchParams }: PageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const detail = getProjectDetail(slug);
  if (!detail) notFound();

  const { project, stages, animations, artifacts, events } = detail;
  const folderSize = getProjectDirSize(project.slug);
  const currentLabel = isStageSlug(project.current_stage)
    ? STAGE_BY_SLUG[project.current_stage].title
    : project.current_stage;

  const rawStage = Array.isArray(query.stage) ? query.stage[0] : query.stage;
  const fallbackStage = isStageSlug(project.current_stage)
    ? project.current_stage
    : (stages[0]?.stage ?? "reference");
  const selectedSlug =
    rawStage && isStageSlug(rawStage) ? rawStage : fallbackStage;
  const selectedStage =
    stages.find((stage) => stage.stage === selectedSlug) ?? stages[0];
  const selectedArtifacts = selectedStage
    ? artifacts.filter((artifact) => artifact.stage === selectedStage.stage)
    : [];
  const selectedPrereqMet = selectedStage
    ? stages
        .filter((item) => item.order_index < selectedStage.order_index)
        .every((item) => item.status === "done")
    : false;
  const renderArtifacts = artifacts.filter(
    (artifact) => artifact.stage === "render",
  );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/"
          className="text-sm font-medium text-muted transition-colors hover:text-ink"
        >
          Kembali ke daftar projek
        </Link>
      </div>

      <header className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold">{project.name}</h1>
              <ProjectStatusBadge status={project.status} />
            </div>
            <p className="mt-1 text-sm text-muted">/{project.slug}</p>
          </div>
          <div className="rounded-lg border border-line bg-elevated px-3.5 py-2 text-sm">
            <span className="text-muted">Tahap aktif: </span>
            <span className="font-medium">{currentLabel}</span>
          </div>
        </div>

        {project.description ? (
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted">
            {project.description}
          </p>
        ) : null}
        {project.style ? (
          <p className="mt-2 text-sm">
            <span className="text-muted">Gaya visual: </span>
            {project.style}
          </p>
        ) : null}
      </header>

      <div className="z-20 bg-canvas py-2 xl:sticky xl:top-16">
        <StageStepper
          stages={stages}
          slug={slug}
          activeStage={selectedStage?.stage ?? fallbackStage}
        />
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          {selectedStage ? (
            <div key={selectedStage.stage} className="stage-panel">
              <StageCard
                slug={slug}
                stage={selectedStage}
                definition={STAGE_BY_SLUG[selectedStage.stage]}
                animations={animations}
                artifacts={selectedArtifacts}
                renderArtifacts={renderArtifacts}
                prereqMet={selectedPrereqMet}
              />
            </div>
          ) : null}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-40 lg:self-start">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-sm font-semibold">Informasi projek</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Dibuat</dt>
                <dd className="text-right">{formatDate(project.created_at)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Diperbarui</dt>
                <dd className="text-right">{formatDate(project.updated_at)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Artefak</dt>
                <dd className="text-right">{artifacts.length} file</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Ukuran folder</dt>
                <dd
                  className="text-right"
                  title={`public/projects/${project.slug} (${folderSize} byte)`}
                >
                  {formatFileSize(folderSize)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Tahap selesai</dt>
                <dd className="text-right">
                  {stages.filter((stage) => stage.status === "done").length}/
                  {stages.length}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-sm font-semibold">Hapus projek</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Menghapus projek juga menghapus paksa seluruh file hasil di
              foldernya.
            </p>
            <div className="mt-3">
              <DeleteProjectButton slug={project.slug} name={project.name} />
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-sm font-semibold">Aktivitas</h2>
            <div
              data-events-scroll
              className="mt-4 max-h-[480px] overflow-x-hidden overflow-y-auto pr-1"
            >
              <EventList events={events} />
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
