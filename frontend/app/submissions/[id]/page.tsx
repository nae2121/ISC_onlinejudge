"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ProtectedPage } from "@/components/ProtectedPage";
import { SubmissionDetail } from "@/components/SubmissionDetail";

export default function SubmissionPage() {
  return (
    <ProtectedPage>
      {() => (
        <Suspense>
          <SubmissionContent />
        </Suspense>
      )}
    </ProtectedPage>
  );
}

function SubmissionContent() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const page = Number(params.get("page"));
  const listPage = Number(params.get("listPage") ?? params.get("sharedPage"));
  const backHref = Number.isSafeInteger(page) && page > 1 ? `/profile?page=${page}#submission-history` : undefined;
  const submissionId = /^[1-9]\d*$/.test(id) ? Number(id) : 0;

  return <SubmissionDetail id={submissionId} backHref={backHref} listPage={listPage} key={id} />;
}
