"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ProtectedPage } from "@/components/ProtectedPage";
import { SubmissionDetail } from "@/components/SubmissionDetail";
import { canViewAllSubmissions } from "@/lib/api";

export default function AdminSubmissionDetailPage() {
  return (
    <ProtectedPage authorize={canViewAllSubmissions} loadingLabel="提出詳細の権限を確認中">
      {() => (
        <Suspense fallback={<p className="px-4 py-8 text-center text-sm text-zinc-500">読み込み中</p>}>
          <AdminSubmissionDetailContent />
        </Suspense>
      )}
    </ProtectedPage>
  );
}

function AdminSubmissionDetailContent() {
  const { id } = useParams<{ id: string }>();
  const query = useSearchParams().toString();
  const submissionId = /^[1-9]\d*$/.test(id) ? Number(id) : 0;
  return (
    <SubmissionDetail
      admin
      backHref={query ? `/admin/submissions?${query}` : "/admin/submissions"}
      id={submissionId}
      key={id}
    />
  );
}
