"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminContestForm } from "@/components/admin/AdminContestForm";
import {
  AdminContestError,
  AdminContestLoading,
  AdminContestPage,
  adminContestErrorMessage,
  contestPanelClass,
  contestSecondaryButton,
} from "@/components/admin/AdminContestPage";
import {
  AdminContestProblemPicker,
  AdminContestProblemRows,
  contestProblemPayload,
  moveContestProblem,
  nextContestProblemLabel,
  type ContestProblemDraft,
} from "@/components/admin/AdminContestProblemFields";
import { createAdminContest, type AdminContestInput } from "@/lib/adminContests";
import { getAdminProblems, type AdminProblem } from "@/lib/adminProblems";

export default function NewAdminContestPage() {
  return (
    <AdminContestPage title="コンテストを作成" actions={
      <Link className={contestSecondaryButton} href="/admin/contests">コンテスト一覧</Link>
    }>
      <NewAdminContestContent />
    </AdminContestPage>
  );
}

function NewAdminContestContent() {
  const router = useRouter();
  const [available, setAvailable] = useState<AdminProblem[] | null>(null);
  const [rows, setRows] = useState<ContestProblemDraft[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    getAdminProblems().then((problems) => {
      if (!ignore) setAvailable(problems);
    }).catch((cause) => {
      if (!ignore) setError(adminContestErrorMessage(cause, "問題一覧を取得できませんでした。"));
    });
    return () => { ignore = true; };
  }, []);

  async function save(input: AdminContestInput) {
    const contest = await createAdminContest(input, rows.map(contestProblemPayload));
    router.push(`/admin/contests/${contest.id}/problems`);
  }

  return (
    <AdminContestForm onSave={save}>
      <section className={`${contestPanelClass} grid gap-4`}>
        <h2 className="font-semibold text-zinc-900">問題選択</h2>
        {error ? <AdminContestError message={error} /> : !available ? <AdminContestLoading /> : (
          <AdminContestProblemPicker
            available={available.filter((problem) => !rows.some((row) => row.problem_id === problem.id))}
            onAdd={(problem) => setRows((current) => [...current, {
              id: problem.id,
              problem_id: problem.id,
              title: problem.title,
              is_public: problem.isPublic,
              label: nextContestProblemLabel(current),
              score: problem.score,
            }])}
          />
        )}
        <AdminContestProblemRows
          rows={rows}
          onChange={(id, change) => setRows((current) => current.map((row) => row.id === id ? { ...row, ...change } : row))}
          onMove={(index, offset) => setRows((current) => moveContestProblem(current, index, offset))}
          onRemove={(id) => setRows((current) => current.filter((row) => row.id !== id))}
        />
      </section>
    </AdminContestForm>
  );
}
