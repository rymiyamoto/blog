import type { Plugin } from 'vite'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { bareUrls, replaceBareUrls } from '../../../scripts/lib/bare-urls.ts'
import { decodeHtmlEntities } from '../../../scripts/lib/html-entities.ts'
import { metaContent } from '../../../scripts/lib/meta-content.ts'
import { type OgpCache, type OgpData, serializeOgpCache } from '../../../scripts/lib/ogp-cache.ts'

const CACHE_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../ogp-cache.json'
)

function loadCache(file: string): OgpCache {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf-8'))
  } catch {}
  return {}
}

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

function escapeAttr(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r\n?|\n/g, '&#10;')
}

function escapeOgpValue(value: string) {
  return escapeAttr(decodeHtmlEntities(value))
}

export function ogpEmbedPlugin(cacheFile = CACHE_FILE): Plugin {
  const cache = loadCache(cacheFile)
  // 一時的に OGP を返さないページもあるので、題名の無い応答は保存せず、次のビルドで取り直す。
  const untitled: OgpCache = {}

  return {
    name: 'vitepress-ogp-embed',
    enforce: 'pre',

    async transform(code, id) {
      if (!id.endsWith('.md')) return null

      let cacheUpdated = false
      const cards = new Map<string, string>()
      for (const url of bareUrls(code)) {
        let ogp: OgpData | null = cache[url] ?? untitled[url] ?? null
        if (!ogp) {
          ogp = await fetchOgp(url)
          if (!ogp) continue

          if (ogp.title) {
            cache[url] = ogp
            cacheUpdated = true
          } else {
            untitled[url] = ogp
          }
        }

        cards.set(url, `<LinkCard url="${escapeAttr(url)}" title="${escapeOgpValue(ogp.title)}" description="${escapeOgpValue(ogp.description)}" image="${escapeOgpValue(ogp.image)}" />`)
      }

      if (cacheUpdated) fs.writeFileSync(cacheFile, serializeOgpCache(cache))
      if (cards.size === 0) return null

      return replaceBareUrls(code, cards)
    },
  }
}
