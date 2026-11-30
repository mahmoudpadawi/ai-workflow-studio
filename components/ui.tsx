import Link from "next/link";
import { STATUS_COLOR, STATUS_LABEL, STATUS_TEXT, type Status } from "@/lib/constants";

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${STATUS_TEXT[status]}`}><i className={`h-2 w-2 rounded-full ${STATUS_COLOR[status]}`} />{STATUS_LABEL[status]}</span>;
}
export function Progress({ value, status, label = true }: { value: number; status?: Status; label?: boolean }) {
  return (
    <div className="flex items-center gap-2" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div className={`h-full rounded-full ${status ? STATUS_COLOR[status] : "bg-brand"}`} style={{ width: `${value}%` }} />
      </div>
      {label && <span className="w-9 text-xs tabular-nums text-slate-500 dark:text-slate-400">{value}%</span>}
    </div>
  );
}
export function Stat({ label, value, tone = "" }: { label: string; value: React.ReactNode; tone?: string }) {
  return <div className="card"><div className="muted">{label}</div><div className={`mt-1 text-3xl font-bold ${tone}`}>{value}</div></div>;
}
export function Alert({ kind, children }: { kind: "error" | "warn" | "info" | "ok"; children: React.ReactNode }) {
  const c = { error: "border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-200", warn: "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-200",
    info: "border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-200", ok: "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200" }[kind];
  return <div className={`rounded-lg border px-3 py-2 text-sm ${c}`}>{children}</div>;
}
export function TaskLink({ id, children }: { id: number; children: React.ReactNode }) {
  return <Link className="hover:underline" href={`/tasks/${id}`}>{children}</Link>;
}
export const fmtH = (h: number) => (h < 1 ? `${Math.round(h * 60)} د` : `${Math.round(h * 10) / 10} س`);
export const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" }) : "—");
