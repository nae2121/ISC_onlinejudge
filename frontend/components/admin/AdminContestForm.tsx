"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import type { AdminContest, AdminContestInput } from "@/lib/adminContests";
import {
  AdminContestError,
  adminContestErrorMessage,
  contestFieldClass,
  contestPanelClass,
  contestPrimaryButton,
} from "./AdminContestPage";

export function AdminContestForm({ initial, onSave, children }: {
  initial?: AdminContest;
  onSave: (input: AdminContestInput) => Promise<void>;
  children?: ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const originalStart = localDateTime(initial?.start_at);
  const originalEnd = localDateTime(initial?.end_at);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const startValue = String(form.get("start_at") ?? "");
    const endValue = String(form.get("end_at") ?? "");
    const start = new Date(startValue === originalStart && initial ? initial.start_at : startValue);
    const end = new Date(endValue === originalEnd && initial ? initial.end_at : endValue);
    setError("");
    setSuccess(false);

    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      setError("開始時刻と開始時刻より後の終了時刻を指定してください。");
      return;
    }

    setSaving(true);
    try {
      await onSave({
        title: String(form.get("title") ?? "").trim(),
        slug: String(form.get("slug") ?? "").trim(),
        description: String(form.get("description") ?? "").trim(),
        start_at: start.toISOString(),
        end_at: end.toISOString(),
        is_public: form.has("is_public"),
        allow_after_end: form.has("allow_after_end"),
      });
      setSuccess(true);
    } catch (cause) {
      setError(adminContestErrorMessage(cause, "コンテストを保存できませんでした。"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="grid gap-6" onSubmit={submit}>
      {error && <AdminContestError message={error} />}
      {success && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">保存しました。</p>}
      <fieldset disabled={saving} className="grid min-w-0 gap-6">
        <section className={`${contestPanelClass} grid gap-4 sm:grid-cols-2`}>
          <label className="grid gap-1 text-sm font-medium text-zinc-700">
            タイトル
            <input className={contestFieldClass} name="title" defaultValue={initial?.title} required />
          </label>
          <label className="grid gap-1 text-sm font-medium text-zinc-700">
            slug
            <input className={contestFieldClass} name="slug" defaultValue={initial?.slug} required />
          </label>
          <label className="grid gap-1 text-sm font-medium text-zinc-700 sm:col-span-2">
            説明
            <textarea className={contestFieldClass} name="description" defaultValue={initial?.description} rows={4} />
          </label>
          <label className="grid gap-1 text-sm font-medium text-zinc-700">
            開始時刻
            <input className={contestFieldClass} name="start_at" type="datetime-local" step={1} defaultValue={originalStart} required />
          </label>
          <label className="grid gap-1 text-sm font-medium text-zinc-700">
            終了時刻
            <input className={contestFieldClass} name="end_at" type="datetime-local" step={1} defaultValue={originalEnd} required />
          </label>
          <div className="grid gap-3 text-sm text-zinc-700 sm:col-span-2">
            <p className="text-zinc-500">時刻はこの端末のタイムゾーンで入力してください。</p>
            <label className="flex items-center gap-2 font-medium">
              <input className="h-4 w-4 accent-teal-700" name="is_public" type="checkbox" defaultChecked={initial?.is_public} />
              コンテストを公開する
            </label>
            <label className="flex items-center gap-2 font-medium">
              <input className="h-4 w-4 accent-teal-700" name="allow_after_end" type="checkbox" defaultChecked={initial?.allow_after_end} />
              終了後も参加者に問題・提出履歴・順位表の閲覧を許可する
            </label>
          </div>
        </section>
        {children}
        <div>
          <button className={contestPrimaryButton} type="submit">
            {saving ? "保存中…" : initial ? "保存する" : "作成する"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function localDateTime(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  const localTime = date.getTime() - date.getTimezoneOffset() * 60_000;
  return new Date(localTime).toISOString().slice(0, 19);
}
