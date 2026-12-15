"use client";

import { CheckCircle2, ChevronLeft, ChevronRight, Gauge, Loader2, Mail, Trophy } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, type FormEvent, useEffect, useState } from "react";
import { ProtectedPage } from "@/components/ProtectedPage";
import { SubmissionStatusBadge } from "@/components/SubmissionStatusBadge";
import type { CurrentUser, SubmissionHistoryEntry } from "@/lib/api";
import { getMySubmissions, getProfile, updateSubmissionSharing } from "@/lib/api";

const SUBMISSIONS_PER_PAGE = 20;

export default function ProfilePage() {
  return <ProtectedPage>{(user) => <ProfileContent user={user} />}</ProtectedPage>;
}

function ProfileContent({ user }: { user: CurrentUser }) {
  const [profile, setProfile] = useState<CurrentUser>(user);

  useEffect(() => {
    let ignore = false;
    getProfile().then((nextProfile) => {
      if (!ignore && nextProfile) setProfile(nextProfile);
    }).catch(() => {
      // The authenticated user already provides the profile information.
    });
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <main className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-6">
      <section className="rounded-md border border-zinc-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm text-zinc-500">@{profile.username}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-normal text-zinc-950">
              {profile.displayName}
            </h1>
          </div>
          <div className="grid gap-2 text-sm text-zinc-600 sm:grid-cols-2 lg:grid-cols-4">
            <span className="inline-flex items-center gap-2">
              <Mail className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              {profile.email}
            </span>
            <span className="inline-flex items-center gap-2">
              <Gauge className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              {profile.rating}
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              {profile.solvedCount} solved
            </span>
            <span className="inline-flex items-center gap-2">
              <Trophy className="h-4 w-4 text-zinc-400" aria-hidden="true" />
              {profile.points} pts
            </span>
          </div>
        </div>
      </section>

      <SubmissionSharingSettings initialSharing={user.shareSubmissions} />

      <Suspense>
        <SubmissionHistory total={profile.submissionsCount} />
      </Suspense>
    </main>
  );
}

function SubmissionSharingSettings({ initialSharing }: { initialSharing: boolean }) {
  const [saved, setSaved] = useState(initialSharing);
  const [draft, setDraft] = useState(initialSharing);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("saving");
    try {
      const sharing = await updateSubmissionSharing(draft);
      setSaved(sharing);
      setDraft(sharing);
      setStatus("saved");
    } catch {
      setStatus("failed");
    }
  }

  const saving = status === "saving";

  return (
    <section className="rounded-md border border-zinc-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold text-zinc-950">提出コードの公開設定</h2>
      <form className="mt-3 grid gap-3" onSubmit={save}>
        <label className="flex w-fit items-center gap-2 text-sm font-medium text-zinc-950">
          <input
            aria-describedby="submission-sharing-scope"
            checked={draft}
            className="h-4 w-4 accent-teal-700"
            disabled={saving}
            onChange={(event) => {
              setDraft(event.target.checked);
              if (status === "saved") setStatus("idle");
            }}
            type="checkbox"
          />
          他のユーザーに提出コードを公開する
        </label>
        <p className="text-sm text-zinc-600" id="submission-sharing-scope">
          オンにすると、ログイン済みのユーザーが公開中の問題への過去と今後の提出コードを閲覧できます。
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            className="inline-flex h-9 items-center gap-2 rounded-md bg-teal-700 px-3 text-sm font-semibold text-white enabled:hover:bg-teal-800 disabled:opacity-50"
            disabled={saving || (draft === saved && status !== "failed")}
            type="submit"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving ? "保存中" : "公開設定を保存"}
          </button>
          {status === "saved" && (
            <p className="text-sm text-zinc-600" role="status">
              {saved ? "提出コードを公開しました。" : "提出コードを非公開にしました。"}
            </p>
          )}
          {status === "failed" && (
            <p className="text-sm text-rose-700" role="alert">公開設定を保存できませんでした。再試行してください。</p>
          )}
        </div>
      </form>
    </section>
  );
}

