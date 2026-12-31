import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import matter from "gray-matter";

const docsDir = resolve(import.meta.dirname, "../docs");

export type SitePage = { path: string; title: string; tags: string[]; thumbnail?: string; markdown: string };

const urlPath = (file: string) =>
  `/${file
    .replace(/(^index|(?<=\/)index)?\.md$/, "")
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;

function loadPage(file: string): SitePage {
  const { data, content } = matter(readFileSync(resolve(docsDir, file), "utf-8"));
  const title = data.title ?? content.match(/^# (.+)$/m)?.[1];
  if (!title) {
    throw new Error(`${file} に title も # の見出しも無い`);
  }
  // YAML では 2026 のような題名やタグが数になる
  return {
    path: urlPath(file),
    title: String(title),
    tags: (data.tags ?? []).map(String),
    thumbnail: data.thumbnail,
    markdown: content,
  };
}

export const pages = globSync("**/*.md", { cwd: docsDir }).sort().map(loadPage);
export const posts = pages.filter((page) => page.path.startsWith("/posts/")).reverse();
export const tags = [...new Set(posts.flatMap((post) => post.tags))];

export const tagPath = (tag: string) => urlPath(`tags/${tag}.md`);
