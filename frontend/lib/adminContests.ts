import { apiRequest } from "@/lib/api";

export type AdminContest = {
  id: number;
  title: string;
  slug: string;
  description: string;
  start_at: string;
  end_at: string;
  is_public: boolean;
  allow_after_end: boolean;
  created_at: string;
  updated_at: string;
};

export type AdminContestInput = Omit<AdminContest, "id" | "created_at" | "updated_at">;

export type AdminContestProblem = {
  id: number;
  contest_id: number;
  problem_id: number;
  label: string;
  order_index: number;
  score: number;
  title: string;
  slug: string;
  is_public: boolean;
};

export type AdminContestProblemInput = {
  problem_id: number;
  label?: string;
  score?: number;
};

type ContestProblemOrder = {
  id: number;
  label?: string;
  score?: number;
};

const adminContestsPath = "/api/admin/contests";

export async function getAdminContests() {
  const { contests } = await apiRequest<{ contests: AdminContest[] }>(adminContestsPath);
  return contests;
}

export function getAdminContest(id: number) {
  return apiRequest<AdminContest>(`${adminContestsPath}/${id}`);
}

export function createAdminContest(input: AdminContestInput, problems: AdminContestProblemInput[]) {
  return apiRequest<AdminContest>(adminContestsPath, {
    method: "POST",
    body: JSON.stringify({ ...input, problems }),
  });
}

export function updateAdminContest(id: number, input: AdminContestInput) {
  return apiRequest<AdminContest>(`${adminContestsPath}/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function getAdminContestProblems(id: number) {
  const { problems } = await apiRequest<{ problems: AdminContestProblem[] }>(`${adminContestsPath}/${id}/problems`);
  return problems;
}

export function addAdminContestProblem(id: number, input: AdminContestProblemInput) {
  return apiRequest<AdminContestProblem>(`${adminContestsPath}/${id}/problems`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function removeAdminContestProblem(id: number, contestProblemId: number) {
  return apiRequest<void>(`${adminContestsPath}/${id}/problems/${contestProblemId}`, { method: "DELETE" });
}

export async function reorderAdminContestProblems(id: number, order: ContestProblemOrder[]) {
  const { problems } = await apiRequest<{ problems: AdminContestProblem[] }>(`${adminContestsPath}/${id}/problems/reorder`, {
    method: "PATCH",
    body: JSON.stringify({ problems: order }),
  });
  return problems;
}
