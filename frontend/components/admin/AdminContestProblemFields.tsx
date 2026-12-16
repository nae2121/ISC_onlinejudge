"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { AdminProblem } from "@/lib/adminProblems";
import { contestFieldClass, contestSecondaryButton } from "./AdminContestPage";

export type ContestProblemDraft = {
  id: number;
  problem_id: number;
  title: string;
  is_public: boolean;
  label: string;
  score: number | "";
};

export function AdminContestProblemPicker({ available, onAdd }: {
  available: AdminProblem[];
  onAdd: (problem: AdminProblem) => void | Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const needle = query.trim().toLowerCase();
  const options = available.filter((problem) =>
    [problem.title, problem.slug, problem.problemCode].some((field) => field.toLowerCase().includes(needle))
  );
  const selected = options.find((problem) => String(problem.id) === selectedId);

  return (
    <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
      <label className="grid gap-1 text-sm font-medium text-zinc-700">
        問題を検索
        <input className={contestFieldClass} type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <label className="grid gap-1 text-sm font-medium text-zinc-700">
        問題を選択
        <select className={contestFieldClass} value={selected ? selectedId : ""} onChange={(event) => setSelectedId(event.target.value)}>
          <option value="">{options.length ? "選択してください" : "選択できる問題がありません"}</option>
          {options.map((problem) => (
            <option key={problem.id} value={problem.id}>
              {problem.title} ({problem.slug}) {problem.isPublic ? "公開" : "非公開"}
            </option>
          ))}
        </select>
      </label>
      <button
        className={contestSecondaryButton}
        disabled={!selected}
        type="button"
        onClick={() => {
          if (!selected) return;
          void onAdd(selected);
        }}
      >
        <Plus className="h-4 w-4" aria-hidden="true" /> 追加
      </button>
    </div>
  );
}

export function AdminContestProblemRows({ rows, onChange, onMove, onRemove }: {
  rows: ContestProblemDraft[];
  onChange: (id: number, change: Partial<Pick<ContestProblemDraft, "label" | "score">>) => void;
  onMove: (index: number, offset: -1 | 1) => void;
  onRemove: (id: number) => void | Promise<void>;
}) {
  if (!rows.length) return <p className="text-sm text-zinc-500">問題はまだ追加されていません。</p>;

  return (
    <div className="overflow-x-auto rounded-md border border-zinc-200">
      <table className="w-full min-w-[590px] text-left text-sm">
        <thead className="bg-zinc-50 text-zinc-600">
          <tr>
            <th className="px-3 py-2" scope="col">ラベル</th>
            <th className="px-3 py-2" scope="col">問題</th>
            <th className="px-3 py-2" scope="col">配点</th>
            <th className="px-3 py-2" scope="col">順序・削除</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200">
          {rows.map((problem, index) => (
            <tr key={problem.id}>
              <td className="w-24 p-3">
                <input
                  aria-label={`${problem.title}のラベル`}
                  className={contestFieldClass}
                  required
                  value={problem.label}
                  onChange={(event) => onChange(problem.id, { label: event.target.value })}
                />
              </td>
              <td className="p-3">
                <div className="font-medium text-zinc-900">{problem.title}</div>
                <span className="text-xs text-zinc-500">{problem.is_public ? "公開問題" : "非公開問題"}</span>
              </td>
              <td className="w-28 p-3">
                <input
                  aria-label={`${problem.title}の配点`}
                  className={contestFieldClass}
                  type="number"
                  required
                  min={0}
                  max={2_147_483_647}
                  value={problem.score}
                  onChange={(event) => onChange(problem.id, { score: event.target.value === "" ? "" : event.target.valueAsNumber })}
                />
              </td>
              <td className="w-44 p-3">
                <div className="flex gap-1">
                  <button className={contestSecondaryButton} type="button" aria-label={`${problem.title}を上へ`} disabled={index === 0} onClick={() => onMove(index, -1)}>
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button className={contestSecondaryButton} type="button" aria-label={`${problem.title}を下へ`} disabled={index === rows.length - 1} onClick={() => onMove(index, 1)}>
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button className={contestSecondaryButton} type="button" aria-label={`${problem.title}を一覧から削除`} onClick={() => void onRemove(problem.id)}>
                    <Trash2 className="h-4 w-4 text-rose-700" aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function nextContestProblemLabel(rows: ContestProblemDraft[]) {
  const used = new Set(rows.map((row) => row.label.trim().toUpperCase()));
  for (let index = 1; ; index += 1) {
    let label = "";
    for (let value = index; value > 0; value = Math.floor((value - 1) / 26)) {
      label = String.fromCharCode(65 + (value - 1) % 26) + label;
    }
    if (!used.has(label)) return label;
  }
}

export function moveContestProblem(rows: ContestProblemDraft[], index: number, offset: -1 | 1) {
  const destination = index + offset;
  if (destination < 0 || destination >= rows.length) return rows;
  const next = rows.slice();
  [next[index], next[destination]] = [next[destination], next[index]];
  return next;
}

export function contestProblemPayload(row: ContestProblemDraft) {
  if (row.score === "" || !Number.isInteger(row.score) || row.score < 0) {
    throw new Error("各問題の配点に0以上の整数を入力してください。");
  }
  return { problem_id: row.problem_id, label: row.label.trim().toUpperCase(), score: row.score };
}
