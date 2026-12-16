"use client";

import { ArrowLeft, Loader2, RefreshCw, Search } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useEffect, useState } from "react";
import { ProtectedPage } from "@/components/ProtectedPage";
import { getAdminAuditLogs, isAdminUser, type AdminAuditLogFilters, type AdminAuditLogPage } from "@/lib/api";
import { AuditLogChange, AuditLogTarget, auditActionLabels, auditTargetType } from "./logDisplay";

const pagePath = "/admin/audit-logs";
const pageSize = 50;
const fieldClass = "h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-950";
const controlClass = "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60";

export default function AdminAuditLogsPage() {
  return (
    <ProtectedPage authorize={isAdminUser} loadingLabel="操作ログの閲覧権限を確認中">
      {() => (
        <main className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold text-zinc-950">管理者操作ログ</h1>
            <Link className={controlClass} href="/admin">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              管理ページ
            </Link>
          </div>
          <Suspense fallback={<AuditLogsLoading />}>
            <AuditLogSearch />
          </Suspense>
        </main>
      )}
    </ProtectedPage>
  );
}

function AuditLogSearch() {
  const params = useSearchParams();
  const pageParam = Number(params.get("page"));
  const page = Number.isSafeInteger(pageParam) && pageParam > 0 && pageParam <= Number.MAX_SAFE_INTEGER / pageSize
    ? pageParam : 1;
  const filters = {
    actor: params.get("actor")?.trim(),
    action: params.get("action")?.trim(),
    targetType: auditTargetType(params.get("target_type")),
  };

  return <AuditLogList key={logQuery(filters, page)} filters={filters} page={page} />;
}

function AuditLogList({ filters, page }: { filters: AdminAuditLogFilters; page: number }) {
  const router = useRouter();
  const [data, setData] = useState<AdminAuditLogPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const { actor, action, targetType } = filters;
  const query = logQuery(filters, page);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setFailed(false);
    getAdminAuditLogs({ actor, action, targetType }, (page - 1) * pageSize, pageSize)
      .then((result) => { if (!ignore) setData(result); })
      .catch(() => { if (!ignore) setFailed(true); })
      .finally(() => { if (!ignore) setLoading(false); });

    return () => { ignore = true; };
  }, [action, actor, page, revision, targetType]);

  function refresh() {
    setRevision((value) => value + 1);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const nextQuery = logQuery({
      actor: String(form.get("actor") ?? "").trim().replace(/^@/, ""),
      action: String(form.get("action") ?? ""),
      targetType: auditTargetType(form.get("target_type")),
    }, 1);
    if (nextQuery === query) refresh();
    else router.push(`${pagePath}${nextQuery}`);
  }

  return (
    <section className="min-w-0 overflow-hidden rounded-md border border-zinc-200 bg-white shadow-sm" aria-label="管理者操作ログ一覧">
      <form className="grid items-end gap-3 border-b border-zinc-200 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_9rem_auto]" onSubmit={search}>
        <div className="grid gap-1">
          <label className="text-sm font-medium text-zinc-700" htmlFor="audit-log-actor">実行者</label>
          <input id="audit-log-actor" className={fieldClass} name="actor" defaultValue={actor} placeholder="ユーザー名" />
        </div>
        <div className="grid gap-1">
          <label className="text-sm font-medium text-zinc-700" htmlFor="audit-log-action">操作</label>
          <select id="audit-log-action" className={fieldClass} name="action" defaultValue={action ?? ""}>
            <option value="">すべて</option>
            {Array.from(auditActionLabels, ([value, label]) => <option key={value} value={value}>{label}</option>)}
            {action && !auditActionLabels.has(action) && <option value={action}>{action}</option>}
          </select>
        </div>
        <div className="grid gap-1">
          <label className="text-sm font-medium text-zinc-700" htmlFor="audit-log-target">対象の種類</label>
          <select id="audit-log-target" className={fieldClass} name="target_type" defaultValue={targetType ?? ""}>
            <option value="">すべて</option>
            <option value="user">ユーザー</option>
            <option value="problem">問題</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="inline-flex h-10 items-center gap-2 rounded-md bg-teal-700 px-3 text-sm font-semibold text-white hover:bg-teal-800" type="submit">
            <Search className="h-4 w-4" aria-hidden="true" />
            検索
          </button>
          <button className={controlClass} disabled={loading} onClick={refresh} type="button">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            更新
          </button>
        </div>
      </form>

      {loading ? <AuditLogsLoading /> : failed ? (
        <p className="px-4 py-5 text-sm text-rose-700" role="alert">管理者操作ログを取得できませんでした。</p>
      ) : data?.logs.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-zinc-50 text-zinc-600">
              <tr>
                <th className="px-4 py-3" scope="col">日時</th>
                <th className="px-4 py-3" scope="col">実行者</th>
                <th className="px-4 py-3" scope="col">操作</th>
                <th className="px-4 py-3" scope="col">対象</th>
                <th className="px-4 py-3" scope="col">変更内容</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data.logs.map((log) => (
                <tr key={log.id} className="align-top hover:bg-zinc-50">
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums text-zinc-700">
                    <time dateTime={log.createdAt}>{new Date(log.createdAt).toLocaleString("ja-JP")}</time>
                  </td>
                  <td className="px-4 py-3 text-zinc-700">
                    {log.actorUsername ? `@${log.actorUsername}` : log.actorUserId ? `ユーザー #${log.actorUserId}` : "不明"}
                  </td>
                  <td className="px-4 py-3 font-medium text-zinc-950">{auditActionLabels.get(log.action) ?? log.action}</td>
                  <td className="px-4 py-3"><AuditLogTarget log={log} /></td>
                  <td className="px-4 py-3 text-zinc-700"><AuditLogChange log={log} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-zinc-500">該当する操作ログはありません。</p>
      )}

      {!loading && (page > 1 || (!failed && data?.hasMore)) && (
        <nav aria-label="管理者操作ログのページ" className="flex items-center justify-center gap-3 border-t border-zinc-200 p-4 text-sm">
          {page > 1 && <Link className={controlClass} href={`${pagePath}${logQuery(filters, page - 1)}`}>前へ</Link>}
          <span>{page} ページ</span>
          {!failed && data?.hasMore && <Link className={controlClass} href={`${pagePath}${logQuery(filters, page + 1)}`}>次へ</Link>}
        </nav>
      )}
    </section>
  );
}

function logQuery(filters: AdminAuditLogFilters, page: number) {
  const params = new URLSearchParams();
  if (filters.actor) params.set("actor", filters.actor);
  if (filters.action) params.set("action", filters.action);
  if (filters.targetType) params.set("target_type", filters.targetType);
  if (page > 1) params.set("page", String(page));
  return params.size ? `?${params}` : "";
}

function AuditLogsLoading() {
  return (
    <p className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-zinc-500" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      読み込み中
    </p>
  );
}
