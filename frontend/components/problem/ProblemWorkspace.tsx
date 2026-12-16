"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Group as PanelGroup,
  Panel,
  Separator as PanelResizeHandle,
} from "react-resizable-panels";
import { EditorPanel, cppInitialCode } from "@/components/problem/EditorPanel";
import { IOPanel } from "@/components/problem/IOPanel";
import { ProblemHeader } from "@/components/problem/ProblemHeader";
import { ProblemPanel } from "@/components/problem/ProblemPanel";
import { ContestHeader, useContestPhaseRefresh } from "@/components/contest/ContestPage";
import type { JudgeSettings } from "@/components/types";
import type { CurrentUser, Problem, Submission } from "@/lib/api";
import { ApiError, contestTaskRedirect, getProblem, getSolvedProblems, getSubmission, submitProblem } from "@/lib/api";
import { contestPath, getContestSubmission, getContestTask, submitContestTask, type Contest } from "@/lib/contests";
import { canRetryJudge0Poll, isJudge0ResultComplete } from "@/lib/judge0";
import type { JudgeStatus, RunResult, SubmitResult } from "@/types/submission";

const DEFAULT_CUSTOM_INPUT = "5\n-2 1 -3 4 -1";
const JUDGE_SETTINGS_KEY = "judge0_settings_v1";
const POLL_INTERVAL_MS = 1000;
const POLL_MAX_ATTEMPTS = 120;
const RUN_TIMEOUT_MS = POLL_INTERVAL_MS * POLL_MAX_ATTEMPTS;
const RUN_TIMEOUT_MESSAGE = "実行結果の取得がタイムアウトしました。";
const REQUIRED_RESULT_FIELDS = [
  "stdout",
  "stderr",
  "compile_output",
  "status",
  "time",
  "memory",
  "message",
];
const DEFAULT_RESULT_FIELDS = REQUIRED_RESULT_FIELDS.join(",");
const DEFAULT_JUDGE_SETTINGS: JudgeSettings = {
  authnHeader: "X-Auth-Token",
  authnToken: "",
  base64: false,
  fields: DEFAULT_RESULT_FIELDS,
  wait: false,
};

type ProblemWorkspaceProps = {
  user: CurrentUser;
} & (
  | { slug: string; contestTask?: never }
  | { slug?: never; contestTask: { slug: string; label: string } }
);

