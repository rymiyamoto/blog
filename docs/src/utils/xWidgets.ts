type Twttr = {
  ready(callback: (twttr: Twttr) => void): void
  widgets: {
    // 消えたポストや非公開のポストでは undefined になる
    createTweet(
      id: string,
      target: HTMLElement,
      options: { theme: 'light' | 'dark'; lang: string; dnt: boolean },
    ): Promise<HTMLElement | undefined>
  }
}

declare global {
  interface Window {
    twttr?: Twttr
  }
}

// platform.x.com は、ここへ転送するだけ
const SCRIPT_URL = 'https://platform.twitter.com/widgets.js'

let loading: Promise<Twttr | null> | undefined

/** X の埋め込み用のスクリプトを読み込む。遮断されたときは null になり、開き直すまで読み込み直さない。 */
export function loadXWidgets(): Promise<Twttr | null> {
  loading ??= new Promise((resolve) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.twttr?.ready ? window.twttr.ready(resolve) : resolve(null))
    script.onerror = () => resolve(null)
    document.head.append(script)
  })
  return loading
}
