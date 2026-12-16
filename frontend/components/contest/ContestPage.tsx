"use client";

import { CalendarDays, ChevronLeft, Loader2, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Header } from "@/components/Header";
import { PublicHeader } from "@/components/PublicHeader";
import { ApiError, getMe, type CurrentUser } from "@/lib/api";
import { contestPath, getContest, type Contest, type ContestStatus } from "@/lib/contests";

export const contestPanel = "rounded-xl border border-zinc-200 bg-white shadow-sm";
export const contestButton = "inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50";
export const contestPrimary = "inline-flex h-10 items-center justify-center gap-2 rounded-md bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50";

type ContestSection = "overview" | "tasks" | "submissions" | "standings";

const sectionLinks: { section: ContestSection; suffix: string; label: string }[] = [
  { section: "overview", suffix: "", label: "概要" },
  { section: "tasks", suffix: "/tasks", label: "問題" },
  { section: "submissions", suffix: "/submissions", label: "提出履歴" },
  { section: "standings", suffix: "/standings", label: "順位表" },
];

const statusStyles: Record<ContestStatus, { label: string; color: string }> = {
  upcoming: { label: "開始前", color: "border-sky-300/40 bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200" },
  running: { label: "開催中", color: "border-emerald-300/40 bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" },
  ended: { label: "終了", color: "border-zinc-200 bg-zinc-100 text-zinc-700" },
};

export function ContestStatusBadge({ status }: { status: ContestStatus }) {
  const { label, color } = statusStyles[status];
  return <span className={`inline-flex w-fit shrink-0 items-center rounded border px-2.5 py-1 text-xs font-semibold ${color}`}>{label}</span>;
}

export function ContestTime({ value }: { value: string }) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return <span>—</span>;
  return (
    <time dateTime={value} className="whitespace-nowrap tabular-nums">
      {date.toLocaleString("ja-JP", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })}
    </time>
  );
}