export function ProblemWorkspace({ slug, user, contestTask }: ProblemWorkspaceProps) {
  const router = useRouter();
  const contestSlug = contestTask?.slug;
  const taskLabel = contestTask?.label;
  const [problem, setProblem] = useState<Problem | null>(null);
  const [contest, setContest] = useState<Contest | null>(null);
  const [contestRevision, setContestRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [code, setCode] = useState(cppInitialCode);
  const [languageId, setLanguageId] = useState(54);
  const [activeTab, setActiveTab] = useState<"tests" | "custom">("tests");
  const [customInput, setCustomInput] = useState(DEFAULT_CUSTOM_INPUT);
  const [selectedSampleIndex, setSelectedSampleIndex] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [judgeSettings, setJudgeSettings] = useState<JudgeSettings>(DEFAULT_JUDGE_SETTINGS);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);
  const runningRef = useRef(false);

  const samples = problem?.samples ?? [];
  const selectedSample = samples[selectedSampleIndex];
  const refreshContest = useCallback(() => setContestRevision((revision) => revision + 1), []);
  useContestPhaseRefresh(contest, refreshContest);

  useEffect(() => {
    setJudgeSettings(readJson<JudgeSettings>(JUDGE_SETTINGS_KEY, DEFAULT_JUDGE_SETTINGS));
  }, []);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setLoadError("");

    async function load() {
      let redirecting = false;
      try {
        let nextProblem: Problem | null;
        if (contestSlug && taskLabel) {
          const detail = await getContestTask(contestSlug, taskLabel);
          if (ignore) return;
          setContest(detail.contest);
          nextProblem = detail.problem;
        } else {
          nextProblem = await getProblem(slug ?? "");
          if (nextProblem) {
            const { id, slug: problemSlug } = nextProblem;
            const solved = await getSolvedProblems(user.username).catch(() => []);
            nextProblem = {
              ...nextProblem,
              solved: solved.some((entry) => entry.slug === problemSlug || entry.id === id),
            };
          }
        }
        if (ignore) return;
        setProblem(nextProblem);
        if (nextProblem?.samples[0]?.input) {
          setCustomInput(nextProblem.samples[0].input);
        }
      } catch (error) {
        if (ignore) return;
        const destination = contestTaskRedirect(error);
        if (destination) {
          redirecting = true;
          router.replace(destination);
          return;
        }
        if (contestSlug) {
          setContest(null);
          setProblem(null);
        }
        if (contestSlug && error instanceof ApiError && error.status === 403) {
          setLoadError("参加登録とコンテストの開催時間を確認してください。");
        } else {
          setLoadError(error instanceof Error ? error.message : "問題を取得できませんでした。");
        }
      } finally {
        if (!ignore && !redirecting) setLoading(false);
      }
    }

    void load();
    return () => {
      ignore = true;
    };
  }, [contestRevision, contestSlug, router, slug, taskLabel, user.username]);

  const runInput = useMemo(
    () => (activeTab === "tests" ? selectedSample?.input ?? customInput : customInput),
    [activeTab, customInput, selectedSample]
  );

  const runCode = useCallback(
    async (input: string, expectedOutput?: string) => {
      if (runningRef.current) return;
      runningRef.current = true;
      setIsRunning(true);
      setRunResult({ status: "WJ", stdout: "" });
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), RUN_TIMEOUT_MS);

      try {
        const result = await submitAndPollRun({
          code,
          expectedOutput,
          input,
          judgeSettings,
          languageId,
          signal: controller.signal,
        });
        setRunResult(result);
      } catch (error) {
        setRunResult({
          status: "IE",
          stdout: "",
          stderr: controller.signal.aborted
            ? RUN_TIMEOUT_MESSAGE
            : error instanceof Error ? error.message : String(error),
        });
      } finally {
        window.clearTimeout(timeoutId);
        runningRef.current = false;
        setIsRunning(false);
      }
    },
    [code, judgeSettings, languageId]
  );

  const handleSubmit = useCallback(async () => {
    if (!problem || loading || (contestSlug && !contest?.canSubmit)) return;
    setIsSubmitting(true);
    setSubmitResult(null);

    try {
      let submission = contestSlug && taskLabel
        ? await submitContestTask(contestSlug, taskLabel, { languageId, sourceCode: code })
        : await submitProblem({
            languageId,
            problemId: problem.id || undefined,
            problemSlug: problem.slug,
            sourceCode: code,
          });
      const alreadySolved = !contestSlug && !!problem.solved;
      const contestHref = contestSlug ? `${contestPath(contestSlug)}/submissions` : undefined;

      setSubmitResult({
        alreadySolved,
        contestHref,
        score: 0,
        scoreAdded: false,
        status: submissionStatusToJudgeStatus(submission),
        submissionId: submission.id,
      });
      setRunResult(submissionToRunResult(submission));

      for (
        let attempt = 0;
        attempt < POLL_MAX_ATTEMPTS && submission.status === "WJ";
        attempt += 1
      ) {
        await sleep(POLL_INTERVAL_MS);
        submission = contestSlug
          ? await getContestSubmission(contestSlug, submission.id)
          : await getSubmission(submission.id);
        setSubmitResult((current) =>
          current
            ? {
                ...current,
                status: submissionStatusToJudgeStatus(submission),
              }
            : current
        );
        setRunResult(submissionToRunResult(submission));
      }

      const status = submissionStatusToJudgeStatus(submission);
      const scoreAdded = status === "AC" && !contestSlug && !alreadySolved;

      if (status === "AC" && !contestSlug) {
        setProblem({ ...problem, solved: true });
      }

      setSubmitResult({
        alreadySolved,
        contestHref,
        score: status === "AC" ? problem.score : 0,
        scoreAdded,
        status,
        submissionId: submission.id,
      });
      setRunResult({
        status,
        stdout: "",
        stderr: submission.errorMessage,
        timeMs: submission.maxTimeMs || undefined,
        memoryKb: submission.maxMemoryKb || undefined,
      });
    } catch (error) {
      const destination = contestTaskRedirect(error);
      if (destination) {
        router.replace(destination);
        return;
      }
      setSubmitResult({
        alreadySolved: false,
        score: 0,
        scoreAdded: false,
        status: "IE",
        submissionId: 0,
      });
      setRunResult({
        status: "IE",
        stdout: "",
        stderr: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setIsSubmitting(false);
    }
  }, [code, contest?.canSubmit, contestSlug, languageId, loading, problem, router, taskLabel]);

  if (contestSlug && (!contest || !problem)) {
    return (
      <main className="mx-auto grid w-full max-w-5xl gap-4 px-4 py-8">
        <Link className="w-fit text-sm font-semibold text-teal-700 hover:underline" href={contestPath(contestSlug)}>
          コンテストに戻る
        </Link>
        <p className="rounded-md border border-zinc-200 bg-white p-5 text-sm text-zinc-700"
          role={loading ? "status" : "alert"}>
          {loading ? "コンテスト問題を読み込み中…" : loadError || "コンテスト問題を表示できません。"}
        </p>
      </main>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-zinc-50 text-zinc-950 dark:bg-[#0d1117] dark:text-[#e6edf3]">
      {contest ? <ContestHeader contest={contest} section="tasks" compact /> : <ProblemHeader problem={problem} user={user} />}

      <PanelGroup
        className="min-h-0 flex-1"
        defaultLayout={{ editor: 30, io: 35, problem: 35 }}
        orientation="horizontal"
      >
        <Panel
          className="min-h-0 min-w-0 border-r border-zinc-200 bg-white dark:border-[#30363d] dark:bg-[#0d1117]"
          defaultSize="35%"
          id="problem"
          maxSize="55%"
          minSize="27%"
        >
          {loadError ? (
            <p className="p-5 text-sm text-rose-600" role="alert">{loadError}</p>
          ) : (
            <ProblemPanel loading={loading} problem={problem} taskLabel={taskLabel} />
          )}
        </Panel>
        <PanelResizeHandle className="w-1 bg-zinc-200 transition-colors hover:bg-teal-500 dark:bg-[#30363d] dark:hover:bg-blue-500" />
        <Panel
          className="min-h-0 min-w-0 bg-white dark:bg-[#0d1117]"
          defaultSize="30%"
          id="editor"
          maxSize="46%"
          minSize="22%"
        >
          <EditorPanel
            canSubmit={!loading && Boolean(problem) && (!contestSlug || Boolean(contest?.canSubmit))}
            code={code}
            isRunning={isRunning}
            isSubmitting={isSubmitting}
            judgeSettings={judgeSettings}
            languageId={languageId}
            onChangeCode={setCode}
            onChangeJudgeSettings={setJudgeSettings}
            onChangeLanguage={setLanguageId}
            onRun={() => runCode(runInput, activeTab === "tests" ? selectedSample?.output : undefined)}
            onSubmit={handleSubmit}
          />
        </Panel>
        <PanelResizeHandle className="w-1 bg-zinc-200 transition-colors hover:bg-teal-500 dark:bg-[#30363d] dark:hover:bg-blue-500" />
        <Panel
          className="min-h-0 min-w-0 border-l border-zinc-200 bg-white dark:border-[#30363d] dark:bg-[#0d1117]"
          defaultSize="35%"
          id="io"
          maxSize="55%"
          minSize="27%"
        >
          <IOPanel
            activeTab={activeTab}
            customInput={customInput}
            isRunning={isRunning}
            onChangeCustomInput={setCustomInput}
            onChangeTab={setActiveTab}
            onRunCustom={() => runCode(customInput)}
            onRunSample={() => runCode(selectedSample?.input ?? customInput, selectedSample?.output)}
            onSelectSample={setSelectedSampleIndex}
            runResult={runResult}
            samples={samples}
            selectedSampleIndex={selectedSampleIndex}
            submitResult={submitResult}
          />
        </Panel>
      </PanelGroup>
    </div>
  );
}

async function submitAndPollRun({
  code,
  expectedOutput,
  input,
  judgeSettings,
  languageId,
  signal,
}: {
  code: string;
  expectedOutput?: string;
  input: string;
  judgeSettings: JudgeSettings;
  languageId: number;
  signal: AbortSignal;
}) {
  const normalizedFields = normalizeJudgeFields(judgeSettings.fields);
  const requestPayload: Record<string, unknown> = {
    fields: normalizedFields,
    language_id: languageId,
    source_code: code,
    stdin: input,
  };

  if (judgeSettings.base64) {
    requestPayload.source_code = encodeBase64(code);
    requestPayload.stdin = encodeBase64(input);
    requestPayload.base64EncodedRequest = true;
  }
  if (judgeSettings.wait) requestPayload.wait = true;
  if (judgeSettings.authnHeader && judgeSettings.authnToken) {
    requestPayload.authnHeader = judgeSettings.authnHeader;
    requestPayload.authnToken = judgeSettings.authnToken;
  }

  const response = await fetch("/api/proxy/submit", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(requestPayload),
    signal,
  });

  if (!response.ok) {
    throw new Error(`実行リクエストに失敗しました: ${response.status}`);
  }

  const responsePayload = (await response.json()) as Record<string, unknown>;
  const responseResult = responsePayload.result;
  const token = stringValue(
    responsePayload.token ?? (isRecord(responseResult) ? responseResult.token : undefined)
  );
  let result = isRecord(responseResult) ? responseResult : responsePayload;
  let done = isJudge0ResultComplete(responsePayload, result);
  if (!done && !token) {
    throw new Error("実行結果を取得できませんでした。");
  }

  for (let attempt = 0; !done && attempt < POLL_MAX_ATTEMPTS; attempt += 1) {
    await sleep(POLL_INTERVAL_MS);
    const pollResponse = await fetch(`/api/proxy/result/${encodeURIComponent(token)}`, { signal });
    if (!pollResponse.ok) {
      if (canRetryJudge0Poll(pollResponse.status)) continue;
      throw new Error(`実行結果を取得できませんでした（HTTP ${pollResponse.status}）。`);
    }
    const pollPayload = (await pollResponse.json()) as Record<string, unknown>;
    const pollResult = pollPayload.result;
    result = isRecord(pollResult) ? pollResult : pollPayload;
    done = isJudge0ResultComplete(pollPayload, result);
  }

  if (!done) throw new Error(RUN_TIMEOUT_MESSAGE);
  return judge0ResultToRunResult(result, expectedOutput, judgeSettings);
}

function judge0ResultToRunResult(
  value: Record<string, unknown>,
  expectedOutput: string | undefined,
  judgeSettings: JudgeSettings
): RunResult {
  const forceDecode = !!judgeSettings.base64;
  const stdout = safeDecode(stringValue(value.decoded_stdout ?? value.stdout), forceDecode);
  const stderr = safeDecode(stringValue(value.decoded_stderr ?? value.stderr), forceDecode);
  const compileOutput = safeDecode(
    stringValue(value.decoded_compile_output ?? value.compile_output),
    forceDecode
  );
  const mappedStatus = mapJudge0Status(value.status);
  const status =
    expectedOutput && mappedStatus === "AC"
      ? stdout.trim() === expectedOutput.trim()
        ? "AC"
        : "WA"
      : mappedStatus;
  const time = typeof value.time === "number" ? value.time : Number(value.time);

  return {
    status,
    stdout,
    stderr: stderr || compileOutput || stringValue(value.message) || stringValue(value.error),
    timeMs: Number.isFinite(time) ? Math.round(time * 1000) : undefined,
    memoryKb: typeof value.memory === "number" ? value.memory : undefined,
  };
}

function mapJudge0Status(statusValue: unknown): JudgeStatus {
  const statusObject = isRecord(statusValue) ? statusValue : {};
  const idValue = statusObject.id ?? statusValue;
  const id =
    typeof idValue === "number"
      ? idValue
      : typeof idValue === "string" && idValue.trim()
        ? Number(idValue)
        : NaN;

  if (Number.isFinite(id)) {
    if (id === 1 || id === 2) return "WJ";
    if (id === 3) return "AC";
    if (id === 4) return "WA";
    if (id === 5) return "TLE";
    if (id === 6) return "CE";
    if (id === 8) return "OLE";
    if (id === 13) return "IE";
    if (id === 7 || (id >= 9 && id <= 12) || id === 14) return "RE";
  }

  const description =
    typeof statusObject.description === "string"
      ? statusObject.description
      : typeof statusValue === "string"
        ? statusValue
        : "";
  const verdict = description.trim().toUpperCase();
  switch (verdict) {
    case "WJ":
    case "AC":
    case "WA":
    case "TLE":
    case "MLE":
    case "RE":
    case "CE":
    case "OLE":
    case "IE":
      return verdict;
  }
  const value = verdict.toLowerCase();
  if (value.includes("queue") || value.includes("processing") || value.includes("waiting")) {
    return "WJ";
  }
  if (value.includes("accepted")) return "AC";
  if (value.includes("wrong")) return "WA";
  if (value.includes("memory")) return "MLE";
  if (value.includes("compilation")) return "CE";
  if (value.includes("output") || value.includes("sigxfsz")) return "OLE";
  if (value.includes("runtime")) return "RE";
  if (value.includes("time")) return "TLE";
  return "IE";
}

function submissionStatusToJudgeStatus(submission: Submission): JudgeStatus {
  if (submission.status === "WJ") return "WJ";
  if (submission.status === "AC") return "AC";
  if (submission.status === "WA") return "WA";
  if (submission.status === "TLE") return "TLE";
  if (submission.status === "MLE") return "MLE";
  if (submission.status === "RE") return "RE";
  if (submission.status === "CE") return "CE";
  if (submission.status === "OLE") return "OLE";
  return "IE";
}

function submissionToRunResult(submission: Submission): RunResult {
  return {
    status: submissionStatusToJudgeStatus(submission),
    stdout: "",
    stderr: submission.errorMessage,
    timeMs: submission.maxTimeMs || undefined,
    memoryKb: submission.maxMemoryKb || undefined,
  };
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

function normalizeJudgeFields(fields?: string) {
  const trimmed = fields?.trim();
  if (trimmed === "*") {
    return trimmed;
  }

  const values = new Set(
    (trimmed ? trimmed.split(",") : [])
      .map((field) => field.trim())
      .filter(Boolean)
  );

  REQUIRED_RESULT_FIELDS.forEach((field) => values.add(field));
  return [...values].join(",");
}

function encodeBase64(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return window.btoa(binary);
}

function decodeBase64(value: string) {
  const compact = value.trim().replace(/\s+/g, "");
  const binary = window.atob(compact);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function isLikelyBase64(value?: string) {
  if (!value) return false;
  const compact = value.trim().replace(/\s+/g, "");
  return compact.length > 0 && compact.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(compact);
}

function safeDecode(value: string, force = false) {
  if (!value) return "";
  if (!force && !isLikelyBase64(value)) return value;

  try {
    return decodeBase64(value);
  } catch {
    return value;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
