const pendingStatuses = new Set(["wj", "in queue", "in progress", "queued", "processing", "waiting"]);
const terminalStatuses = new Set([
  "ac", "wa", "tle", "mle", "re", "ce", "ole", "ie",
  "accepted", "wrong answer", "time limit exceeded", "memory limit exceeded",
  "compilation error", "output limit exceeded", "internal error", "exec format error",
]);

export function isJudge0ResultComplete(
  payload: Record<string, unknown>,
  result: Record<string, unknown>
) {
  const status = result.status;
  const statusObject = status !== null && typeof status === "object" && !Array.isArray(status)
    ? (status as Record<string, unknown>)
    : undefined;
  const rawId = statusObject?.id ?? status;
  const id = typeof rawId === "number" || typeof rawId === "string" ? Number(rawId) : NaN;

  // A verdict can arrive before the response's completion flag is updated.
  if (Number.isInteger(id) && id > 0) return id > 2;

  const description = statusObject?.description ?? status;
  if (typeof description === "string") {
    const label = description.trim().toLowerCase();
    if (pendingStatuses.has(label)) return false;
    if (terminalStatuses.has(label) || label.startsWith("runtime error")) return true;
  }

  return payload.done === true;
}

export function canRetryJudge0Poll(status: number) {
  return status === 408 || status === 429 || status >= 500;
}
