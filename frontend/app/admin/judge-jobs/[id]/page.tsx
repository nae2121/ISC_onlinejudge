"use client";

import { ArrowLeft, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { type ReactNode, Suspense, useEffect, useState } from "react";
import { ProtectedPage } from "@/components/ProtectedPage";
import { SubmissionStatusBadge } from "@/components/SubmissionStatusBadge";
import { type AdminJudgeJob, canViewJudgeJobs, getAdminJudgeJob } from "@/lib/api";
import { JudgeJobStatusBadge, JudgeJobsLoading, JudgeJobTime, jobControlClass } from "../jobDisplay";

export default function AdminJudgeJobPage() {
  return (
    <ProtectedPage authorize={canViewJudgeJobs} loadingLabel="ジャッジジョブの閲覧権限を確認中">
      {() => (
        <Suspense fallback={<JudgeJobsLoading />}>
          <JudgeJobRoute />
        </Suspense>
      )}
    </ProtectedPage>
  );
}

function JudgeJobRoute() {
  const { id } = useParams<{ id: string }>();
  const query = useSearchParams().toString();
  const jobId = /^[1-9]\d*$/.test(id) ? Number(id) : 0;
  const backHref = query ? `/admin/judge-jobs?${query}` : "/admin/judge-jobs";

  return <JudgeJobDetail key={id} id={jobId} backHref={backHref} />;
}

function JudgeJobDetail({ id, backHref }: { id: number; backHref: string }) {
  const validId = Number.isSafeInteger(id) && id > 0;
  const [job, setJob] = useState<AdminJudgeJob | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!validId) return;
    let ignore = false;
    setLoading(true);
    setError("");
    getAdminJudgeJob(id)
      .then((result) => { if (!ignore) setJob(result); })
      .catch((cause: unknown) => {
        if (!ignore) setError(cause instanceof Error && cause.message ? cause.message : "取得に失敗しました。");
      })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [id, revision, validId]);

  return (
    <main className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-6">
      <Link className="inline-flex w-fit items-center gap-2 text-sm font-medium text-teal-700 hover:underline" href={backHref}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        ジャッジジョブ一覧に戻る
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-zinc-950">{validId ? `ジョブ #${id}` : "ジャッジジョブ詳細"}</h1>
        {validId && (
          <button className={jobControlClass} disabled={loading} onClick={() => setRevision((value) => value + 1)} type="button">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            更新
          </button>
        )}
      </div>

      {!validId || (!loading && !error && !job) ? (
        <p className="rounded-md border border-zinc-200 bg-white p-4 text-sm text-zinc-600">ジャッジジョブが見つかりません。</p>
      ) : loading ? <JudgeJobsLoading /> : error ? (
        <p className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700" role="alert">
          ジャッジジョブを取得できませんでした。 {error}
        </p>
      ) : job && (
        <>
          <section className="min-w-0 rounded-md border border-zinc-200 bg-white p-5 shadow-sm" aria-label="ジョブと提出の情報">
            <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <JobField label="ジョブ状態"><JudgeJobStatusBadge status={job.status} /></JobField>
              <JobField label="提出">
                <Link className="text-teal-700 hover:underline" href={`/admin/submissions/${job.submissionId}`}>
                  提出 #{job.submissionId} の詳細
                </Link>
              </JobField>
              <JobField label="問題">{job.problemTitle}</JobField>
              <JobField label="提出者">@{job.username}</JobField>
              <JobField label="判定"><SubmissionStatusBadge status={job.submissionStatus} /></JobField>
              <JobField label="優先度">{job.priority}</JobField>
              <JobField label="試行回数">{job.attempts}</JobField>
              <JobField label="担当ワーカー"><span className="font-mono">{job.lockedBy || "—"}</span></JobField>
              <JobField label="ジョブ作成日時"><JudgeJobTime value={job.createdAt} /></JobField>
              <JobField label="ロック日時"><JudgeJobTime value={job.lockedAt} /></JobField>
              <JobField label="更新日時"><JudgeJobTime value={job.updatedAt} /></JobField>
            </dl>
          </section>
          {job.errorMessage && (
            <section className="min-w-0 rounded-md border border-zinc-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-semibold text-zinc-950">エラーメッセージ</h2>
              <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md border border-rose-200 bg-rose-50 p-3 text-sm leading-6 text-rose-800">
                {job.errorMessage}
              </pre>
            </section>
          )}
        </>
      )}
    </main>
  );
}

function JobField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 break-words">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="mt-1 font-medium text-zinc-950">{children}</dd>
    </div>
  );
}
