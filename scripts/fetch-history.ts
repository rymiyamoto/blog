// pnpm build の最初に動かす。VitePress は最終更新の日時を git log から取るので、
// Cloudflare Pages のような履歴 1 件の浅い clone では、全ページが最新のコミットの日時になる。
import { fetchFullHistory } from "./lib/git-history.ts";

const result = fetchFullHistory({ cwd: process.cwd(), env: process.env, timeoutMs: 60_000 });
if (result.status === "fetched") {
  console.log("浅い clone だったので、残りの履歴を取りました。");
} else if (result.status === "failed") {
  // 日時のために公開を止めないよう、終了コードは 0 のままにする
  console.warn(`::warning::git の履歴を取れませんでした。最終更新の日時が誤ったまま、または無いままビルドを続けます。
${result.reason}`);
}
