"use client";

import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { SubmissionStatusBadge } from "@/components/SubmissionStatusBadge";
import {
  ContestLoading,
  ContestNotice,
  ContestSectionPage,
  ContestTime,
  contestButton,
  contestErrorMessage,
  contestPanel,
  useContestData,
} from "@/components/contest/ContestPage";
import { contestTaskPath, getContestSubmissions } from "@/lib/contests";

const pageSize = 20;

export default function ContestSubmissionsPage() {
  return (
    <ContestSectionPage section="submissions">
      {(contest) => <ContestSubmissions slug={contest.slug} />}
    </ContestSectionPage>
  );
}

function ContestSubmissions({ slug }: { slug: string }) {
  const [page, setPage] = useState(0);
  const load = useCallback(() => getContestSubmissions(slug, pageSize, page * pageSize), [slug, page]);
  const { data, error, refresh } = useContestData(load);

  return (
    <section className={`${contestPanel} min-w-0 overflow-hidden`} aria-label="コンテストの提出履歴">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:px-5">
        <h2 className="text-base font-semibold">自分の提出履歴</h2>
        <button type="button" className={contestButton} onClick={refresh} disabled={!data && !error}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />更新
        </button>
      </div>
      {error ? <ContestNotice message={contestErrorMessage(error)} retry={refresh} /> : null}
      {!data && !error ? <ContestLoading /> : null}
      {data?.submissions.length === 0 ? <p className="p-5 text-sm text-zinc-600">このページに提出はありません。</p> : null}
      {data?.submissions.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-zinc-50 text-zinc-600">
              <tr>
                <th scope="col" className="px-4 py-3">提出</th>
                <th scope="col" className="px-4 py-3">問題</th>
                <th scope="col" className="px-4 py-3">言語</th>
                <th scope="col" className="px-4 py-3">判定</th>
                <th scope="col" className="px-4 py-3 text-right">得点</th>
                <th scope="col" className="px-4 py-3 text-right">実行時間</th>
                <th scope="col" className="px-4 py-3 text-right">メモリ</th>
                <th scope="col" className="px-4 py-3">提出日時</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {data.submissions.map((submission) => (
                <tr key={submission.id}>
                  <th scope="row" className="px-4 py-3 font-medium tabular-nums">#{submission.id}</th>
                  <td className="px-4 py-3">
                    <Link className="font-semibold text-teal-800 hover:underline dark:text-teal-200" href={contestTaskPath(slug, submission.taskLabel)}>
                      {submission.taskLabel} · {submission.problemTitle}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-zinc-700">{submission.language}</td>
                  <td className="px-4 py-3"><SubmissionStatusBadge status={submission.status} /></td>
                  <td className="px-4 py-3 text-right tabular-nums">{submission.score}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{submission.status === "WJ" ? "—" : `${submission.maxTimeMs} ms`}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{submission.status === "WJ" ? "—" : `${submission.maxMemoryKb} KB`}</td>
                  <td className="px-4 py-3"><ContestTime value={submission.submittedAt} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {page > 0 || data?.hasMore ? (
        <nav aria-label="提出履歴のページ" className="flex items-center justify-center gap-3 border-t border-zinc-200 p-4 text-sm">
          <button className={contestButton} type="button" onClick={() => setPage((value) => value - 1)} disabled={page === 0}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />前へ
          </button>
          <span>{page + 1} ページ</span>
          <button className={contestButton} type="button" onClick={() => setPage((value) => value + 1)} disabled={!data?.hasMore}>
            次へ<ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      ) : null}
    </section>
  );
}
