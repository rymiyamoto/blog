import { defineConfig, devices } from "@playwright/test";

// vitepress の dev (5173) や preview (4173) を立てたままでも走らせられるよう、別のポートにする
const port = 5182;

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // サイト全体が壊れると全件が時間切れまで待つ。e2e.yml の timeout-minutes (15 分) で打ち切られるとレポートが残らないので、
  // その前に自分で終わる。globalTimeout は webServer のビルドの待ち時間も含む
  maxFailures: process.env.CI ? 10 : 0,
  globalTimeout: process.env.CI ? 10 * 60 * 1000 : 0,
  // 大きな写真の多い記事は、負荷が高いと描画が 5 秒 (既定値) 以上止まることがある
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    ...(process.env.CI ? [["github"] as const] : []),
  ],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Galaxy S8"] } },
  ],
  webServer: {
    command: `pnpm build && pnpm exec vitepress preview docs --port ${port}`,
    // url で待つと、ビルド中に別のプロセスがポートを取ったとき、その応答で始まってしまう
    wait: { stdout: /Built site served at/ },
    stdout: "pipe",
    // ビルドはリンクカードの OGP を 1 件あたり最大 8 秒待つので、相手がまとめて落ちていても終わる長さにする
    timeout: 5 * 60 * 1000,
  },
});
