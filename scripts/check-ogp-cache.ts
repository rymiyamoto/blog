// リポジトリの最上位で `node scripts/check-ogp-cache.ts` として動かす。
// リンクカードにする URL がすべて ogp-cache.json にあるかを確かめる。無いと、公開のビルド中の取得に失敗したときカードが出ない。
import { globSync, readFileSync } from "node:fs";
import { missingUrls, type OgpCache, readOgpCache } from "./lib/ogp-cache.ts";

const CACHE_FILE = "docs/.vitepress/ogp-cache.json";

function readCacheOrExit(): OgpCache {
  try {
    return readOgpCache(CACHE_FILE);
  } catch (error) {
    console.error(`::error::${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }
}

const cache = readCacheOrExit();
const missing = globSync("docs/**/*.md")
  .sort()
  .flatMap((file) => missingUrls(readFileSync(file, "utf8"), cache).map((url) => ({ file, url })));

if (missing.length === 0) {
  console.log(`リンクカードの URL はすべて ${CACHE_FILE} にあります。`);
} else {
  for (const { file, url } of missing) {
    console.error(`::error::${file} の ${url} が ${CACHE_FILE} にありません。`);
  }
  console.error(`
直し方: pnpm build を流し、${CACHE_FILE} の差分の title などを確かめてからコミットしてください。
増えない URL は題名を取れていません。一時的な失敗のこともあるので、まず pnpm build を流し直してください。
それでも取れないときだけ、次の形で手で足してください (URL だけのカードになります):
  "${missing[0].url}": { "title": "", "description": "", "image": "" }`);
  process.exitCode = 1;
}
