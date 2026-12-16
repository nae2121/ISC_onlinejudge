"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AdminContestError,
  AdminContestLoading,
  AdminContestPage,
  adminContestErrorMessage,
  contestPrimaryButton,
  contestSecondaryButton,
} from "@/components/admin/AdminContestPage";
import { getAdminContests, type AdminContest } from "@/lib/adminContests";

const dateFormatter = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short" });

export default function AdminContestsPage() {
  return (
    <AdminContestPage title="コンテスト管理" actions={
      <>
        <Link className={contestSecondaryButton} href="/admin">管理ページ</Link>
        <Link className={contestPrimaryButton} href="/admin/contests/new">
          <Plus className="h-4 w-4" aria-hidden="true" /> 新規作成
        </Link>
      </>
    }>
      <ContestList />
    </AdminContestPage>
  );
}

function ContestList() {
  const [contests, setContests] = useState<AdminContest[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    getAdminContests().then((result) => {
      if (!ignore) setContests(result);
    }).catch((cause) => {
      if (!ignore) setError(adminContestErrorMessage(cause, "コンテスト一覧を取得できませんでした。"));
    });
    return () => { ignore = true; };
  }, []);

  if (error) return <AdminContestError message={error} />;
  if (!contests) return <AdminContestLoading />;
  if (!contests.length) {
    return <p className="rounded-md border border-zinc-200 bg-white p-5 text-sm text-zinc-500">コンテストはまだありません。</p>;
  }

  return (
    <section className="min-w-0 overflow-x-auto rounded-md border border-zinc-200 bg-white shadow-sm" aria-label="コンテスト一覧">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="bg-zinc-50 text-zinc-600">
          <tr>
            <th className="px-4 py-3" scope="col">コンテスト</th>
            <th className="px-4 py-3" scope="col">開催期間</th>
            <th className="px-4 py-3" scope="col">公開状態</th>
            <th className="px-4 py-3" scope="col">操作</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200">
          {contests.map((contest) => (
            <tr key={contest.id}>
              <td className="px-4 py-3">
                <div className="font-semibold text-zinc-900">{contest.title}</div>
                <div className="text-xs text-zinc-500">{contest.slug}</div>
              </td>
              <td className="px-4 py-3 text-zinc-700">
                <time dateTime={contest.start_at}>{dateFormatter.format(new Date(contest.start_at))}</time>
                <span className="mx-1">～</span>
                <time dateTime={contest.end_at}>{dateFormatter.format(new Date(contest.end_at))}</time>
              </td>
              <td className="px-4 py-3">
                <span className={contest.is_public ? "text-emerald-700" : "text-zinc-600"}>
                  {contest.is_public ? "公開" : "非公開"}
                </span>
              </td>
              <td className="px-4 py-3">
                <div className="flex flex-wrap gap-2">
                  <Link className={contestSecondaryButton} href={`/admin/contests/${contest.id}/edit`}>設定</Link>
                  <Link className={contestSecondaryButton} href={`/admin/contests/${contest.id}/problems`}>問題管理</Link>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
