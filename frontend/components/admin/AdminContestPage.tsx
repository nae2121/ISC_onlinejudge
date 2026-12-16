"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { ProtectedPage } from "@/components/ProtectedPage";
import { isAdminUser } from "@/lib/api";

export const contestPanelClass = "rounded-md border border-zinc-200 bg-white p-5 shadow-sm";
export const contestFieldClass = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-zinc-50";
export const contestSecondaryButton = "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50";
export const contestPrimaryButton = "inline-flex h-10 items-center justify-center gap-2 rounded-md bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50";

export function AdminContestPage({ title, actions, children }: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ProtectedPage authorize={isAdminUser} loadingLabel="管理者権限を確認中" unauthorizedRedirectTo="/dashboard">
      {() => (
        <main className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-semibold text-zinc-950">{title}</h1>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
          </div>
          {children}
        </main>
      )}
    </ProtectedPage>
  );
}

export function AdminContestLoading() {
  return (
    <p role="status" className={`${contestPanelClass} flex items-center justify-center gap-2 text-sm text-zinc-600`}>
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      読み込み中
    </p>
  );
}

export function AdminContestError({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
      {message}
    </p>
  );
}

export function adminContestErrorMessage(cause: unknown, fallback: string) {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}
