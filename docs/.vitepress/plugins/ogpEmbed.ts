import type { Plugin } from 'vite'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { replaceBareUrls } from '../../../scripts/lib/bare-urls.ts'
import { escapeAttribute } from '../../../scripts/lib/escape.ts'
import { decodeHtmlEntities } from '../../../scripts/lib/html-entities.ts'
import { addToCache, readCache } from '../../../scripts/lib/json-cache.ts'
import { metaContent } from '../../../scripts/lib/meta-content.ts'
import { linkCardUrls, type OgpCache, type OgpData, removeUnusedXPosts } from '../../../scripts/lib/ogp-cache.ts'

const CACHE_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../ogp-cache.json'
)

async function fetchOgp(url: string): Promise<OgpData | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OGP-fetcher/1.0)' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const html = await res.text()

    return {
      title: metaContent(html, 'og:title') || html.match(/<title[^<>]*>([^<]+)/i)?.[1]?.trim() || '',
      description: metaContent(html, 'og:description') || metaContent(html, 'description'),
      image: metaContent(html, 'og:image'),
    }
  } catch {
    return null
  }
}

function escapeOgpValue(value: string) {
  return escapeAttribute(decodeHtmlEntities(value))
}

export function ogpEmbedPlugin(cacheFile = CACHE_FILE): Plugin {
  const cache: OgpCache = readCache(cacheFile)
  // 一時的に OGP を返さないページもあるので、題名の無い応答は保存せず、次のビルドで取り直す。
  const untitled: OgpCache = {}

  return {
    name: 'vitepress-ogp-embed',
    enforce: 'pre',

    buildStart() {
      removeUnusedXPosts(cacheFile)
    },

    async transform(code, id) {
      if (!id.endsWith('.md')) return null

      const fetched: OgpCache = {}
      const cards = new Map<string, string>()
      for (const url of linkCardUrls(code)) {
        let ogp: OgpData | null = cache[url] ?? fetched[url] ?? untitled[url] ?? null
        if (!ogp) {
          ogp = await fetchOgp(url)
          if (!ogp) continue

          if (ogp.title) {
            fetched[url] = ogp
          } else {
            untitled[url] = ogp
          }
        }

        cards.set(url, `<LinkCard url="${escapeAttribute(url)}" title="${escapeOgpValue(ogp.title)}" description="${escapeOgpValue(ogp.description)}" image="${escapeOgpValue(ogp.image)}" />`)
      }

      if (Object.keys(fetched).length > 0) {
        addToCache(cacheFile, fetched)
        Object.assign(cache, fetched)
      }
      if (cards.size === 0) return null

      return replaceBareUrls(code, cards)
    },
  }
}
