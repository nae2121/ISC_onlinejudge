"use client";

import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SubmissionStatusBadge } from "@/components/SubmissionStatusBadge";
import type { SubmissionHistoryDetail } from "@/lib/api";
import { getSubmissionHistoryDetail } from "@/lib/api";

export function SubmissionDetail({
  id,
  admin = false,
  backHref,
  listPage = 0,
}: {
  id: number;
  admin?: boolean;
  backHref?: string;
  listPage?: number;
}) {
  const [submission, setSubmission] = useState<SubmissionHistoryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [request, setRequest] = useState(0);
  const validId = Number.isSafeInteger(id) && id > 0;
  const fromSubmissionList = Number.isSafeInteger(listPage) && listPage > 0;
  const backToSubmissionList = fromSubmissionList || submission?.sharedView;
  const submissionListHref = fromSubmissionList && listPage > 1 ? `/submissions?page=${listPage}` : "/submissions";

  useEffect(() => {
    if (!validId) return;
    let ignore = false;
    setLoading(true);
    setFailed(false);
    getSubmissionHistoryDetail(id, admin)
      .then((detail) => {
        if (!ignore) setSubmission(detail);
      })
      .catch(() => {
        if (!ignore) setFailed(true);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [admin, id, request, validId]);

  function reload() {
    setRequest((previous) => previous + 1);
  }

  return (
    <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-6">
      <Link
        className="inline-flex w-fit items-center gap-2 text-sm font-medium text-teal-700 hover:text-teal-800"
        href={backToSubmissionList ? submissionListHref : backHref ?? (admin ? "/admin/submissions" : "/profile#submission-history")}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {backToSubmissionList ? "submmission に戻る" : admin ? "提出管理に戻る" : "提出履歴に戻る"}
      </Link>

      <h1 className="text-2xl font-semibold text-zinc-950">
        {validId ? `提出 #${id}` : "提出詳細"}
      </h1>

      {!validId || (!loading && !failed && !submission) ? (
        <p className="rounded-md border border-zinc-200 bg-white p-4 text-sm text-zinc-600">
          提出が見つかりません。
        </p>
      ) : loading ? (
        <p className="flex items-center gap-2 rounded-md border border-zinc-200 bg-white p-4 text-sm text-zinc-600" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          提出を読み込み中
        </p>
      ) : failed ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <p role="alert">提出を取得できませんでした。</p>
          <button className="inline-flex items-center gap-2 font-medium hover:underline" type="button" onClick={reload}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            再試行
          </button>
        </div>
      ) : submission ? (
        <>
          <section className="grid min-w-0 gap-3 rounded-md border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="break-all text-lg font-semibold text-zinc-950">
                {submission.problemPublic ? (
                  <Link className="hover:text-teal-700 hover:underline" href={`/problems/${encodeURIComponent(submission.problemSlug)}`}>
                    {submission.problemTitle}
                  </Link>
                ) : submission.problemTitle}
              </h2>
              <div className="flex items-center gap-3">
                <SubmissionStatusBadge status={submission.status} />
                {submission.status === "WJ" && (
                  <button className="text-sm font-medium text-teal-700 hover:underline" type="button" onClick={reload}>
                    判定を更新
                  </button>
                )}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
              {(admin || backToSubmissionList) && <SubmissionStat label="提出者" value={`@${submission.username}`} />}
              <SubmissionStat label="言語" value={submission.language} />
              <SubmissionStat label="得点" value={`${submission.score} 点`} />
              <SubmissionStat label="最大実行時間" value={submission.status === "WJ" ? "—" : `${submission.maxTimeMs} ms`} />
              <SubmissionStat label="最大メモリ" value={submission.status === "WJ" ? "—" : `${submission.maxMemoryKb} KB`} />
              <SubmissionStat label="提出日時" value={new Date(submission.submittedAt).toLocaleString("ja-JP")} />
              {submission.judgedAt && (
                <SubmissionStat label="採点日時" value={new Date(submission.judgedAt).toLocaleString("ja-JP")} />
              )}
            </dl>
          </section>

          <section className="min-w-0 rounded-md border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-3 text-base font-semibold text-zinc-950">提出コード</h2>
            <pre className="max-h-[32rem] overflow-auto rounded-md border border-zinc-200 bg-zinc-50 p-4 font-mono text-sm leading-relaxed text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"><code>{submission.sourceCode}</code></pre>
          </section>

          {submission.results.length > 0 && (
            <section className="min-w-0 rounded-md border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
              <h2 className="mb-3 text-base font-semibold text-zinc-950">テスト結果</h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[24rem] text-left text-sm">
                  <thead className="border-b border-zinc-200 text-zinc-500">
                    <tr>
                      <th className="py-2 pr-3 font-medium" scope="col">結果</th>
                      <th className="py-2 pr-3 font-medium" scope="col">判定</th>
                      <th className="py-2 pr-3 font-medium" scope="col">実行時間</th>
                      <th className="py-2 pr-3 font-medium" scope="col">メモリ</th>
                      {admin && <th className="py-2 font-medium" scope="col">エラー</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 text-zinc-700">
                    {submission.results.map((result, index) => (
                      <tr key={result.id}>
                        <td className="py-2 pr-3">{result.testCaseId ? `ケース #${result.testCaseId}` : index + 1}</td>
                        <td className="py-2 pr-3"><SubmissionStatusBadge status={result.status} /></td>
                        <td className="whitespace-nowrap py-2 pr-3">{result.timeMs} ms</td>
                        <td className="whitespace-nowrap py-2 pr-3">{result.memoryKb} KB</td>
                        {admin && <td className="max-w-md whitespace-pre-wrap break-all py-2">{result.errorMessage ?? "—"}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : null}
    </main>
  );
}

function SubmissionStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 break-words">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="mt-1 font-medium text-zinc-950">{value}</dd>
    </div>
  );
}
