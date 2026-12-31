export const SITE_URL = "https://blog.pandam.dev";

/** 先頭に / の無いパスを、サイトの絶対 URL にする。 */
export function absoluteUrl(path: string): string {
  return `${SITE_URL}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

/** 拡張子と index を除いた、先頭に / の無いパス (トップは空) から公開 URL を作る。公開 URL を持たない 404 は undefined。 */
export function publicUrl(path: string): string | undefined {
  return path === "404" ? undefined : absoluteUrl(path);
}

/** docs からの相対パス (例: posts/2025-07-07.md) から公開 URL を作る。 */
export function canonicalUrl(file: string): string | undefined {
  return publicUrl(file.replace(/\.md$/, "").replace(/(^|\/)index$/, "$1"));
}
