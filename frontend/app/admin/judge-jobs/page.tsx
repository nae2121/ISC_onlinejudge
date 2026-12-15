"use client";

import { ArrowLeft, RefreshCw, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useEffect, useState } from "react";
import { ProtectedPage } from "@/components/ProtectedPage";
import { SubmissionStatusBadge } from "@/components/SubmissionStatusBadge";
import {
  type AdminJudgeJobFilters,
  type AdminJudgeJobPage,
  canViewJudgeJobs,
  getAdminJudgeJobs,
  judgeJobStatuses,
} from "@/lib/api";
import { JudgeJobStatusBadge, JudgeJobsLoading, JudgeJobTime, jobControlClass, judgeJobStatusLabels } from "./jobDisplay";

const path = "/admin/judge-jobs";
const pageSize = 50;
const fieldClass = "h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-950";

export default function AdminJudgeJobsPage() {
  return (
    <ProtectedPage authorize={canViewJudgeJobs} loadingLabel="ジャッジジョブの閲覧権限を確認中">
      {(user) => (
        <main className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold text-zinc-950">ジャッジジョブ管理</h1>
            <Link className={jobControlClass} href={user.role === "admin" ? "/admin" : "/dashboard"}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {user.role === "admin" ? "管理ページ" : "ダッシュボード"}
            </Link>
          </div>
          <Suspense fallback={<JudgeJobsLoading />}>
            <JudgeJobSearch />
          </Suspense>
        </main>
      )}
    </ProtectedPage>
  );
}

function JudgeJobSearch() {
  const params = useSearchParams();
  const requestedPage = Number(params.get("page"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= Number.MAX_SAFE_INTEGER / pageSize
    ? requestedPage : 1;
  const submissionId = params.get("submission_id") ?? "";
  const filters = {
    status: judgeJobStatuses.find((status) => status === params.get("status")),
    submissionId: /^[1-9]\d*$/.test(submissionId) ? submissionId : undefined,
  };

  return <JudgeJobList key={jobQuery(filters, page)} filters={filters} page={page} />;
}

function JudgeJobList({ filters, page }: { filters: AdminJudgeJobFilters; page: number }) {
  const router = useRouter();
  const [data, setData] = useState<AdminJudgeJobPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const query = jobQuery(filters, page);
  const { status, submissionId } = filters;

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError("");
    getAdminJudgeJobs({ status, submissionId }, (page - 1) * pageSize, pageSize)
      .then((result) => { if (!ignore) setData(result); })
      .catch((cause: unknown) => {
        if (!ignore) setError(cause instanceof Error && cause.message ? cause.message : "取得に失敗しました。");
      })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [page, revision, status, submissionId]);

  function refresh() {
    setRevision((value) => value + 1);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nextQuery = jobQuery({
      status: judgeJobStatuses.find((value) => value === form.get("status")),
      submissionId: String(form.get("submission_id") ?? "").trim(),
    }, 1);
    if (nextQuery === query) refresh();
    else router.push(`${path}${nextQuery}`);
  }

  return (
    <section className="min-w-0 overflow-hidden rounded-md border border-zinc-200 bg-white shadow-sm" aria-label="採点ジョブ一覧">
      <form className="grid items-end gap-3 border-b border-zinc-200 p-4 sm:grid-cols-2 lg:grid-cols-[12rem_12rem_auto]" onSubmit={search}>
        <div className="grid gap-1">
          <label className="text-sm font-medium text-zinc-700" htmlFor="judge-job-status">ジョブ状態</label>
          <select id="judge-job-status" className={fieldClass} name="status" defaultValue={status ?? ""}>
            <option value="">すべて</option>
            {judgeJobStatuses.map((state) => (
              <option key={state} value={state}>{judgeJobStatusLabels[state]}</option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <label className="text-sm font-medium text-zinc-700" htmlFor="judge-job-submission">提出 ID</label>
          <input id="judge-job-submission" className={fieldClass} name="submission_id" inputMode="numeric" pattern="[1-9][0-9]*" defaultValue={submissionId} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="inline-flex h-10 items-center gap-2 rounded-md bg-teal-700 px-3 text-sm font-semibold text-white hover:bg-teal-800" type="submit">
            <Search className="h-4 w-4" aria-hidden="true" />
            検索
          </button>
          <button className={jobControlClass} disabled={loading} onClick={refresh} type="button">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            更新
          </button>
        </div>
      </form>

      {loading ? <JudgeJobsLoading /> : error ? (
        <p className="px-4 py-5 text-sm text-rose-700" role="alert">ジャッジジョブ一覧を取得できませんでした。 {error}</p>
      ) : data?.jobs.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-zinc-50 text-zinc-600">
              <tr>
                <th className="px-4 py-3" scope="col">ジョブ</th>
                <th className="px-4 py-3" scope="col">ジョブ状態</th>
                <th className="px-4 py-3" scope="col">提出</th>
                <th className="px-4 py-3" scope="col">判定</th>
                <th className="px-4 py-3" scope="col">優先度</th>
                <th className="px-4 py-3" scope="col">試行回数</th>
                <th className="px-4 py-3" scope="col">担当ワーカー</th>
                <th className="px-4 py-3" scope="col">更新日時</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data.jobs.map((job) => (
                <tr className="hover:bg-zinc-50" key={job.id}>
                  <td className="px-4 py-3">
                    <Link className="whitespace-nowrap font-medium text-teal-700 hover:underline" aria-label={`ジョブ #${job.id} の詳細`} href={`${path}/${job.id}${query}`}>
                      #{job.id}
                    </Link>
                  </td>
                  <td className="px-4 py-3"><JudgeJobStatusBadge status={job.status} /></td>
                  <td className="px-4 py-3">
                    <Link className="font-medium text-teal-700 hover:underline" aria-label={`提出 #${job.submissionId} の詳細`} href={`/admin/submissions/${job.submissionId}`}>
                      #{job.submissionId}
                    </Link>
                    <span className="ml-2 text-zinc-700">{job.problemTitle}</span>
                  </td>
                  <td className="px-4 py-3"><SubmissionStatusBadge status={job.submissionStatus} /></td>
                  <td className="px-4 py-3 tabular-nums">{job.priority}</td>
                  <td className="px-4 py-3 tabular-nums">{job.attempts}</td>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-700">{job.lockedBy || "—"}</td>
                  <td className="px-4 py-3 text-zinc-700"><JudgeJobTime value={job.updatedAt} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-zinc-500">該当するジャッジジョブはありません。</p>
      )}

      {!loading && (page > 1 || (!error && data?.hasMore)) && (
        <nav aria-label="ジャッジジョブ一覧のページ" className="flex items-center justify-center gap-3 border-t border-zinc-200 p-4 text-sm">
          {page > 1 && <Link className={jobControlClass} href={`${path}${jobQuery(filters, page - 1)}`}>前へ</Link>}
          <span>{page} ページ</span>
          {!error && data?.hasMore && <Link className={jobControlClass} href={`${path}${jobQuery(filters, page + 1)}`}>次へ</Link>}
        </nav>
      )}
    </section>
  );
}

function jobQuery(filters: AdminJudgeJobFilters, page: number) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.submissionId) params.set("submission_id", filters.submissionId);
  if (page > 1) params.set("page", String(page));
  return params.size ? `?${params}` : "";
}