export function ContestHeader({ contest, section, compact = false }: {
  contest: Contest;
  section: ContestSection;
  compact?: boolean;
}) {
  const path = contestPath(contest.slug);
  return (
    <header className={compact ? "shrink-0 border-b border-zinc-200 bg-white" : `${contestPanel} overflow-hidden`}>
      <div className={compact
        ? "flex flex-wrap items-center gap-x-3 gap-y-2 bg-zinc-900 px-4 py-2 text-white"
        : "grid gap-4 bg-gradient-to-br from-zinc-950 via-zinc-900 to-teal-950 px-5 py-5 text-white sm:px-7 sm:py-7"}>
        {compact ? null : (
          <Link href="/contests" className="inline-flex w-fit items-center gap-1 text-sm text-teal-200 hover:text-white">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />コンテスト一覧
          </Link>
        )}
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          {compact ? (
            <Link href={path} className="break-words text-sm font-semibold hover:text-teal-200">{contest.title}</Link>
          ) : (
            <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">{contest.title}</h1>
          )}
          <ContestStatusBadge status={contest.status} />
        </div>
        <p className="flex flex-wrap items-center gap-2 text-xs text-zinc-200 sm:text-sm">
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          <ContestTime value={contest.startAt} />
          <span aria-label="から">–</span>
          <ContestTime value={contest.endAt} />
        </p>
      </div>
      <nav className={`flex gap-1 overflow-x-auto px-3 ${compact ? "" : "sm:px-5"}`} aria-label="コンテスト内メニュー">
        {sectionLinks.map((item) => {
          const className = `inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm font-semibold ${compact ? "py-2" : "py-3"}`;
          if (item.section !== "overview" && !contest.canViewTasks) {
            return <span key={item.section} aria-disabled="true" className={`${className} border-transparent text-zinc-500`}><LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />{item.label}</span>;
          }
          const active = item.section === section;
          return (
            <Link
              key={item.section}
              href={`${path}${item.suffix}`}
              aria-current={active ? "page" : undefined}
              className={`${className} ${active
                ? "border-teal-600 text-teal-800 dark:text-teal-200"
                : "border-transparent text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950"}`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

export function ContestVisitorPage({ children }: { children: (user: CurrentUser | null) => ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    let ignore = false;
    getMe().then((value) => {
      if (!ignore) setUser(value);
    }).catch(() => {});
    return () => { ignore = true; };
  }, []);

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-950">
      {user ? <Header user={user} /> : <PublicHeader active="contests" />}
      {children(user)}
    </div>
  );
}

export function ContestSectionPage({ section, children }: {
  section: ContestSection;
  children: (contest: Contest, user: CurrentUser | null, refresh: () => void) => ReactNode;
}) {
  const { slug } = useParams<{ slug: string }>();
  return (
    <ContestVisitorPage>
      {(user) => <ContestSectionContent key={slug} slug={slug} section={section} user={user}>{children}</ContestSectionContent>}
    </ContestVisitorPage>
  );
}

function ContestSectionContent({ slug, section, user, children }: {
  slug: string;
  section: ContestSection;
  user: CurrentUser | null;
  children: (contest: Contest, user: CurrentUser | null, refresh: () => void) => ReactNode;
}) {
  const load = useCallback(() => getContest(slug), [slug]);
  const { data: contest, error, refresh } = useContestData(load);
  useContestPhaseRefresh(contest, refresh);

  return (
    <main className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-6 sm:py-8">
      {error ? (
        <ContestNotice message={contestErrorMessage(error)} retry={refresh} />
      ) : !contest ? (
        <ContestLoading />
      ) : (
        <>
          <ContestHeader contest={contest} section={section} />
          {section === "overview" || contest.canViewTasks
            ? children(contest, user, refresh)
            : <ContestAccessNotice contest={contest} user={user} />}
        </>
      )}
    </main>
  );
}

export function useContestPhaseRefresh(contest: Contest | null, refresh: () => void) {
  useEffect(() => {
    if (!contest || contest.status === "ended") return;
    const boundary = Date.parse(contest.status === "upcoming" ? contest.startAt : contest.endAt);
    if (!Number.isFinite(boundary)) return;
    const delay = Math.min(Math.max(boundary - Date.now() + 1000, 1000), 2_147_483_647);
    const timer = window.setTimeout(refresh, delay);
    return () => window.clearTimeout(timer);
  }, [contest, refresh]);
}

export function useContestData<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    let ignore = false;
    setData(null);
    setError(null);
    load().then((result) => {
      if (!ignore) setData(result);
    }).catch((cause: unknown) => {
      if (!ignore) setError(cause);
    });
    return () => { ignore = true; };
  }, [load, revision]);

  return { data, error, refresh };
}

export function ContestLoading() {
  return (
    <div className={`${contestPanel} flex items-center justify-center gap-2 p-6 text-sm text-zinc-600`} role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />読み込み中
    </div>
  );
}

export function ContestNotice({ message, retry, children }: { message: string; retry?: () => void; children?: ReactNode }) {
  return (
    <section className={`${contestPanel} flex flex-wrap items-center gap-3 p-5 text-sm`}>
      <p className="text-zinc-700" role={retry ? "alert" : undefined}>{message}</p>
      {retry ? <button className={contestButton} type="button" onClick={retry}>再試行</button> : null}
      {children}
    </section>
  );
}

export function contestErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return "ログインしてください。";
    if (error.status === 403) return "現在、このコンテストの情報は閲覧できません。";
    if (error.status === 404) return "コンテストまたは対象の情報が見つかりません。";
    if (error.status === 409) return "現在、このコンテストでは操作を受け付けていません。";
  }
  return "コンテストの情報を取得できませんでした。";
}

function ContestAccessNotice({ contest, user }: { contest: Contest; user: CurrentUser | null }) {
  if (contest.status === "upcoming") return <ContestNotice message="開始時刻になると参加者が閲覧できます。" />;
  if (contest.status === "ended" && !contest.allowAfterEnd) {
    return <ContestNotice message="このコンテストの閲覧期間は終了しました。" />;
  }
  if (!user) {
    return (
      <ContestNotice message="コンテストに参加するにはログインが必要です。">
        <Link href="/login" className={contestButton}>ログイン</Link>
      </ContestNotice>
    );
  }
  return (
    <ContestNotice message="このページはコンテスト参加者が閲覧できます。">
      <Link href={contestPath(contest.slug)} className={contestButton}>コンテスト概要</Link>
    </ContestNotice>
  );
}
