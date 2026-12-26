import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { FullConfig } from "@playwright/test";

const builtIndex = resolve(import.meta.dirname, "../docs/.vitepress/dist/index.html");

// preview は全アドレスで待ち受けるので、別のプロセスが ::1 だけで同じポートを使っていても
// エラーにならず、localhost への通信はそちらへ行く
export default async function globalSetup({ projects }: FullConfig): Promise<void> {
  const url = projects[0].use.baseURL!;
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if ((await response.text()) !== readFileSync(builtIndex, "utf-8")) {
    throw new Error(`${url} がビルドしたサイトではない。同じポートを使っているプロセスを止める`);
  }
}
