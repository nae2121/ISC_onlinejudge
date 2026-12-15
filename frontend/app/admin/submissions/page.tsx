"use client";

import { ArrowLeft, Loader2, RefreshCw, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useEffect, useState } from "react";
import { ProtectedPage } from "@/components/ProtectedPage";
import { SubmissionStatusBadge } from "@/components/SubmissionStatusBadge";
import {
  type AdminSubmissionFilters,
  type SubmissionHistoryPage,
  type SubmissionStatus,
  canViewAllSubmissions,
  getAdminSubmissions,
} from "@/lib/api";

const pageSize = 50;
const statuses = ["WJ", "AC", "WA", "TLE", "MLE", "RE", "CE", "OLE", "IE"] satisfies SubmissionStatus[];
const fieldClass = "mt-1 h-10 w-full rounded-md border border-zinc-300 bg-white px-3 font-normal text-zinc-950";
const linkClass = "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60";

export default function AdminSubmissionsPage() {
  return (
    <ProtectedPage authorize={canViewAllSubmissions} loadingLabel="提出一覧の権限を確認中">
      {(user) => (
        <main className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold text-zinc-950">提出一覧</h1>
            <Link className={linkClass} href={user.role === "admin" ? "/admin" : "/dashboard"}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {user.role === "admin" ? "管理ページ" : "ダッシュボード"}
            </Link>
          </div>
          <Suspense fallback={<Loading />}>
            <AdminSubmissionSearch />
          </Suspense>
        </main>
      )}
    </ProtectedPage>
  );
}

function AdminSubmissionSearch() {
  const params = useSearchParams();
  const pageParam = Number(params.get("page"));
  const validPage = Number.isSafeInteger(pageParam) && pageParam > 0 && pageParam <= Number.MAX_SAFE_INTEGER / pageSize;
  const page = validPage ? pageParam : 1;
  const filters = {
    username: params.get("username")?.trim(),
    problem: params.get("problem")?.trim(),
    status: statuses.find((status) => status === params.get("status")),
  };
  return <AdminSubmissionsContent key={submissionQuery(filters, page)} filters={filters} page={page} />;
}

function AdminSubmissionsContent({ filters, page }: { filters: AdminSubmissionFilters; page: number }) {
  const router = useRouter();
  const [data, setData] = useState<SubmissionHistoryPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const query = submissionQuery(filters, page);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError("");
    getAdminSubmissions(filters, (page - 1) * pageSize, pageSize)
      .then((result) => {
        if (!ignore) setData(result);
      })
      .catch((cause) => {
        if (!ignore) {
          setError(cause instanceof Error ? cause.message : "提出一覧を取得できませんでした");
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [filters, page, revision]);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nextQuery = submissionQuery({
      username: String(form.get("username") ?? "").trim(),
      problem: String(form.get("problem") ?? "").trim(),
      status: statuses.find((status) => status === form.get("status")),
    }, 1);
    if (query === nextQuery) {
      setRevision((value) => value + 1);
    } else {
      router.push(`/admin/submissions${nextQuery}`);
    }
  }

  return (
    <section className="overflow-hidden rounded-md border border-zinc-200 bg-white shadow-sm">
      <form className="grid items-end gap-3 border-b border-zinc-200 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_9rem_auto]" onSubmit={handleSearch}>
        <label className="text-sm font-medium text-zinc-700">
          ユーザー名
          <input className={fieldClass} name="username" defaultValue={filters.username} placeholder="ユーザー名で検索" />
        </label>
        <label className="text-sm font-medium text-zinc-700">
          問題
          <input className={fieldClass} name="problem" defaultValue={filters.problem} placeholder="問題名または slug" />
        </label>
        <label className="text-sm font-medium text-zinc-700">
          判定
          <select className={fieldClass} name="status" defaultValue={filters.status ?? ""}>
            <option value="">すべて</option>
            {statuses.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <button className="inline-flex h-10 items-center gap-2 rounded-md bg-teal-700 px-3 text-sm font-semibold text-white hover:bg-teal-800" type="submit">
            <Search className="h-4 w-4" aria-hidden="true" />
            検索
          </button>
          <button className={linkClass} disabled={loading} onClick={() => setRevision((value) => value + 1)} type="button">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            更新
          </button>
        </div>
      </form>

      {loading ? <Loading /> : error ? (
        <p className="px-4 py-5 text-sm text-rose-700" role="alert">提出一覧を取得できませんでした。{error}</p>
      ) : data?.submissions.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-zinc-50 text-zinc-600">
              <tr>
                <th className="px-4 py-3" scope="col">提出</th>
                <th className="px-4 py-3" scope="col">ユーザー</th>
                <th className="px-4 py-3" scope="col">問題</th>
                <th className="px-4 py-3" scope="col">言語</th>
                <th className="px-4 py-3" scope="col">判定</th>
                <th className="px-4 py-3" scope="col">得点</th>
                <th className="px-4 py-3" scope="col">提出日時</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data.submissions.map((submission) => (
                <tr className="hover:bg-zinc-50" key={submission.id}>
                  <td className="px-4 py-3">
                    <Link
                      aria-label={`提出 #${submission.id} の詳細`}
                      className="font-medium text-teal-700 underline-offset-2 hover:underline"
                      href={`/admin/submissions/${submission.id}${query}`}
                    >
                      #{submission.id}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-zinc-700">@{submission.username}</td>
                  <td className="px-4 py-3 font-medium">{submission.problemTitle}</td>
                  <td className="px-4 py-3 text-zinc-700">{submission.language}</td>
                  <td className="px-4 py-3"><SubmissionStatusBadge status={submission.status} /></td>
                  <td className="px-4 py-3 tabular-nums">{submission.score}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-zinc-700">
                    <time dateTime={submission.submittedAt}>{new Date(submission.submittedAt).toLocaleString("ja-JP")}</time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-zinc-500">該当する提出はありません。</p>
      )}

      {!loading && (page > 1 || (!error && data?.hasMore)) && (
        <nav aria-label="提出一覧のページ" className="flex items-center justify-center gap-3 border-t border-zinc-200 p-4 text-sm">
          {page > 1 && (
            <Link className={linkClass} href={`/admin/submissions${submissionQuery(filters, page - 1)}`}>前へ</Link>
          )}
          <span>{page} ページ</span>
          {!error && data?.hasMore && (
            <Link className={linkClass} href={`/admin/submissions${submissionQuery(filters, page + 1)}`}>次へ</Link>
          )}
        </nav>
      )}
    </section>
  );
}

function submissionQuery(filters: AdminSubmissionFilters, page: number) {
  const params = new URLSearchParams();
  if (filters.username) params.set("username", filters.username);
  if (filters.problem) params.set("problem", filters.problem);
  if (filters.status) params.set("status", filters.status);
  if (page > 1) params.set("page", String(page));
  return params.size ? `?${params}` : "";
}

function Loading() {
  return (
    <p className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-zinc-500" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      読み込み中
    </p>
  );
}
