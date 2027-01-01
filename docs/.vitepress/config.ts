import { defineConfig } from 'vitepress'
import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { DUMMY_THUMBNAIL } from '../src/constants/post.ts'
import { getAllTags } from '../src/utils/tags.ts'
import { ogpEmbedPlugin } from './plugins/ogpEmbed.ts'
import { xPostEmbedPlugin } from './plugins/xPostEmbed.ts'
import { postDescription } from '../../scripts/lib/description.ts'
import { escapeHtml } from '../../scripts/lib/escape.ts'
import { canonicalUrl, publicUrl, SITE_URL } from '../../scripts/lib/site-url.ts'
import { socialImage, thumbnailProblem } from '../../scripts/lib/social-image.ts'
import { rewriteMetaContents, socialMeta } from '../../scripts/lib/social-meta.ts'

const SITE_TITLE = 'パンダムの徒然なる日記'
const SITE_DESCRIPTION = 'エンジニアチックなことや、ただ趣味やオタクなことを何でも雑に書くブログです'
const MAX_META_DESCRIPTION_LENGTH = 120
const docsDir = path.resolve(import.meta.dirname, '..')
const publicDir = path.join(docsDir, 'public')

const tagItems = getAllTags().map(tag => ({
  // VitePress はサイドバーの文字を v-html で出す
  text: escapeHtml(String(tag)),
  link: `/tags/${tag}`
}))

const isPost = (relativePath: string) => relativePath.startsWith('posts/')

function pageDescription(relativePath: string, title: string, written: unknown): string {
  const text = String(written ?? '').trim()
  if (text !== '') {
    return text
  }
  const tag = relativePath.match(/^tags\/(.+)\.md$/)?.[1]
  if (tag !== undefined) {
    return `タグ「${tag}」が付いた記事の一覧です`
  }
  if (!isPost(relativePath)) {
    return SITE_DESCRIPTION
  }
  const { content } = matter(fs.readFileSync(path.join(docsDir, relativePath), 'utf-8'))
  return postDescription(content, title, MAX_META_DESCRIPTION_LENGTH) || SITE_DESCRIPTION
}

export default defineConfig({
  lang: 'ja',
  title: SITE_TITLE,
  titleTemplate: `:title - ${SITE_TITLE}`,
  description: SITE_DESCRIPTION,
  head: [
    [
      'link',
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' }
    ],
    [
      'link',
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }
    ],
    [
      'link',
      { href: 'https://fonts.googleapis.com/css2?family=Roboto&display=swap', rel: 'stylesheet' }
    ],
    [
      'link',
      { rel: 'icon', href: '/images/common/favicon.ico' }
    ],
  ],
  ignoreDeadLinks: true,
  themeConfig: {
    nav: [
      {
        text: 'About',
        link: 'https://pandam.dev/',
        target: '_self',
        noIcon: true,
      },
    ],
    sidebar: [
      {
        text: SITE_DESCRIPTION
      },
      {
        text: 'タグ',
        items: tagItems
      },
      {
        text: 'Copyright © 2025 パンダム/rymiyamoto'
      },
    ],
    socialLinks: [
      { icon: 'twitter', link: 'https://twitter.com/rymiyamoto129' },
      { icon: 'github', link: 'https://github.com/rymiyamoto' },
    ],
    search: {
      provider: 'local'
    },
  },
  lastUpdated: true,
  cleanUrls: true,
  sitemap: {
    hostname: SITE_URL,
    // lastmod は載せない。履歴を取れなかったビルドでは、更新日に関係なく全ページが同じ日時になる
    transformItems: items =>
      items.flatMap(item => {
        const url = publicUrl(item.url)
        return url === undefined ? [] : [{ url }]
      }),
  },
  transformPageData({ relativePath, frontmatter, title: inferredTitle, description: writtenDescription }) {
    const url = canonicalUrl(relativePath)
    // VitePress は題名を Markdown として読み、<T> などをタグとみなして落とす
    const title = typeof frontmatter.title === 'string' ? frontmatter.title : inferredTitle
    if (url === undefined) {
      return { title }
    }
    const description = pageDescription(relativePath, title, writtenDescription)
    const meta = socialMeta({
      title: relativePath === 'index.md' ? SITE_TITLE : title || SITE_TITLE,
      description,
      url,
      siteName: SITE_TITLE,
      image: socialImage(frontmatter.thumbnail, DUMMY_THUMBNAIL, publicDir),
      ...(isPost(relativePath) && { article: { date: frontmatter.date } }),
    })
    return {
      title,
      description,
      // transformHead で足すと、サイト内のリンクで移ったときに前のページの値が残る
      frontmatter: {
        ...frontmatter,
        head: [...meta, ...(frontmatter.head ?? []), ['link', { rel: 'canonical', href: url }]],
      },
    }
  },
  // 書きかけの記事も pnpm dev で開けるよう、ビルドでだけ呼ばれるここで止める
  transformHead({ page, pageData }) {
    const problem = thumbnailProblem(pageData.frontmatter.thumbnail, publicDir)
    if (problem !== undefined) {
      throw new Error(`docs/${page} の ${problem}`)
    }
  },
  transformHtml(html, _id, { head, description }) {
    const contents = head.flatMap(([, { name, property, content }]): [string, string][] =>
      content === undefined ? [] : [[property ?? name, content]]
    )
    return rewriteMetaContents(html, new Map([...contents, ['description', description]]))
  },
  vite: {
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '../src'),
      },
    },
    plugins: [xPostEmbedPlugin(), ogpEmbedPlugin()],
  },
})
