import type { Page } from "@playwright/test";
import { SITE_URL } from "../scripts/lib/site-url.ts";
import { canonicalLink, expect, firstHeading, metaContent, open, publicUrl, siteTitle, test } from "./fixtures.ts";
import { pages } from "./site.ts";

// Vue は解決できないコンポーネントを、本番ビルドでは何も言わずに未知の要素として出す
const unresolvedComponents = (page: Page) =>
  page
    .locator(".vp-doc *")
    .evaluateAll((elements) =>
      elements
        .filter((el) => el instanceof HTMLUnknownElement || el.localName.includes("-"))
        .map((el) => el.localName),
    );

const brokenImages = (page: Page) =>
  page.locator("img").evaluateAll(async (elements) => {
    const images = (elements as HTMLImageElement[]).filter(
      // リンクカードの画像は外部の OGP の値しだいなので見ない
      (img) => !img.closest(".link-card") && new URL(img.src).origin === location.origin,
    );
    const results = await Promise.all(
      images.map((img) => {
        img.loading = "eager";
        return img.decode().then(
          () => [],
          () => [img.src],
        );
      }),
    );
    return results.flat();
  });

const brokenLinks = (page: Page) =>
  page.locator("a[href]").evaluateAll(async (elements) => {
    const urls = [...new Set((elements as HTMLAnchorElement[]).map((el) => el.href))]
      .map((href) => new URL(href))
      .filter((url) => url.origin === location.origin);
    const results = await Promise.all(
      urls.map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) return [`${response.status} ${url}`];
        if (url.hash === "") return [];
        const target = new DOMParser().parseFromString(await response.text(), "text/html");
        const id = decodeURIComponent(url.hash.slice(1));
        return target.getElementById(id) ? [] : [`飛び先の見出しが無い ${url}`];
      }),
    );
    return results.flat();
  });

const overflowWidth = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });

for (const { path, title } of pages) {
  test(`ページの表示に問題が無い: ${decodeURIComponent(path)}`, async ({ page }) => {
    await open(page, path);
    await expect.soft(page).toHaveTitle(siteTitle(title));
    await expect.soft(canonicalLink(page)).toHaveAttribute("href", publicUrl(path));
    await expect.soft(firstHeading(page)).toBeVisible();
    await expect.soft(firstHeading(page)).toHaveText(/[^\s\u200b]/);
    expect.soft(await unresolvedComponents(page), "登録されていないコンポーネント").toEqual([]);
    expect.soft(await brokenImages(page), "読み込めないサイト内の画像").toEqual([]);
    expect.soft(await brokenLinks(page), "切れているサイト内のリンク").toEqual([]);
    expect.soft(await overflowWidth(page), "横にはみ出した幅 (px)").toBe(0);
  });
}

for (const { path, title, thumbnail } of pages) {
  test(`SNS のカード用のタグがそろっている: ${decodeURIComponent(path)}`, async ({ page, request }) => {
    await open(page, path);
    const isPost = path.startsWith("/posts/");
    const expected = {
      "og:title": path === "/" ? "パンダムの徒然なる日記" : title,
      "og:url": publicUrl(path),
      "og:site_name": "パンダムの徒然なる日記",
      "og:locale": "ja_JP",
      "og:type": isPost ? "article" : "website",
      "twitter:card": thumbnail ? "summary_large_image" : "summary",
      ...(isPost && { "article:published_time": path.slice("/posts/".length) }),
    };
    for (const [key, content] of Object.entries(expected)) {
      await expect.soft(metaContent(page, key)).toHaveAttribute("content", content);
    }
    await expect.soft(metaContent(page, "article:published_time")).toHaveCount(isPost ? 1 : 0);

    // 複数あると getAttribute が失敗するので、1 つだけであることも確かめられる
    const description = await metaContent(page, "description").getAttribute("content");
    expect.soft(description).toMatch(/\S/);
    await expect.soft(metaContent(page, "og:description")).toHaveAttribute("content", description!);

    const image = await metaContent(page, "og:image").getAttribute("content");
    // 外のサイトの都合で落ちないよう、外の画像は取りに行かない
    if (/^https?:\/\//i.test(thumbnail ?? "")) {
      expect(image).toMatch(/^https?:\/\//);
      return;
    }
    expect(image).toMatch(new RegExp(`^${SITE_URL}/`));
    const response = await request.get(image!.slice(SITE_URL.length));
    expect(response.headers()["content-type"]).toMatch(/^image\//);
  });
}

// Playwright は通信を差し替えている間、ページからの favicon.ico の取得を必ず失敗させるので、ページの外から取る
test("ファビコンが読み込める", async ({ page, request }) => {
  await open(page, "/");
  const href = await page.locator('link[rel="icon"]').getAttribute("href");
  await expect(await request.get(href!)).toBeOK();
});

test("サイトマップに全ページの公開 URL だけが載る", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url);
  expect(urls.sort()).toEqual(pages.map(({ path }) => publicUrl(path)).sort());
});
