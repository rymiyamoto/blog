import { spawnSync } from "node:child_process";

export type HistoryResult = { status: "complete" | "fetched" } | { status: "failed"; reason: string };

export type GitOptions = { cwd: string; env: NodeJS.ProcessEnv; timeoutMs: number };

// 浅い clone のときだけ残りの履歴を取る。timeoutMs は git の 1 回の実行ごとの上限。
// --filter=blob:none で軽くすると、後の git log が改名の判定で中身を 1 件ずつ取りに行き、その通信には上限を付けられない。
export function fetchFullHistory({ cwd, env, timeoutMs }: GitOptions): HistoryResult {
  const git = (...args: string[]) => {
    const { error, status, stdout, stderr } = spawnSync("git", args, {
      cwd,
      env: { ...env, GIT_TERMINAL_PROMPT: "0" },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: timeoutMs,
    });
    if (status !== 0) {
      throw new Error(`git ${args.join(" ")}: ${error?.message ?? stderr.trim()}`);
    }
    return stdout.trim();
  };
  try {
    if (git("rev-parse", "--is-shallow-repository") === "false") {
      return { status: "complete" };
    }
    git("fetch", "--unshallow");
    return { status: "fetched" };
  } catch (error) {
    return { status: "failed", reason: error instanceof Error ? error.message : String(error) };
  }
}
