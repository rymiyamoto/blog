import { test as base, expect, type Page, type Request } from "@playwright/test";
import { SITE_URL } from "../scripts/lib/site-url.ts";

type Fixtures = {
  missingPath: string | undefined;
  blockedUrl: string | undefined;
  isolated: void;
  noErrors: void;
};

// 記事の画像と同じファイルなら、読み込めないのはサイトの不備なので含めない
const isOnlyInLinkCards = (request: Request) =>
  request
    .frame()
    .evaluate((url) => {
      const images = [...document.images].filter((img) => img.src === url);
      return images.length > 0 && images.every((img) => img.closest(".link-card"));
    }, request.url())
    // 評価の途中で文書ごと切り替わる (goto など) と失敗する。そのときは元の文書の通信も取り消されている。
    // サイト内のリンクのクリックでは文書が残るので、ここには来ない
    .catch(() => false);

export const test = base.extend<Fixtures>({
  missingPath: [undefined, { option: true }],
  blockedUrl: [undefined, { option: true }],

  // 外のサイトの都合で落ちないよう、外部への通信とリンクカードの画像は空の応答に差し替える。
  // リンクカードの画像は、リンク先の og:image が相対パスだとこのサイトへの通信になる。
  // 止める (abort) とコンソールにエラーが出て、サイト自身のエラーと見分けにくくなる
  isolated: [
    async ({ context, baseURL }, use) => {
      const origin = new URL(baseURL!).origin;
      await context.route("**", async (route, request) => {
        const type = request.resourceType();
        if (
          new URL(request.url()).origin === origin &&
          !(type === "image" && (await isOnlyInLinkCards(request)))
        ) {
          return route.fallback();
        }
        await route.fulfill({
          status: 200,
          headers: { "access-control-allow-origin": "*" },
          contentType: type === "stylesheet" ? "text/css" : "text/plain",
          body: "",
        });
      });
      await use();
    },
    { auto: true },
  ],

  noErrors: [
    async ({ page, baseURL, missingPath, blockedUrl }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(`${error.stack ?? error}`));
      page.on("console", (message) => {
        if (message.type() === "error") {
          errors.push(`${message.text()} (${message.location().url})`);
        }
      });
      await use();
      const allowed = [
        missingPath &&
          `Failed to load resource: the server responded with a status of 404 (Not Found) (${new URL(missingPath, baseURL)})`,
        blockedUrl && `Failed to load resource: net::ERR_FAILED (${blockedUrl})`,
      ];
      expect(
        errors.filter((error) => !allowed.includes(error)),
        "ページとコンソールのエラー",
      ).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const siteTitle = (title: string) => `${title} - パンダムの徒然なる日記`;

export const canonicalLink = (page: Page) => page.locator('link[rel="canonical"]');

export const publicUrl = (path: string) => `${SITE_URL}${path}`;

const SHARE_TAGS = 'head meta:is([name="description"], [name^="twitter:"], [property])';

/** 今のページの、description と SNS のカード用の meta タグ。 */
export const shareTags = (page: Page) =>
  page.locator(SHARE_TAGS).evaluateAll((elements) => elements.map((el) => el.outerHTML).sort());

/** 配信される HTML に書かれている、description と SNS のカード用の meta タグ。 */
export const servedShareTags = (page: Page, path: string) =>
  page.evaluate(
    async ([url, selector]) => {
      const html = await (await fetch(url)).text();
      const served = new DOMParser().parseFromString(html, "text/html");
      return [...served.querySelectorAll(selector)].map((el) => el.outerHTML).sort();
    },
    [path, SHARE_TAGS],
  );

export const metaContent = (page: Page, key: string) =>
  page.locator(`head meta:is([name="${key}"], [property="${key}"])`);

export async function open(page: Page, path: string, status = 200): Promise<void> {
  const response = await page.goto(path);
  expect(response?.status(), path).toBe(status);
  // __vue_app__ はマウントが終わると Vue が付ける。それより前だと、クリックが効かず実行時のエラーも出そろわない
  await page.waitForFunction(() => {
    const app = document.querySelector("#app");
    return app !== null && "__vue_app__" in app;
  });
}

export const firstHeading = (page: Page) => page.locator(".vp-doc").locator("h1, h2").first();
