import Link from "next/link";
import ProjectCard from "@/components/ProjectCard";
import { listProjects } from "@/lib/queries";
import { STAGES } from "@/lib/stages";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const projects = listProjects();
  const totalDone = projects.reduce((sum, p) => sum + p.done_count, 0);
  const totalQueued = projects.reduce((sum, p) => sum + p.queued_count, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Projek Animasi</h1>
          <p className="mt-1 text-sm text-muted">
            Tulis prompt tiap tahap di sini, lalu minta agent mengeksekusi tahap
            yang sudah ditandai siap.
          </p>
        </div>
        <div className="flex items-center gap-6 text-sm">
          <div>
            <p className="text-xs text-muted">Projek</p>
            <p className="text-lg font-semibold">{projects.length}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Tahap selesai</p>
            <p className="text-lg font-semibold">{totalDone}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Antrean</p>
            <p className="text-lg font-semibold">{totalQueued}</p>
          </div>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-8 py-14 text-center">
          <h2 className="text-lg font-semibold">Belum ada projek</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted">
            Buat projek pertama, lalu isi prompt untuk referensi gambar, modeling
            3D, texture, rigging, animasi, dan render video.
          </p>
          <div className="mx-auto mt-6 grid max-w-3xl grid-cols-2 gap-2 text-left sm:grid-cols-3">
            {STAGES.map((stage) => (
              <div
                key={stage.slug}
                className="rounded-lg border border-line bg-elevated px-3 py-2"
              >
                <p className="text-xs font-medium">
                  {stage.order}. {stage.title}
                </p>
                <p className="text-xs text-muted">{stage.engine}</p>
              </div>
            ))}
          </div>
          <Link
            href="/projects/new"
            className="mt-8 inline-block rounded-lg bg-brand px-5 py-2.5 text-sm font-medium text-brand-ink transition-opacity hover:opacity-90"
          >
            Buat Projek Pertama
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}
