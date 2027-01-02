import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { fetchFullHistory } from "./git-history.ts";

describe("fetchFullHistory", () => {
  // 手元の git の設定や、git の hook から渡る GIT_DIR に左右されないよう、環境変数は引き継がない
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    LC_ALL: "C",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "test",
    GIT_COMMITTER_EMAIL: "test@example.com",
  };
  let root = "";
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

  const url = (name: string) => pathToFileURL(join(root, name)).href;

  before(() => {
    root = mkdtempSync(join(tmpdir(), "git-history-"));
    git(root, "init", "-q", "origin");
    for (const message of ["1", "2", "3"]) {
      git(join(root, "origin"), "commit", "-q", "--allow-empty", "-m", message);
    }
    git(root, "clone", "-q", "--depth=2", url("origin"), "shallow-origin");
  });
  after(() => rmSync(root, { recursive: true, force: true }));

  const missing = "file:///nonexistent/repository";
  // ssh の代わりに動かすコマンド。後ろに付く引数は # で捨てる
  const ssh = (command: string) => ({ GIT_SSH_COMMAND: `${command} #`, GIT_SSH_VARIANT: "simple" });
  const sshRemote = "ssh://example.invalid/repository";
  const cases: {
    name: string;
    source?: string;
    depth?: number;
    // null なら remote を消す
    remote?: string | null;
    env?: NodeJS.ProcessEnv;
    timeoutMs?: number;
    status: string;
    reason?: RegExp;
    commits: number;
  }[] = [
    { name: "履歴 1 件の clone は残りを取る", depth: 1, status: "fetched", commits: 3 },
    { name: "1 件だけ足りない clone も残りを取る", depth: 2, status: "fetched", commits: 3 },
    // 深さが履歴の件数と同じだと、git は最初のコミットを切れ目とみなして shallow clone として扱う
    { name: "深さが履歴の件数と同じ clone でも失敗しない", depth: 3, status: "fetched", commits: 3 },
    { name: "深さが履歴の件数より大きければ取りに行かない", depth: 4, remote: missing, status: "complete", commits: 3 },
    { name: "通常の clone は取りに行かない", remote: missing, status: "complete", commits: 3 },
    {
      name: "取得先が無ければ失敗を返す",
      depth: 1,
      remote: missing,
      status: "failed",
      reason: /^git fetch --unshallow: .*nonexistent/s,
      commits: 1,
    },
    {
      name: "remote が無ければ失敗を返す",
      depth: 1,
      remote: null,
      status: "failed",
      reason: /履歴がそろっていない/,
      commits: 1,
    },
    {
      name: "取得元も shallow clone なら失敗を返す",
      source: "shallow-origin",
      depth: 1,
      status: "failed",
      reason: /履歴がそろっていない/,
      commits: 2,
    },
    {
      name: "応答が無ければ時間切れで失敗を返す",
      depth: 1,
      remote: sshRemote,
      env: ssh("sleep 5"),
      timeoutMs: 1_000,
      status: "failed",
      reason: /^git fetch --unshallow: .*ETIMEDOUT/,
      commits: 1,
    },
    {
      name: "認証の入力を待たない設定で git を動かす",
      depth: 1,
      remote: sshRemote,
      env: ssh('echo "prompt=$GIT_TERMINAL_PROMPT" >&2; exit 1'),
      status: "failed",
      reason: /prompt=0/,
      commits: 1,
    },
    {
      name: "git が無ければ失敗を返す",
      depth: 1,
      env: { PATH: "/nonexistent" },
      status: "failed",
      reason: /ENOENT/,
      commits: 1,
    },
    {
      name: ".git が見つからなければ失敗を返す",
      env: { GIT_DIR: "/nonexistent" },
      status: "failed",
      reason: /^git rev-parse .*not a git repository/,
      commits: 3,
    },
  ];
  for (const [i, testCase] of cases.entries()) {
    const { name, source = "origin", depth, remote, env: extra, timeoutMs = 30_000, status, reason, commits } = testCase;
    it(name, () => {
      const cwd = join(root, `clone-${i}`);
      const depthArgs = depth === undefined ? [] : [`--depth=${depth}`];
      git(root, "clone", "-q", ...depthArgs, url(source), cwd);
      if (remote === null) {
        git(cwd, "remote", "remove", "origin");
      } else if (remote !== undefined) {
        git(cwd, "remote", "set-url", "origin", remote);
      }
      const got = fetchFullHistory({ cwd, env: { ...env, ...extra }, timeoutMs });
      assert.equal(got.status, status);
      assert.match(got.status === "failed" ? got.reason : "", reason ?? /^$/);
      assert.equal(git(cwd, "rev-list", "--count", "HEAD"), String(commits));
    });
  }
});
