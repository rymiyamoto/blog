import type { Plugin } from 'vite'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { bareUrls, replaceBareUrls } from '../../../scripts/lib/bare-urls.ts'
import { decodeHtmlEntities } from '../../../scripts/lib/html-entities.ts'
import { metaContent } from '../../../scripts/lib/meta-content.ts'

const CACHE_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../ogp-cache.json'
)

// 取得した HTML に書かれたままの値で、実体参照は使うときに戻す。戻した値を保存すると、前から残っているキャッシュと区別できない。
type OgpData = { title: string; description: string; image: string }
type OgpCache = Record<string, OgpData>

function loadCache(): OgpCache {
  try {
    if (fs.existsSync(CACHE_FILE)) return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'))
  } catch {}
  return {}
}

function saveCache(cache: OgpCache): void {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2) + '\n')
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

export function ogpEmbedPlugin(): Plugin {
  const cache = loadCache()

  return {
    name: 'vitepress-ogp-embed',
    enforce: 'pre',

    async transform(code, id) {
      if (!id.endsWith('.md')) return null

      let cacheUpdated = false
      const cards = new Map<string, string>()
      for (const url of bareUrls(code)) {
        if (!cache[url]) {
          const ogp = await fetchOgp(url)
          if (ogp) { cache[url] = ogp; cacheUpdated = true }
        }
        const ogp = cache[url]
        if (!ogp) continue

        cards.set(url, `<LinkCard url="${escapeAttr(url)}" title="${escapeOgpValue(ogp.title)}" description="${escapeOgpValue(ogp.description)}" image="${escapeOgpValue(ogp.image)}" />`)
      }

      if (cacheUpdated) saveCache(cache)
      if (cards.size === 0) return null

      return replaceBareUrls(code, cards)
    },
  }
}
