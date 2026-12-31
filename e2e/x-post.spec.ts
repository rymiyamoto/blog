import type { Page } from "@playwright/test";
import { xPostUrls } from "../scripts/lib/x-post.ts";
import { expect, open, siteTitle, test } from "./fixtures.ts";
import { pages, type SitePage } from "./site.ts";

const WIDGETS_URL = "https://platform.twitter.com/widgets.js";

type Call = { id: string; theme: string; lang: string; dnt: boolean };
type FakeWindow = typeof window & { calls: Call[]; hold: boolean; releases: (() => void)[] };

const postIds = (markdown: string) => [...xPostUrls(markdown).keys()];
const withPosts = pages.filter(({ markdown }) => postIds(markdown).length > 0);
const withoutPosts = pages.filter(({ markdown }) => postIds(markdown).length === 0);
const [first, second] = withPosts;

const FAKE_WIDGETS = `
  window.calls = [];
  window.releases = [];
  window.twttr = {
    ready: (callback) => callback(window.twttr),
    widgets: {
      async createTweet(id, target, options) {
        window.calls.push({ id, ...options });
        if (window.hold) await new Promise((resolve) => window.releases.push(resolve));
        if (window.gone) return undefined;
        const widget = document.createElement("div");
        widget.className = "fake-tweet";
        widget.dataset.theme = options.theme;
        widget.textContent = id;
        target.append(widget);
        return widget;
      },
    },
  };
`;

/** widgets.js を差し替え、読み込みの回数を数える。 */
async function fakeWidgets(page: Page, body: string | null = FAKE_WIDGETS): Promise<() => number> {
  let loads = 0;
  await page.route(WIDGETS_URL, (route) => {
    loads++;
    return body === null
      ? route.abort()
      : route.fulfill({ contentType: "application/javascript", body });
  });
  return () => loads;
}

/** 記事の中の位置に左右されないよう、本文を画面の外まで下げる。 */
const pushContentDown = (page: Page) =>
  page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(".vp-doc { padding-top: 5000px; }");
    document.adoptedStyleSheets = [sheet];
  });

const xPosts = (page: Page) => page.locator(".x-post");
const texts = (page: Page) => page.locator(".x-post-text");
const embeds = (page: Page) => page.locator(".fake-tweet");
const calls = (page: Page) => page.evaluate(() => (window as FakeWindow).calls);
const setFlag = (page: Page, flag: "hold" | "gone") =>
  page.addInitScript((name) => Object.assign(window, { [name]: true }), flag);

async function scrollThroughPosts(page: Page): Promise<void> {
  for (const post of await xPosts(page).all()) {
    await post.scrollIntoViewIfNeeded();
  }
}

/** 文書を読み直さずに移る。VitePress がページの中のリンクのクリックを拾う。 */
async function moveTo(page: Page, { path, title, markdown }: SitePage): Promise<void> {
  await page.evaluate((href) => {
    const link = document.createElement("a");
    link.href = href;
    document.body.append(link);
    link.click();
    link.remove();
  }, path);
  await expect(page).toHaveTitle(siteTitle(title));
  await expect(xPosts(page)).toHaveCount(postIds(markdown).length);
}

/** 止めていた埋め込みを、後から始めたものから順に終わらせる。 */
const releaseNewestFirst = (page: Page) =>
  page.evaluate(async () => {
    for (const release of (window as FakeWindow).releases.reverse()) {
      release();
      await new Promise((resolve) => setTimeout(resolve));
    }
  });

const toggleTheme = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLElement>(".VPSwitchAppearance")!.click());

test("近づくまで読み込まず、近づいたら dnt を付けて埋め込む", async ({ page }) => {
  const loads = await fakeWidgets(page);
  await pushContentDown(page);
  await open(page, first.path);
  await expect(texts(page).first()).toBeAttached();
  // 読み込みが始まるなら終わっているころまで待つ
  await page.waitForLoadState("networkidle");
  expect(loads()).toBe(0);

  await scrollThroughPosts(page);
  await expect(embeds(page)).toHaveCount(await xPosts(page).count());
  await expect(texts(page).first()).toBeHidden();
  expect(loads()).toBe(1);
  const made = await calls(page);
  expect(new Set(made.map(({ id }) => id))).toEqual(new Set(postIds(first.markdown)));
  expect(made.filter(({ dnt, lang }) => !dnt || lang !== "ja")).toEqual([]);
});

