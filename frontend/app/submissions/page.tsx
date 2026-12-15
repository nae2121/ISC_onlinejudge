"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ProtectedPage } from "@/components/ProtectedPage";
import { SubmissionStatusBadge } from "@/components/SubmissionStatusBadge";
import { getSharedSubmissions, type SubmissionHistoryPage } from "@/lib/api";

const pageSize = 20;
const pageLinkClass = "inline-flex h-9 items-center gap-1 rounded-md border border-zinc-200 px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50";

export default function SharedSubmissionsPage() {
  return (
    <ProtectedPage>
      {() => (
        <main className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-6">
          <h1 className="text-2xl font-semibold text-zinc-950">公開提出</h1>
          <section className="min-w-0 overflow-hidden rounded-md border border-zinc-200 bg-white shadow-sm" aria-label="公開された提出">
            <Suspense fallback={<Loading />}>
              <SharedSubmissions />
            </Suspense>
          </section>
        </main>
      )}
    </ProtectedPage>
  );
}

function SharedSubmissions() {
  const params = useSearchParams();
  const requestedPage = Number(params.get("page"));
  const validPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 &&
    requestedPage <= Number.MAX_SAFE_INTEGER / pageSize;
  const page = validPage ? requestedPage : 1;

  return <SharedSubmissionList key={page} page={page} />;
}

function SharedSubmissionList({ page }: { page: number }) {
  const [data, setData] = useState<SubmissionHistoryPage | null>(null);
  const [error, setError] = useState(false);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    let ignore = false;
    getSharedSubmissions(pageSize, (page - 1) * pageSize)
      .then((result) => {
        if (!ignore) setData(result);
      })
      .catch(() => {
        if (!ignore) setError(true);
      });
    return () => {
      ignore = true;
    };
  }, [page, request]);

  function retry() {
    setError(false);
    setRequest((previous) => previous + 1);
  }

  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-3 p-4 text-sm text-rose-700">
        <p role="alert">公開提出を取得できませんでした。</p>
        <button className="font-medium hover:underline" type="button" onClick={retry}>再試行</button>
      </div>
    );
  }

  if (!data) return <Loading />;

  return (
    <>
      {data.submissions.length === 0 ? (
        <p className="p-5 text-sm text-zinc-600">このページに公開提出はありません。</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-zinc-50 text-zinc-600">
              <tr>
                <th className="px-4 py-3" scope="col">提出</th>
                <th className="px-4 py-3" scope="col">提出者</th>
                <th className="px-4 py-3" scope="col">問題</th>
                <th className="px-4 py-3" scope="col">言語</th>
                <th className="px-4 py-3" scope="col">判定</th>
                <th className="px-4 py-3" scope="col">得点</th>
                <th className="px-4 py-3" scope="col">提出日時</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data.submissions.map((submission) => (
                <tr key={submission.id}>
                  <td className="px-4 py-3">
                    <Link
                      aria-label={`提出 #${submission.id} の詳細を表示`}
                      className="font-medium text-teal-700 hover:underline"
                      href={`/submissions/${submission.id}?sharedPage=${page}`}
                    >
                      #{submission.id}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-zinc-700">@{submission.username}</td>
                  <td className="px-4 py-3 font-medium text-zinc-950">{submission.problemTitle}</td>
                  <td className="px-4 py-3 text-zinc-700">{submission.language}</td>
                  <td className="px-4 py-3"><SubmissionStatusBadge status={submission.status} /></td>
                  <td className="px-4 py-3 tabular-nums text-zinc-700">{submission.score}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-700">
                    <time dateTime={submission.submittedAt}>{new Date(submission.submittedAt).toLocaleString("ja-JP")}</time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(page > 1 || data.hasMore) && (
        <nav aria-label="公開提出のページ" className="flex items-center justify-center gap-3 border-t border-zinc-200 p-4 text-sm">
          {page > 1 && (
            <Link className={pageLinkClass} href={page === 2 ? "/submissions" : `/submissions?page=${page - 1}`}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              前へ
            </Link>
          )}
          <span className="text-zinc-600">{page} ページ</span>
          {data.hasMore && (
            <Link className={pageLinkClass} href={`/submissions?page=${page + 1}`}>
              次へ
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

function Loading() {
  return (
    <p className="flex items-center gap-2 p-4 text-sm text-zinc-600" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      公開提出を読み込み中
    </p>
  );
}
