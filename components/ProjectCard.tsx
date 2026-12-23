import Link from "next/link";
import type { ProjectSummary } from "@/lib/queries";
import { STAGE_BY_SLUG, isStageSlug } from "@/lib/stages";
import { ProjectStatusBadge } from "./StatusBadge";

export default function ProjectCard({ project }: { project: ProjectSummary }) {
  const total = project.total_count || 6;
  const percent = Math.round((project.done_count / total) * 100);
  const currentLabel = isStageSlug(project.current_stage)
    ? STAGE_BY_SLUG[project.current_stage].title
    : project.current_stage;

  return (
    <Link
      href={`/projects/${project.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-colors hover:border-brand"
    >
      <div className="relative aspect-[16/9] overflow-hidden bg-elevated">
        {project.thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/${project.thumbnail.replace(/^\/+/, "")}`}
            alt={`Referensi ${project.name}`}
            className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-soft via-elevated to-surface">
            <svg
              viewBox="0 0 24 24"
              width="56"
              height="56"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-brand opacity-70"
              aria-hidden="true"
            >
              <path d="M12 2.8 20 7.4v9.2L12 21.2 4 16.6V7.4L12 2.8Z" />
              <path d="M4 7.4 12 12l8-4.6" />
              <path d="M12 12v9.2" />
            </svg>
          </div>
        )}
        <div className="absolute left-3 top-3">
          <ProjectStatusBadge status={project.status} />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-semibold">{project.name}</h2>
          {project.queued_count > 0 ? (
            <span className="shrink-0 rounded-full bg-info-soft px-2 py-0.5 text-xs font-medium text-info">
              {project.queued_count} antre
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-xs text-muted">{project.slug}</p>
        <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-muted">
          {project.description || "Belum ada deskripsi."}
        </p>

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted">Tahap aktif: {currentLabel}</span>
            <span className="font-medium">
              {project.done_count}/{total} selesai
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
            <div
              className="h-full rounded-full bg-brand"
              style={{ width: `${Math.min(percent, 100)}%` }}
            />
          </div>
        </div>
      </div>
    </Link>
  );
}