test("ポストの無いページでは読み込まない", async ({ page }) => {
  const loads = await fakeWidgets(page);
  await open(page, withoutPosts[0].path);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForLoadState("networkidle");
  await expect(page.locator(`script[src="${WIDGETS_URL}"]`)).toHaveCount(0);
  expect(loads()).toBe(0);
});

test.describe("スクリプトが動かない", () => {
  test.use({ javaScriptEnabled: false });

  test("本文とポストへのリンクが読める", async ({ page }) => {
    await page.goto(first.path);
    for (const [index, id] of postIds(first.markdown).entries()) {
      await expect(texts(page).nth(index)).toBeVisible();
      await expect(texts(page).nth(index).locator(`a[href$="/status/${id}"]`)).toHaveText(/\d+年\d+月\d+日/);
    }
  });
});

for (const { name, body, gone } of [
  { name: "空のスクリプトが返る", body: "", gone: false },
  { name: "ポストが消えている", body: FAKE_WIDGETS, gone: true },
]) {
  test(`${name}ときは本文が残る`, async ({ page }) => {
    const loads = await fakeWidgets(page, body);
    if (gone) await setFlag(page, "gone");
    await open(page, first.path);
    await scrollThroughPosts(page);
    await expect.poll(loads).toBe(1);
    await page.waitForLoadState("networkidle");
    await expect(texts(page).first()).toBeVisible();
    await expect(embeds(page)).toHaveCount(0);
  });
}

test.describe("スクリプトを遮断する", () => {
  test.use({ blockedUrl: WIDGETS_URL });

  test("本文が残り、読み込み直しもしない", async ({ page }) => {
    const loads = await fakeWidgets(page, null);
    await open(page, first.path);
    await scrollThroughPosts(page);
    await expect.poll(loads).toBe(1);
    await moveTo(page, second);
    await scrollThroughPosts(page);
    await page.waitForLoadState("networkidle");
    await expect(texts(page).first()).toBeVisible();
    expect(loads()).toBe(1);
  });
});

for (const { from, to } of [
  { from: "light", to: "dark" },
  { from: "dark", to: "light" },
] as const) {
  test(`テーマの切り替えに付いていく: ${from} から ${to}`, async ({ page }) => {
    const loads = await fakeWidgets(page);
    await page.emulateMedia({ colorScheme: from });
    await open(page, first.path);
    await xPosts(page).first().scrollIntoViewIfNeeded();
    const embed = xPosts(page).first().locator(".fake-tweet");
    await expect(embed).toHaveAttribute("data-theme", from);

    await toggleTheme(page);
    await expect(embed).toHaveCount(1);
    await expect(embed).toHaveAttribute("data-theme", to);
    expect(loads()).toBe(1);
  });
}

test("埋め込みを待つ間にテーマを変えても、変えた後の 1 つだけが残る", async ({ page }) => {
  await fakeWidgets(page);
  await setFlag(page, "hold");
  await page.emulateMedia({ colorScheme: "light" });
  await open(page, first.path);
  await xPosts(page).first().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => (window as FakeWindow).calls?.length > 0);
  await toggleTheme(page);
  const [firstId] = postIds(first.markdown);
  await expect
    .poll(async () => (await calls(page)).filter(({ id }) => id === firstId).map(({ theme }) => theme))
    .toEqual(["light", "dark"]);
  await releaseNewestFirst(page);
  const embed = xPosts(page).first().locator(".fake-tweet");
  await expect(embed).toHaveCount(1);
  await expect(embed).toHaveAttribute("data-theme", "dark");
});

test("ページを移っても読み込みは 1 回で、戻ればまた埋め込む", async ({ page }) => {
  const loads = await fakeWidgets(page);
  await open(page, first.path);
  for (const target of [second, withoutPosts[0], first]) {
    await scrollThroughPosts(page);
    await expect(embeds(page)).toHaveCount(await xPosts(page).count());
    await moveTo(page, target);
  }
  await scrollThroughPosts(page);
  await expect(embeds(page)).toHaveCount(await xPosts(page).count());
  expect(loads()).toBe(1);
});

test("埋め込みを待つ間に移ったページに、前のページの埋め込みが残らない", async ({ page }) => {
  await fakeWidgets(page);
  await setFlag(page, "hold");
  await open(page, first.path);
  await xPosts(page).first().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => (window as FakeWindow).calls?.length > 0);
  await moveTo(page, withoutPosts[0]);
  await releaseNewestFirst(page);
  await expect(embeds(page)).toHaveCount(0);
});
