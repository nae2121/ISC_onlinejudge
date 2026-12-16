"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import {
  ContestLoading,
  ContestNotice,
  ContestStatusBadge,
  ContestTime,
  ContestVisitorPage,
  contestErrorMessage,
  contestPanel,
  useContestData,
} from "@/components/contest/ContestPage";
import { contestPath, getContests, type ContestStatus } from "@/lib/contests";

const statusOrder: Record<ContestStatus, number> = { running: 0, upcoming: 1, ended: 2 };

export default function ContestsPage() {
  return <ContestVisitorPage>{() => <ContestList />}</ContestVisitorPage>;
}

function ContestList() {
  const { data, error, refresh } = useContestData(getContests);
  const contests = data ? [...data].sort((left, right) => {
    const statusDifference = statusOrder[left.status] - statusOrder[right.status];
    if (statusDifference !== 0) return statusDifference;
    if (left.status === "ended") return Date.parse(right.startAt) - Date.parse(left.startAt);
    return Date.parse(left.startAt) - Date.parse(right.startAt);
  }) : null;

  return (
    <main className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-6 sm:py-8">
      <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">コンテスト</h1>
      {error ? <ContestNotice message={contestErrorMessage(error)} retry={refresh} /> : null}
      {!contests && !error ? <ContestLoading /> : null}
      {contests?.length === 0 ? <ContestNotice message="公開されているコンテストはありません。" /> : null}
      {contests?.length ? (
        <ul className={`${contestPanel} divide-y divide-zinc-200 overflow-hidden`}>
          {contests.map((contest) => (
            <li key={contest.id}>
              <Link
                href={contestPath(contest.slug)}
                className="group grid gap-2 p-4 hover:bg-zinc-50 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-5 sm:px-6"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="break-words font-semibold group-hover:underline">{contest.title}</span>
                  <ContestStatusBadge status={contest.status} />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-600">
                  <ContestTime value={contest.startAt} />
                  <span aria-label="から">–</span>
                  <ContestTime value={contest.endAt} />
                </div>
                <ArrowRight className="hidden h-4 w-4 text-zinc-500 sm:block" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </main>
  );
}
