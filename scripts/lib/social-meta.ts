import { escapeAttribute } from "./escape.ts";
import type { SocialImage } from "./social-image.ts";

export type MetaTag = ["meta", Record<string, string>];

export type SocialPage = {
  title: string;
  description: string;
  url: string;
  siteName: string;
  image: SocialImage;
  /** 記事のときだけ渡す。date は frontmatter に書かれた値 */
  article?: { date: unknown };
};

/** frontmatter の date を YYYY-MM-DD にする。実在しない日付や、ほかの形では undefined になる。 */
export function publishedDate(date: unknown): string | undefined {
  // YAML では、引用符の無い 2026-01-01 は Date になる
  const parsed = date instanceof Date ? date : new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }
  const text = parsed.toISOString().slice(0, 10);
  // 2026-02-30 のような日付は、翌月の日付として読まれる
  return date instanceof Date || date === text ? text : undefined;
}

export function socialMeta({ title, description, url, siteName, image, article }: SocialPage): MetaTag[] {
  const published = article && publishedDate(article.date);
  const properties: [string, string | undefined][] = [
    ["og:title", title],
    ["og:description", description],
    ["og:url", url],
    ["og:site_name", siteName],
    ["og:locale", "ja_JP"],
    ["og:type", article ? "article" : "website"],
    ["og:image", image.url],
    ["og:image:width", image.size?.width.toString()],
    ["og:image:height", image.size?.height.toString()],
    ["article:published_time", published],
  ];
  return [
    ...properties.flatMap(([property, content]): MetaTag[] =>
      content === undefined ? [] : [["meta", { property, content }]],
    ),
    ["meta", { name: "twitter:card", content: image.isThumbnail ? "summary_large_image" : "summary" }],
  ];
}

/**
 * ビルドした HTML の meta の content を、head の値から書き直す。
 * VitePress は値の中の &lt; などをエスケープせずに出すので、別の文字に読まれるうえ、
 * ブラウザ側が自分の出したタグと見分けられず、サイト内を移動しても消さずに残す。
 */
export function rewriteMetaContents(html: string, contents: Map<string, string>): string {
  const headEnd = html.indexOf("</head>");
  const head = html
    .slice(0, headEnd)
    .replace(/(<meta (?:name|property)="([^"]*)" content=")[^"]*"/g, (tag, start: string, key: string) => {
      const content = contents.get(key);
      return content === undefined ? tag : `${start}${escapeAttribute(content)}"`;
    });
  return head + html.slice(headEnd);
}
