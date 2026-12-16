import Link from "next/link";
import type { AdminAuditLog, AuditLogTargetType } from "@/lib/api";

export const auditActionLabels = new Map([
  ["user.role.update", "ユーザー権限の変更"],
  ["user.active.update", "ユーザー利用状態の変更"],
  ["user.password.update", "パスワードの再設定"],
  ["user.delete", "ユーザーの削除"],
  ["problem.create", "問題の作成"],
  ["problem.update", "問題の編集"],
  ["problem.publish", "問題の公開"],
  ["problem.unpublish", "問題の非公開化"],
  ["problem.archive", "問題のアーカイブ"],
  ["problem.copy", "問題の複製"],
]);

const roleLabels = new Map([
  ["admin", "管理者"],
  ["judge_admin", "ジャッジ管理者"],
  ["problem_setter", "問題作成者"],
  ["user", "一般ユーザー"],
]);

const problemFieldLabels = new Map([
  ["id", "問題 ID"],
  ["title", "問題名"],
  ["slug", "スラッグ"],
  ["problem_code", "問題コード"],
  ["status", "公開状態"],
  ["time_limit_ms", "実行時間制限 (ms)"],
  ["memory_limit_kb", "メモリ制限 (KB)"],
  ["score", "配点"],
  ["test_case_count", "テストケース数"],
  ["sample_case_count", "サンプル数"],
]);

const problemStatusLabels = new Map([
  ["public", "公開中"],
  ["private", "非公開"],
  ["draft", "下書き"],
  ["archived", "アーカイブ済み"],
]);

export function auditTargetType(value: unknown): AuditLogTargetType | undefined {
  return value === "user" || value === "problem" ? value : undefined;
}

export function AuditLogTarget({ log }: { log: AdminAuditLog }) {
  const { targetType, targetId, targetLabel } = log;
  const typeLabel = targetType === "problem" ? "問題" : targetType === "user" ? "ユーザー" : "対象";
  const identity = targetId ? `${typeLabel} #${targetId}` : typeLabel;

  if (!targetLabel) return <span className="text-zinc-600">{targetId ? identity : `${identity}不明`}</span>;

  return (
    <div className="grid gap-0.5 break-words">
      {targetType === "problem" && targetId ? (
        <Link className="font-medium text-teal-700 hover:underline" href={`/admin/problems/${targetId}/edit`}>{targetLabel}</Link>
      ) : (
        <span className="font-medium text-zinc-950">{targetType === "user" ? `@${targetLabel}` : targetLabel}</span>
      )}
      <span className="text-xs text-zinc-500">{identity}</span>
    </div>
  );
}

export function AuditLogChange({ log }: { log: AdminAuditLog }) {
  const { action, oldValue, newValue } = log;
  if (!oldValue && !newValue) return "—";

  const before = parseSnapshot(oldValue);
  const after = parseSnapshot(newValue);
  if (before || after) {
    return (
      <details className="min-w-32 max-w-md">
        <summary className="cursor-pointer font-medium text-teal-700 hover:underline">変更内容を見る</summary>
        <div className="mt-2 grid gap-2 xl:grid-cols-2">
          {oldValue && <AuditSnapshot label="変更前" snapshot={before} value={oldValue} />}
          {newValue && <AuditSnapshot label="変更後" snapshot={after} value={newValue} />}
        </div>
      </details>
    );
  }

  return (
    <div className="max-w-md whitespace-pre-wrap break-words">
      {oldValue && auditValueLabel(oldValue, action)}
      {oldValue && newValue && <span className="mx-2 text-zinc-500">→</span>}
      {newValue && auditValueLabel(newValue, action)}
    </div>
  );
}

function AuditSnapshot({ label, snapshot, value }: { label: string; snapshot?: Record<string, unknown>; value: string }) {
  return (
    <div className="min-w-0 rounded-md border border-zinc-200 p-2 text-xs">
      <p className="mb-2 font-semibold text-zinc-950">{label}</p>
      {snapshot ? (
        <dl className="grid gap-1">
          {Object.entries(snapshot).map(([field, fieldValue]) => (
            <div key={field} className="break-words">
              <dt className="text-zinc-500">{problemFieldLabels.get(field) ?? field}</dt>
              <dd className="whitespace-pre-wrap text-zinc-950">{snapshotValueLabel(field, fieldValue)}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="whitespace-pre-wrap break-words">{value}</p>}
    </div>
  );
}

function parseSnapshot(value?: string): Record<string, unknown> | undefined {
  if (!value?.trimStart().startsWith("{")) return undefined;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : undefined;
  } catch {
    return undefined;
  }
}

function auditValueLabel(value: string, action: string) {
  if (action === "user.role.update") return roleLabels.get(value) ?? value;
  if (action === "user.active.update" || action === "user.delete") {
    if (value === "true") return "有効";
    if (value === "false") return "無効";
  }
  return value;
}

function snapshotValueLabel(field: string, value: unknown) {
  if (typeof value === "string") {
    return field === "status" ? problemStatusLabels.get(value) ?? value : value || "—";
  }
  return value == null ? "—" : JSON.stringify(value);
}
