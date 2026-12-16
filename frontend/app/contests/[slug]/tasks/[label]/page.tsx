"use client";

import { useParams } from "next/navigation";
import { ProtectedPage } from "@/components/ProtectedPage";
import { ProblemWorkspace } from "@/components/problem/ProblemWorkspace";

export default function ContestTaskPage() {
  const { slug, label } = useParams<{ slug: string; label: string }>();

  return (
    <ProtectedPage showHeader={false}>
      {(user) => <ProblemWorkspace key={`${slug}/${label}`} contestTask={{ slug, label }} user={user} />}
    </ProtectedPage>
  );
}
