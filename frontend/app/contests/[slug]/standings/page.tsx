"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback } from "react";
import {
  ContestLoading,
  ContestNotice,
  ContestSectionPage,
  contestButton,
  contestErrorMessage,
  contestPanel,
  useContestData,
} from "@/components/contest/ContestPage";
import { contestTaskPath, getContestStandings, type Contest } from "@/lib/contests";

export default function ContestStandingsPage() {
  return (
    <ContestSectionPage section="standings">
      {(contest, user) => <ContestStandings contest={contest} viewerId={user?.id} />}
    </ContestSectionPage>
  );
}

function ContestStandings({ contest, viewerId }: { contest: Contest; viewerId?: number }) {
  const load = useCallback(() => getContestStandings(contest.slug), [contest.slug]);
  const { data, error, refresh } = useContestData(load);

  return (
    <section className={`${contestPanel} min-w-0 overflow-hidden`} aria-label="コンテスト順位表">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:px-5">
        <h2 className="text-base font-semibold">順位表</h2>
        <button type="button" className={contestButton} onClick={refresh} disabled={!data && !error}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />更新
        </button>
      </div>
      {error ? <ContestNotice message={contestErrorMessage(error)} retry={refresh} /> : null}
      {!data && !error ? <ContestLoading /> : null}
      {data?.standings.length === 0 ? <p className="p-5 text-sm text-zinc-600">順位表のデータはまだありません。</p> : null}
      {data?.standings.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="bg-zinc-50 text-zinc-600">
              <tr>
                <th scope="col" className="px-4 py-3">順位</th>
                <th scope="col" className="px-4 py-3">参加者</th>
                <th scope="col" className="px-4 py-3 text-right">得点</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">最終正解</th>
                {data.tasks.map((task) => (
                  <th key={task.id} scope="col" className="px-4 py-3 text-center">
                    <Link href={contestTaskPath(contest.slug, task.label)} className="font-mono font-semibold text-teal-800 hover:underline dark:text-teal-200">{task.label}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {data.standings.map((row) => {
                const byLabel = new Map(row.tasks.map((task) => [task.label, task]));
                return (
                  <tr key={row.userId} className={row.userId === viewerId ? "bg-teal-50/70 dark:bg-teal-950/45" : undefined}>
                    <td className="px-4 py-3 font-semibold tabular-nums">{row.rank}</td>
                    <th scope="row" className="px-4 py-3">
                      <span className="block font-medium">{row.displayName || row.username}</span>
                      {row.displayName && row.displayName !== row.username ? <span className="block text-xs font-normal text-zinc-600">@{row.username}</span> : null}
                    </th>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{row.score}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{elapsedTime(contest.startAt, row.finishedAt)}</td>
                    {data.tasks.map((task) => {
                      const result = byLabel.get(task.label);
                      return (
                        <td key={task.id} className="whitespace-nowrap px-4 py-3 text-center tabular-nums">
                          {result?.attempts ? (
                            <>
                              <span className={result.status === "AC" ? "block font-semibold text-teal-800 dark:text-teal-200" : "block"}>{result.score}</span>
                              <span className="block text-xs text-zinc-600">{result.attempts} 回</span>
                            </>
                          ) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

function elapsedTime(start: string, finished?: string) {
  if (!finished) return "—";
  const seconds = Math.floor((Date.parse(finished) - Date.parse(start)) / 1000);
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [hours, minutes, seconds % 60].map((value) => String(value).padStart(2, "0")).join(":");
}
