import { defineConfig } from 'vitepress'
import path from 'path'
import { getAllTags } from '../src/utils/tags.ts'
import { ogpEmbedPlugin } from './plugins/ogpEmbed.ts'
import { xPostEmbedPlugin } from './plugins/xPostEmbed.ts'
import { escapeHtml } from '../../scripts/lib/escape.ts'
import { canonicalUrl, publicUrl, SITE_URL } from '../../scripts/lib/site-url.ts'

const tagItems = getAllTags().map(tag => ({
  // VitePress はサイドバーの文字を v-html で出す
  text: escapeHtml(String(tag)),
  link: `/tags/${tag}`
}))

export default defineConfig({
  lang: 'ja',
  title: 'パンダムの徒然なる日記',
  titleTemplate: ':title - パンダムの徒然なる日記',
  description: 'エンジニアチックなことや、ただ趣味やオタクなことを何でも雑に書くブログです',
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
        link: '/about',
        target: '_self',
      },
    ],
    sidebar: [
      {
        text: 'エンジニアチックなことや、ただ趣味やオタクなことを何でも雑に書くブログです'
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
  transformPageData({ relativePath, frontmatter }) {
    const canonical = canonicalUrl(relativePath)
    return {
      // VitePress は題名を Markdown として読み、<T> などをタグとみなして落とす
      ...(typeof frontmatter.title === 'string' && { title: frontmatter.title }),
      // transformHead で足すと、サイト内のリンクで移ったときに前のページの値が残る
      ...(canonical !== undefined && {
        frontmatter: {
          ...frontmatter,
          head: [...(frontmatter.head ?? []), ['link', { rel: 'canonical', href: canonical }]],
        },
      }),
    }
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
