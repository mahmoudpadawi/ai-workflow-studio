import Link from "next/link";
import { listProjects, listTasks, projectStats } from "@/lib/queries";
import { Progress, fmtH } from "@/components/ui";
import { PRIORITIES, PROJECT_STATUS, TYPES } from "@/lib/constants";
export const dynamic = "force-dynamic";

export default function Projects() {
  const projects = listProjects(); const tasks = listTasks();
  return (
    <>
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">المشاريع</h1><Link href="/projects/new" className="btn-primary">+ مشروع جديد</Link></div>
      <div className="grid gap-3">
        {projects.map((p) => { const st = projectStats(p, tasks.filter((t) => t.project_id === p.id));
          return (
            <Link key={p.id} href={`/projects/${p.id}`} className="card block hover:border-brand">
              <div className="flex flex-wrap items-center justify-between gap-2"><b>{p.name}</b>
                <span className="muted">{TYPES[p.type]} · أولوية {PRIORITIES[p.priority]} · {PROJECT_STATUS[p.status]}{p.due_date ? ` · التسليم ${p.due_date}` : ""}</span></div>
              <div className="my-2"><Progress value={st.progress} /></div>
              <div className="muted">المتبقي ~{fmtH(st.remainingH)} · {st.done}/{st.total} مهام</div>
            </Link>); })}
      </div>
    </>
  );
}
