"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  ContestSectionPage,
  contestButton,
  contestErrorMessage,
  contestPanel,
  contestPrimary,
} from "@/components/contest/ContestPage";
import { isApprovedUser, type CurrentUser } from "@/lib/api";
import { contestPath, registerForContest, type Contest } from "@/lib/contests";

export default function ContestOverviewPage() {
  return (
    <ContestSectionPage section="overview">
      {(contest, user, refresh) => <ContestOverview contest={contest} user={user} refresh={refresh} />}
    </ContestSectionPage>
  );
}

function ContestOverview({ contest, user, refresh }: { contest: Contest; user: CurrentUser | null; refresh: () => void }) {
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState("");

  async function join() {
    setJoining(true);
    setJoinError("");
    try {
      await registerForContest(contest.slug);
      refresh();
    } catch (error) {
      setJoinError(contestErrorMessage(error));
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className={contest.description ? "grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,20rem)] lg:items-start" : undefined}>
      {contest.description ? (
        <section className={`${contestPanel} p-5 sm:p-6`}>
          <h2 className="mb-3 text-base font-semibold">コンテストについて</h2>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-zinc-700">{contest.description}</p>
        </section>
      ) : null}
      <section className={`${contestPanel} grid gap-3 p-5`} aria-label="参加登録">
        {contest.isRegistered ? (
          <>
            <p className="flex items-center gap-2 text-sm font-semibold text-teal-800 dark:text-teal-200">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />参加登録済み
            </p>
            {contest.canViewTasks ? (
              <Link className={`${contestPrimary} w-fit`} href={`${contestPath(contest.slug)}/tasks`}>問題を見る</Link>
            ) : (
              <p className="text-sm leading-6 text-zinc-600">
                {contest.status === "upcoming" ? "開始時刻になると問題を閲覧できます。" : "コンテストの閲覧期間は終了しました。"}
              </p>
            )}
          </>
        ) : contest.status === "ended" ? (
          <p className="text-sm text-zinc-600">参加受付は終了しました。</p>
        ) : !contest.isPublic ? (
          <p className="text-sm text-zinc-600">参加受付は公開後に開始します。</p>
        ) : !user ? (
          <>
            <p className="text-sm text-zinc-600">参加登録にはログインが必要です。</p>
            <Link className={`${contestButton} w-fit`} href="/login">ログイン</Link>
          </>
        ) : !isApprovedUser(user) ? (
          <p className="text-sm text-zinc-600">アカウントが有効になると参加できます。</p>
        ) : (
          <button className={`${contestPrimary} w-fit`} type="button" onClick={join} disabled={joining}>
            {joining ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {joining ? "登録中" : "コンテストに参加"}
          </button>
        )}
        {joinError ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{joinError}</p> : null}
      </section>
    </div>
  );
}