function SubmissionHistory({ total }: { total: number }) {
  const router = useRouter();
  const params = useSearchParams();
  const requestedPage = Number(params.get("page") ?? 1);
  const validPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 &&
    requestedPage <= Number.MAX_SAFE_INTEGER / SUBMISSIONS_PER_PAGE;
  const page = validPage ? requestedPage : 1;
  const [submissions, setSubmissions] = useState<SubmissionHistoryEntry[]>([]);
  const [request, setRequest] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setFailed(false);
    getMySubmissions(SUBMISSIONS_PER_PAGE + 1, (page - 1) * SUBMISSIONS_PER_PAGE)
      .then((entries) => {
        if (!ignore) setSubmissions(entries);
      })
      .catch(() => {
        if (!ignore) setFailed(true);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [page, request]);

  const entries = submissions.slice(0, SUBMISSIONS_PER_PAGE);
  const hasMore = submissions.length > SUBMISSIONS_PER_PAGE;
  const pageButtonClass = "inline-flex h-9 items-center gap-1 rounded-md border border-zinc-200 px-3 text-sm font-medium text-zinc-700 enabled:hover:bg-zinc-50 disabled:opacity-40";

  function goToPage(nextPage: number) {
    router.push(`/profile?page=${nextPage}#submission-history`, { scroll: false });
  }

  return (
    <section className="min-w-0 scroll-mt-20 rounded-md border border-zinc-200 bg-white p-4 shadow-sm" id="submission-history">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-zinc-950">提出履歴</h2>
        <span className="text-sm text-zinc-500">{total.toLocaleString("ja-JP")} 件</span>
      </div>
      {loading ? (
        <p className="flex items-center gap-2 py-3 text-sm text-zinc-600" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          提出履歴を読み込み中
        </p>
      ) : failed ? (
        <div className="flex flex-wrap items-center gap-3 py-3 text-sm text-rose-700">
          <p role="alert">提出履歴を取得できませんでした。</p>
          <button className="font-medium hover:underline" type="button" onClick={() => setRequest((value) => value + 1)}>
            再試行
          </button>
        </div>
      ) : entries.length === 0 ? (
        <p className="py-3 text-sm text-zinc-600">このページに提出はありません。</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs text-zinc-500">
                <th className="py-2 pr-3 font-medium" scope="col">問題</th>
                <th className="py-2 pr-3 font-medium" scope="col">言語</th>
                <th className="py-2 pr-3 font-medium" scope="col">判定</th>
                <th className="py-2 pr-3 font-medium" scope="col">得点</th>
                <th className="py-2 pr-3 font-medium" scope="col">提出日時</th>
                <th className="py-2 font-medium" scope="col">詳細</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {entries.map((submission) => (
                <tr key={submission.id}>
                  <td className="py-3 pr-3 font-medium text-zinc-950">
                    {submission.problemPublic ? (
                      <Link className="hover:text-teal-700 hover:underline" href={`/problems/${encodeURIComponent(submission.problemSlug)}`}>
                        {submission.problemTitle}
                      </Link>
                    ) : submission.problemTitle}
                  </td>
                  <td className="py-3 pr-3 text-zinc-600">{submission.language}</td>
                  <td className="py-3 pr-3"><SubmissionStatusBadge status={submission.status} /></td>
                  <td className="py-3 pr-3 text-zinc-600">{submission.score}</td>
                  <td className="whitespace-nowrap py-3 pr-3 text-zinc-500">
                    {new Date(submission.submittedAt).toLocaleString("ja-JP")}
                  </td>
                  <td className="py-3">
                    <Link
                      aria-label={`提出 #${submission.id} の詳細を表示`}
                      className="whitespace-nowrap font-medium text-teal-700 hover:underline"
                      href={page === 1 ? `/submissions/${submission.id}` : `/submissions/${submission.id}?page=${page}`}
                    >
                      詳細を見る
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(page > 1 || hasMore) && (
        <nav aria-label="提出履歴のページ" className="mt-4 flex items-center justify-end gap-3">
          <button className={pageButtonClass} disabled={loading || page === 1} type="button" onClick={() => goToPage(page - 1)}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            前へ
          </button>
          <span className="text-sm text-zinc-500">{page} ページ</span>
          <button className={pageButtonClass} disabled={loading || failed || !hasMore} type="button" onClick={() => goToPage(page + 1)}>
            次へ
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </nav>
      )}
    </section>
  );
}
