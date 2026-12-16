import {
  apiRequest,
  normalizeProblem,
  normalizeSubmission,
  type Problem,
  type Submission,
  type SubmissionStatus,
} from "@/lib/api";

export type ContestStatus = "upcoming" | "running" | "ended";

export type Contest = {
  id: number;
  slug: string;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  isPublic: boolean;
  allowAfterEnd: boolean;
  status: ContestStatus;
  isRegistered: boolean;
  canViewTasks: boolean;
  canSubmit: boolean;
};

type ContestResponse = {
  id: number;
  slug: string;
  title: string;
  description: string;
  start_at: string;
  end_at: string;
  is_public: boolean;
  allow_after_end: boolean;
  status: ContestStatus;
  is_registered: boolean;
  can_view_tasks: boolean;
  can_submit: boolean;
};

export type ContestTask = {
  id: number;
  problemId: number;
  label: string;
  orderIndex: number;
  score: number;
  title: string;
};

type ContestTaskResponse = {
  id: number;
  problem_id: number;
  label: string;
  order_index: number;
  score: number;
  title: string;
};

export type ContestTaskDetail = {
  contest: Contest;
  task: ContestTask;
  problem: Problem;
};

export type ContestSubmission = Submission & {
  contestId: number;
  contestProblemId: number;
  taskLabel: string;
};

export type ContestSubmissionPage = {
  submissions: ContestSubmission[];
  hasMore: boolean;
};

type ContestSubmissionResponse = {
  contest_id: number;
  contest_problem_id: number;
  task_label: string;
};

type ContestStandingTask = {
  label: string;
  score: number;
  attempts: number;
  status?: SubmissionStatus;
};

export type ContestStanding = {
  rank: number;
  userId: number;
  username: string;
  displayName: string;
  score: number;
  finishedAt?: string;
  tasks: ContestStandingTask[];
};

type ContestStandingResponse = {
  rank: number;
  user_id: number;
  username: string;
  display_name: string;
  score: number;
  finished_at?: string;
  tasks: ContestStandingTask[];
};

export function contestPath(slug: string) {
  return `/contests/${encodeURIComponent(slug)}`;
}

export function contestTaskPath(slug: string, label: string) {
  return `${contestPath(slug)}/tasks/${encodeURIComponent(label)}`;
}

export async function getContests(): Promise<Contest[]> {
  const { contests } = await apiRequest<{ contests: ContestResponse[] }>("/api/contests");
  return contests.map(normalizeContest);
}

export async function getContest(slug: string): Promise<Contest> {
  const contest = await apiRequest<ContestResponse>(`/api${contestPath(slug)}`);
  return normalizeContest(contest);
}

export async function registerForContest(slug: string): Promise<Contest> {
  const contest = await apiRequest<ContestResponse>(`/api${contestPath(slug)}/register`, { method: "POST" });
  return normalizeContest(contest);
}

export async function getContestTasks(slug: string): Promise<ContestTask[]> {
  const { tasks } = await apiRequest<{ tasks: ContestTaskResponse[] }>(`/api${contestPath(slug)}/tasks`);
  return tasks.map(normalizeContestTask);
}

export async function getContestTask(slug: string, label: string): Promise<ContestTaskDetail> {
  const data = await apiRequest<{
    contest: ContestResponse;
    task: ContestTaskResponse;
    problem: unknown;
    test_cases: unknown[];
  }>(`/api${contestTaskPath(slug, label)}`);
  const task = normalizeContestTask(data.task);
  return {
    contest: normalizeContest(data.contest),
    task,
    problem: { ...normalizeProblem(data), score: task.score, solved: false, acceptedCount: 0, submissionCount: 0 },
  };
}

export async function submitContestTask(
  slug: string,
  label: string,
  input: { languageId: number; sourceCode: string }
): Promise<ContestSubmission> {
  const submission = await apiRequest<ContestSubmissionResponse>(`/api${contestTaskPath(slug, label)}/submissions`, {
    method: "POST",
    body: JSON.stringify({ language_id: input.languageId, source_code: input.sourceCode }),
  });
  return normalizeContestSubmission(submission);
}

export async function getContestSubmission(slug: string, id: number): Promise<ContestSubmission> {
  const submission = await apiRequest<ContestSubmissionResponse>(`/api${contestPath(slug)}/submissions/${id}`);
  return normalizeContestSubmission(submission);
}

export async function getContestSubmissions(slug: string, limit = 20, offset = 0, label?: string): Promise<ContestSubmissionPage> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (label) query.set("label", label);
  const data = await apiRequest<{ submissions: ContestSubmissionResponse[]; has_more: boolean }>(
    `/api${contestPath(slug)}/submissions?${query}`
  );
  return { submissions: data.submissions.map(normalizeContestSubmission), hasMore: data.has_more };
}

export async function getContestStandings(slug: string): Promise<{ tasks: ContestTask[]; standings: ContestStanding[] }> {
  const { tasks, standings } = await apiRequest<{ tasks: ContestTaskResponse[]; standings: ContestStandingResponse[] }>(
    `/api${contestPath(slug)}/standings`
  );
  return {
    tasks: tasks.map(normalizeContestTask),
    standings: standings.map((row) => ({
      rank: row.rank,
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      score: row.score,
      finishedAt: row.finished_at,
      tasks: row.tasks,
    })),
  };
}

function normalizeContest(contest: ContestResponse): Contest {
  return {
    id: contest.id,
    slug: contest.slug,
    title: contest.title,
    description: contest.description,
    startAt: contest.start_at,
    endAt: contest.end_at,
    isPublic: contest.is_public,
    allowAfterEnd: contest.allow_after_end,
    status: contest.status,
    isRegistered: contest.is_registered,
    canViewTasks: contest.can_view_tasks,
    canSubmit: contest.can_submit,
  };
}

function normalizeContestTask(task: ContestTaskResponse): ContestTask {
  return {
    id: task.id,
    problemId: task.problem_id,
    label: task.label,
    orderIndex: task.order_index,
    score: task.score,
    title: task.title,
  };
}

function normalizeContestSubmission(submission: ContestSubmissionResponse): ContestSubmission {
  return {
    ...normalizeSubmission(submission),
    contestId: submission.contest_id,
    contestProblemId: submission.contest_problem_id,
    taskLabel: submission.task_label,
  };
}
