import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import { exitOnUnusableTags } from '@/utils/exitOnUnusableTags';
import { getDocsPath } from '@/utils/paths';
import { escapeHtml } from '../../../scripts/lib/escape';
import { replaceTagLinks } from '../../../scripts/lib/tag-links';

type FrontMatter = {
  title: string;
  date: string;
  [key: string]: any;
};

type Post = {
  file: string;
  data: FrontMatter;
  content: string;
};

function getPostFiles(dir: string): string[] {
  return fs.readdirSync(dir).filter(f => f.endsWith('.md'));
}

function extractDateFromFilename(filename: string): string {
  const match = filename.match(/^(\d{4}-\d{2}-\d{2})\.md$/);
  return match ? match[1] : '';
}

function loadPosts(files: string[], dir: string): Post[] {
  return files.map(file => {
    const fullPath = path.join(dir, file);
    const raw = fs.readFileSync(fullPath, 'utf-8');
    const parsed = matter(raw);
    const date = extractDateFromFilename(file);
    return {
      file,
      data: { ...parsed.data, date } as FrontMatter,
      content: parsed.content,
    };
  });
}

function sortPostsByDate(posts: Post[]): Post[] {
  return posts.sort((a, b) => a.data.date.localeCompare(b.data.date));
}

// VitePress は前後の記事のリンクの文字を v-html で出す
function buildPageLink(post: Post) {
  const { title } = post.data;
  return {
    text: typeof title === 'string' ? escapeHtml(title) : title,
    link: `/posts/${post.file.replace(/\.md$/, '')}`,
  };
}

function buildFrontMatter(post: Post, prev: Post | undefined, next: Post | undefined): FrontMatter {
  const fm = { ...post.data };
  fm.date = post.data.date; // 必ずYYYY-MM-DD
  fm.prev = prev ? buildPageLink(prev) : false;
  fm.next = next ? buildPageLink(next) : false;
  return fm;
}

function updatePostFile(post: Post, fm: FrontMatter, dir: string) {
  const tags = Array.isArray(fm.tags) ? fm.tags.map(String) : [];
  const content = replaceTagLinks(post.content, tags);
  const newContent = matter.stringify(content, fm);
  fs.writeFileSync(path.join(dir, post.file), newContent, 'utf-8');
  console.log(`Updated: ${post.file}`);
}

function autoLinkPages() {
  const postsDir = getDocsPath('posts');
  const files = getPostFiles(postsDir);
  const posts = sortPostsByDate(loadPosts(files, postsDir));
  exitOnUnusableTags(posts.map(({ file, data }) => ({ file: `docs/posts/${file}`, tags: data.tags })));
  posts.forEach((post, i) => {
    const prev = posts[i - 1];
    const next = posts[i + 1];
    const fm = buildFrontMatter(post, prev, next);
    updatePostFile(post, fm, postsDir);
  });
}

autoLinkPages();
