"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminContestForm } from "@/components/admin/AdminContestForm";
import {
  AdminContestError,
  AdminContestLoading,
  AdminContestPage,
  adminContestErrorMessage,
  contestSecondaryButton,
} from "@/components/admin/AdminContestPage";
import { getAdminContest, updateAdminContest, type AdminContest } from "@/lib/adminContests";

export default function EditAdminContestPage() {
  const { id } = useParams<{ id: string }>();
  const contestId = Number(id);
  const validId = /^[1-9]\d*$/.test(id) && Number.isSafeInteger(contestId);

  return (
    <AdminContestPage title="コンテスト設定" actions={
      <>
        <Link className={contestSecondaryButton} href="/admin/contests">コンテスト一覧</Link>
        {validId && (
          <Link className={contestSecondaryButton} href={`/admin/contests/${contestId}/problems`}>問題管理</Link>
        )}
      </>
    }>
      {validId ? <EditAdminContestContent key={contestId} id={contestId} /> : (
        <AdminContestError message="コンテストが見つかりません。" />
      )}
    </AdminContestPage>
  );
}

function EditAdminContestContent({ id }: { id: number }) {
  const [contest, setContest] = useState<AdminContest | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    getAdminContest(id).then((result) => {
      if (!ignore) setContest(result);
    }).catch((cause) => {
      if (!ignore) setError(adminContestErrorMessage(cause, "コンテストを取得できませんでした。"));
    });
    return () => { ignore = true; };
  }, [id]);

  if (error) return <AdminContestError message={error} />;
  if (!contest) return <AdminContestLoading />;

  return <AdminContestForm initial={contest} onSave={async (input) => {
    setContest(await updateAdminContest(id, input));
  }} />;
}
