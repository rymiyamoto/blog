import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { exitOnUnusableTags } from '@/utils/exitOnUnusableTags'
import { getDocsPath } from '@/utils/paths';
import { DUMMY_THUMBNAIL, MAX_DESCRIPTION_LENGTH, MAX_LATEST_POSTS } from '@/constants/post'
import { excerpt } from '../../../scripts/lib/excerpt'
import { selectPostFiles } from '../../../scripts/lib/post-files'
import { replaceTagLinks } from '../../../scripts/lib/tag-links'
import { findStaleTagPages, renderPostCardList, renderTagPage } from '../../../scripts/lib/tag-page'

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  return isNaN(date.getTime()) ? '' : date.toISOString().split('T')[0] // 'YYYY-MM-DD'
}

function getPosts() {
  const postsDir = getDocsPath('posts')
  const files = selectPostFiles(fs.readdirSync(postsDir))
  return files.map(file => {
    const fullPath = path.join(postsDir, file)
    const raw = fs.readFileSync(fullPath, 'utf-8')
    const { data, content } = matter(raw)

    return {
      title: data.title || 'タイトルなし',
      date: formatDate(data.date || ''),
      tags: data.tags || [],
      thumbnail: data.thumbnail || DUMMY_THUMBNAIL,
      excerpt: excerpt(replaceTagLinks(content, []), MAX_DESCRIPTION_LENGTH),
      path: `/posts/${file.replace(/\.md$/, '')}`
    }
  }).reverse()
}

function groupPostsByTag(posts: any[]) {
  const tags: Record<string, any[]> = {}
  posts.forEach(post => {
    post.tags.forEach((tag: string) => {
      if (!tags[tag]) tags[tag] = []
      tags[tag].push(post)
    })
  })
  return tags
}

function removeStaleTagPages(tagsDir: string, tags: string[]) {
  const files = fs
    .readdirSync(tagsDir, { withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(({ name }) => ({ name, content: fs.readFileSync(path.join(tagsDir, name), 'utf-8') }))
  findStaleTagPages(files, tags).forEach(name => {
    const tagFile = path.join(tagsDir, name)
    fs.unlinkSync(tagFile)
    console.log(`Removed stale tag page: ${tagFile}`)
  })
}

function generateTagPages(posts: any[]) {
  const tagsDir = getDocsPath('tags')
  const tags = groupPostsByTag(posts)

  fs.mkdirSync(tagsDir, { recursive: true })

  // 大文字と小文字を区別しないファイルシステムでは、先に書くと古いつづりのファイル名のまま上書きされる
  // 記事が 0 件なら読み取り先の誤りとみなし、すべてのページを消してしまわないようにする
  if (posts.length > 0) {
    removeStaleTagPages(tagsDir, Object.keys(tags))
  }

  Object.entries(tags).forEach(([tag, posts]) => {
    const tagFile = path.join(tagsDir, `${tag}.md`)
    fs.writeFileSync(tagFile, renderTagPage(tag, posts))
    console.log(`Generated tag page: ${tagFile}`)
  })
  console.log(`Generated ${Object.keys(tags).length} tag pages.`)
}

function generateLatestSection(posts: any[]) {
  const indexFile = getDocsPath('index.md')
  const latestPosts = posts.slice(0, MAX_LATEST_POSTS)
  const html = `---
prev: false
next: false
---

# ようこそ

エンジニアチックなことや、ただ趣味やオタクなことを何でも雑につぶやきます

## 最新記事

${renderPostCardList(latestPosts)}`
  fs.writeFileSync(indexFile, html)
  console.log(`Generated latest section in: ${indexFile}`)
  console.log(`Generated latest section with ${latestPosts.length} posts.`)
}

const posts = getPosts()
exitOnUnusableTags(posts.map(post => ({ file: `docs${post.path}.md`, tags: post.tags })))
generateLatestSection(posts)
generateTagPages(posts)
