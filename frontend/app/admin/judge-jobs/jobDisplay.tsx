import { Loader2 } from "lucide-react";
import type { JudgeJobStatus } from "@/lib/api";

export const judgeJobStatusLabels: Record<JudgeJobStatus, string> = {
  queued: "待機中",
  running: "実行中",
  completed: "完了",
  failed: "失敗",
};

const statusClasses: Record<JudgeJobStatus, string> = {
  queued: "border-amber-200 bg-amber-50 text-amber-700",
  running: "border-sky-200 bg-sky-50 text-sky-700",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
};

export const jobControlClass = "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60";

export function JudgeJobStatusBadge({ status }: { status: JudgeJobStatus }) {
  return (
    <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-md border px-2 text-xs font-semibold ${statusClasses[status]}`}>
      {judgeJobStatusLabels[status]}
    </span>
  );
}

export function JudgeJobTime({ value }: { value?: string }) {
  return value ? (
    <time dateTime={value} className="whitespace-nowrap tabular-nums">{new Date(value).toLocaleString("ja-JP")}</time>
  ) : "—";
}

export function JudgeJobsLoading() {
  return (
    <p className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-zinc-500" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      読み込み中
    </p>
  );
}
