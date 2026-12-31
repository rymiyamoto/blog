import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { type ImageSize, imageSize } from "./image-size.ts";
import { absoluteUrl } from "./site-url.ts";

export type SocialImage = { url: string; size?: ImageSize; isThumbnail: boolean };

const isExternal = (thumbnail: string) => /^https?:\/\//i.test(thumbnail) && URL.canParse(thumbnail);

function publicFile(path: string, publicDir: string): string | undefined {
  const file = join(publicDir, path);
  return path.startsWith("/") && statSync(file, { throwIfNoEntry: false })?.isFile() ? file : undefined;
}

/** thumbnail がカードの画像として使えないとき、直し方が分かる文を返す。 */
export function thumbnailProblem(thumbnail: unknown, publicDir: string): string | undefined {
  if (!thumbnail || isExternal(String(thumbnail)) || publicFile(String(thumbnail), publicDir)) {
    return undefined;
  }
  return `thumbnail「${thumbnail}」のファイルがありません。docs/public からのパスを / から書いてください (例: /images/YYYYMMDD/ogp.png)。画像が無ければ thumbnail の行を消してください`;
}

/** thumbnail が無いか使えないときは、サイト共通の画像 (fallback) にする。 */
export function socialImage(thumbnail: unknown, fallback: string, publicDir: string): SocialImage {
  const usable = thumbnail && thumbnailProblem(thumbnail, publicDir) === undefined;
  const path = usable ? String(thumbnail) : fallback;
  const isThumbnail = path !== fallback;
  if (isExternal(path)) {
    return { url: new URL(path).href, isThumbnail };
  }
  const file = publicFile(path, publicDir);
  return { url: absoluteUrl(path.slice(1)), size: file === undefined ? undefined : imageSize(readFileSync(file)), isThumbnail };
}
