"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useCallback } from "react";
import {
  ContestLoading,
  ContestNotice,
  ContestSectionPage,
  contestErrorMessage,
  contestPanel,
  useContestData,
} from "@/components/contest/ContestPage";
import { contestTaskPath, getContestTasks } from "@/lib/contests";

export default function ContestTasksPage() {
  return <ContestSectionPage section="tasks">{(contest) => <ContestTasks slug={contest.slug} />}</ContestSectionPage>;
}

function ContestTasks({ slug }: { slug: string }) {
  const load = useCallback(() => getContestTasks(slug), [slug]);
  const { data: tasks, error, refresh } = useContestData(load);
  if (error) return <ContestNotice message={contestErrorMessage(error)} retry={refresh} />;
  if (!tasks) return <ContestLoading />;
  if (tasks.length === 0) return <ContestNotice message="このコンテストには問題がありません。" />;

  return (
    <section className={`${contestPanel} overflow-hidden`} aria-label="コンテスト問題一覧">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-zinc-50 text-zinc-600">
          <tr>
            <th scope="col" className="px-4 py-3 sm:px-5">番号</th>
            <th scope="col" className="py-3 pr-3">問題</th>
            <th scope="col" className="px-4 py-3 text-right sm:px-5">配点</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200">
          {tasks.map((task) => (
            <tr key={task.id}>
              <th scope="row" className="w-20 px-4 py-3 sm:px-5">
                <span className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md bg-teal-50 px-2 font-mono font-bold text-teal-900 dark:bg-teal-950 dark:text-teal-200">
                  {task.label}
                </span>
              </th>
              <td className="break-words py-3 pr-3">
                <Link href={contestTaskPath(slug, task.label)} className="inline-flex items-baseline gap-1.5 font-semibold text-teal-800 hover:underline dark:text-teal-200">
                  {task.title}
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </Link>
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums sm:px-5">{task.score}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
