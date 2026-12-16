"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import {
  AdminContestError,
  AdminContestLoading,
  AdminContestPage,
  adminContestErrorMessage,
  contestPanelClass,
  contestPrimaryButton,
  contestSecondaryButton,
} from "@/components/admin/AdminContestPage";
import {
  AdminContestProblemPicker,
  AdminContestProblemRows,
  contestProblemPayload,
  moveContestProblem,
  type ContestProblemDraft,
} from "@/components/admin/AdminContestProblemFields";
import {
  addAdminContestProblem,
  getAdminContest,
  getAdminContestProblems,
  removeAdminContestProblem,
  reorderAdminContestProblems,
  type AdminContestProblem,
} from "@/lib/adminContests";
import { getAdminProblems, type AdminProblem } from "@/lib/adminProblems";

export default function AdminContestProblemsPage() {
  const { id } = useParams<{ id: string }>();
  const contestId = Number(id);
  const validId = /^[1-9]\d*$/.test(id) && Number.isSafeInteger(contestId);

  return (
    <AdminContestPage title="コンテストの問題管理" actions={
      <>
        <Link className={contestSecondaryButton} href="/admin/contests">コンテスト一覧</Link>
        {validId && (
          <Link className={contestSecondaryButton} href={`/admin/contests/${contestId}/edit`}>コンテスト設定</Link>
        )}
      </>
    }>
      {validId ? <AdminContestProblemManager key={contestId} id={contestId} /> : (
        <AdminContestError message="コンテストが見つかりません。" />
      )}
    </AdminContestPage>
  );
}

function AdminContestProblemManager({ id }: { id: number }) {
  const [title, setTitle] = useState("");
  const [available, setAvailable] = useState<AdminProblem[]>([]);
  const [saved, setSaved] = useState<AdminContestProblem[]>([]);
  const [rows, setRows] = useState<ContestProblemDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let ignore = false;
    Promise.all([getAdminContest(id), getAdminContestProblems(id), getAdminProblems()])
      .then(([contest, problems, catalog]) => {
        if (ignore) return;
        setTitle(contest.title);
        setAvailable(catalog);
        setSaved(problems);
        setRows(problems);
      })
      .catch((cause) => {
        if (!ignore) setError(adminContestErrorMessage(cause, "コンテストの問題を取得できませんでした。"));
      })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [id]);

  async function changeProblems(action: () => Promise<void>, message: string) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await action();
      setStatus(message);
    } catch (cause) {
      setError(adminContestErrorMessage(cause, "コンテストの問題を更新できませんでした。"));
    } finally {
      setBusy(false);
    }
  }

  function add(problem: AdminProblem) {
    return changeProblems(async () => {
      const added = await addAdminContestProblem(id, { problem_id: problem.id });
      setSaved((current) => [...current, added]);
      setRows((current) => [...current, added]);
    }, "問題を追加しました。");
  }

  function remove(problemId: number) {
    return changeProblems(async () => {
      await removeAdminContestProblem(id, problemId);
      setSaved((current) => current.filter((problem) => problem.id !== problemId));
      setRows((current) => current.filter((problem) => problem.id !== problemId));
    }, "問題を削除しました。");
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return changeProblems(async () => {
      const order = rows.map((row) => {
        const existing = saved.find((problem) => problem.id === row.id);
        const fields = contestProblemPayload(row);
        return {
          id: row.id,
          label: existing?.label === row.label ? undefined : fields.label,
          score: existing?.score === row.score ? undefined : fields.score,
        };
      });
      const problems = await reorderAdminContestProblems(id, order);
      setSaved(problems);
      setRows(problems);
    }, "問題の順序と設定を保存しました。");
  }

  if (loading) return <AdminContestLoading />;
  if (!title) return <AdminContestError message={error || "コンテストが見つかりません。"} />;

  const dirty = rows.some((row, index) =>
    row.id !== saved[index]?.id || row.label !== saved[index]?.label || row.score !== saved[index]?.score
  );

  return (
    <form className="grid gap-4" onSubmit={save}>
      {error && <AdminContestError message={error} />}
      {status && (
        <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {status}
        </p>
      )}
      <fieldset className={`${contestPanelClass} grid min-w-0 gap-4`} disabled={busy}>
        <h2 className="font-semibold text-zinc-900">{title}</h2>
        <AdminContestProblemPicker available={available.filter((problem) =>
          !rows.some((row) => row.problem_id === problem.id)
        )} onAdd={add} />
        <AdminContestProblemRows
          rows={rows}
          onChange={(problemId, change) => {
            setStatus("");
            setRows((current) => current.map((row) => row.id === problemId ? { ...row, ...change } : row));
          }}
          onMove={(index, offset) => {
            setStatus("");
            setRows((current) => moveContestProblem(current, index, offset));
          }}
          onRemove={remove}
        />
        <div>
          <button type="submit" disabled={!dirty} className={contestPrimaryButton}>順序と設定を保存</button>
        </div>
      </fieldset>
    </form>
  );
}
