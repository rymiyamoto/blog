import { bareUrls } from "./bare-urls.ts";
import { decodeHtmlEntities } from "./html-entities.ts";

export type XPostPart = string | { text: string; url: string };
/** 実体参照を戻した値。date は oEmbed が返す「2026年6月26日」の形のまま。 */
export type XPost = { name: string; handle: string; date: string; lang: string; body: XPostPart[] };
/** キーはポストの id。 */
export type XPostCache = Record<string, XPost>;

const HOSTS = new Set(["x.com", "twitter.com"].flatMap((host) => [host, `www.${host}`, `mobile.${host}`]));
// ポストの画像を開いた状態でコピーすると /photo/1 が付く。id は 64 bit の整数で、最大 19 桁
const POST_PATH = /^\/\w+\/status\/([1-9]\d{0,18})(?:\/(?:photo|video)\/\d+)?\/?$/;

/** X のポストの URL なら id を、違えば null を返す。 */
export function xPostId(url: string): string | null {
  const parsed = URL.parse(url);
  if (!parsed || !HOSTS.has(parsed.host)) return null;
  return POST_PATH.exec(parsed.pathname)?.[1] ?? null;
}

/** URL だけの行にあるポストを、id ごとに最初に書かれた URL で返す。 */
export function xPostUrls(markdown: string): Map<string, string> {
  const urls = new Map<string, string>();
  for (const url of bareUrls(markdown)) {
    const id = xPostId(url);
    if (id !== null && !urls.has(id)) {
      urls.set(id, url);
    }
  }
  return urls;
}

/** キャッシュに無いポストの URL を、同じポストは 1 回だけにして返す。 */
export function missingXPostUrls(markdown: string, cache: XPostCache): string[] {
  return [...xPostUrls(markdown)].filter(([id]) => !cache[id]).map(([, url]) => url);
}

const OEMBED_HTML =
  /^<blockquote[^>]*><p(?: lang="([\w-]*)")?[^>]*>([\s\S]*)<\/p>&mdash; ([\s\S]*) \(@(\w+)\) <a href="[^"]*">([^<]+)<\/a><\/blockquote>\s*$/;

const plainText = (html: string) => decodeHtmlEntities(html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, ""));

function parseBody(html: string): XPostPart[] {
  const parts: XPostPart[] = [];
  // 括弧で囲んだ href と中身も結果に入るので、[文章, href, 中身, 文章, ...] の並びになる
  const pieces = html.split(/<a\b[^>]*?\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
  for (let i = 0; i < pieces.length; i += 3) {
    const text = plainText(pieces[i]);
    if (text !== "") parts.push(text);
    if (i + 2 >= pieces.length) break;

    const url = decodeHtmlEntities(pieces[i + 1]);
    const linkText = plainText(pieces[i + 2]);
    parts.push(/^https?:\/\//i.test(url) ? { text: linkText, url } : linkText);
  }
  return parts;
}

/** X の oEmbed の応答を、HTML を含まない値にする。知らない形なら null を返す。 */
export function parseXOembed(response: unknown): XPost | null {
  const html = (response as { html?: unknown } | null)?.html;
  const match = typeof html === "string" ? OEMBED_HTML.exec(html) : null;
  if (!match) return null;

  const [, lang = "", body, name, handle, date] = match;
  return { name: plainText(name), handle, date: plainText(date), lang, body: parseBody(body) };
}
