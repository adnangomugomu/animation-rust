import Link from "next/link";
import CreateProjectForm from "@/components/CreateProjectForm";

export default function NewProjectPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <Link
        href="/"
        className="text-sm font-medium text-muted transition-colors hover:text-ink"
      >
        Kembali ke daftar projek
      </Link>
      <div className="mt-4 rounded-2xl border border-line bg-surface p-8">
        <h1 className="text-2xl font-semibold">Projek Baru</h1>
        <p className="mt-1 text-sm text-muted">
          Setelah dibuat, enam tahap pipeline akan disiapkan otomatis dengan
          status belum siap.
        </p>
        <div className="mt-6">
          <CreateProjectForm />
        </div>
      </div>
    </div>
  );
}
