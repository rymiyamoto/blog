import type { Plugin } from 'vite'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { bareUrls, replaceBareUrls } from '../../../scripts/lib/bare-urls.ts'
import { escapeAttribute } from '../../../scripts/lib/escape.ts'
import { addToCache, readCache } from '../../../scripts/lib/json-cache.ts'
import { parseXOembed, type XPost, type XPostCache, xPostId, xPostUrls } from '../../../scripts/lib/x-post.ts'

const CACHE_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../x-posts.json'
)

// 応答が無いとき 1 件ずつ待つとビルドが何分も止まり、一度に全部送ると X に断られるおそれがある
const MAX_CONCURRENT_FETCHES = 8

async function fetchXPost(id: string): Promise<XPost | null> {
  // 記事に書かれた URL のクエリを X に送らないよう、id だけで組み立てる
  const query = new URLSearchParams({ url: `https://x.com/i/status/${id}`, omit_script: '1', lang: 'ja', dnt: 'true' })
  try {
    const res = await fetch(`https://publish.x.com/oembed?${query}`, { signal: AbortSignal.timeout(8000) })
    return res.ok ? parseXOembed(await res.json()) : null
  } catch {
    return null
  }
}

export function xPostEmbedPlugin(cacheFile = CACHE_FILE): Plugin {
  const cache: XPostCache = readCache(cacheFile)
  // ブラウザ用とサーバー用の変換で結果が食い違うとハイドレーションがずれるので、失敗も覚えて次のビルドまで取り直さない
  const fetches = new Map<string, Promise<XPost | null>>()

  function load(id: string): Promise<XPost | null> {
    const known = fetches.get(id)
    if (known) return known
    const started = fetchXPost(id)
    fetches.set(id, started)
    return started
  }

  return {
    name: 'vitepress-x-post-embed',
    enforce: 'pre',

    async transform(code, id) {
      if (!id.endsWith('.md')) return null

      const postIds = [...xPostUrls(code).keys()]
      const missing = postIds.filter((postId) => !cache[postId])
      const fetched: XPostCache = {}
      for (let i = 0; i < missing.length; i += MAX_CONCURRENT_FETCHES) {
        await Promise.all(missing.slice(i, i + MAX_CONCURRENT_FETCHES).map(async (postId) => {
          const post = await load(postId)
          if (post) {
            fetched[postId] = post
          } else {
            this.warn(`X のポスト ${postId} を取れなかったので、リンクのままにします`)
          }
        }))
      }
      if (Object.keys(fetched).length > 0) {
        addToCache(cacheFile, fetched)
        Object.assign(cache, fetched)
      }

      const embeds = new Map<string, string>()
      for (const url of bareUrls(code)) {
        const postId = xPostId(url)
        if (postId === null || !cache[postId]) continue
        // 前の行が本文だと <p> の中に入り、<blockquote> を置けずにハイドレーションがずれるので、空行で切る
        embeds.set(url, `\n<XPost id="${postId}" post="${escapeAttribute(JSON.stringify(cache[postId]))}" />`)
      }
      return embeds.size === 0 ? null : replaceBareUrls(code, embeds)
    },
  }
}
