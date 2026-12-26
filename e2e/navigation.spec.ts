import type { Page } from "@playwright/test";
import { MAX_LATEST_POSTS } from "../docs/src/constants/post.ts";
import { expect, firstHeading, open, siteTitle, test } from "./fixtures.ts";
import { posts, type SitePage, tagPath, tags } from "./site.ts";

const latestPosts = posts.slice(0, MAX_LATEST_POSTS);

const cards = (page: Page) => page.locator(".post-card");

async function expectCards(page: Page, expected: SitePage[]): Promise<void> {
  await expect(cards(page).getByRole("heading")).toHaveText(expected.map((post) => post.title));
  const paths = await cards(page)
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(paths).toEqual(expected.map((post) => post.path));
}

async function expectOpened(page: Page, { path, title }: Pick<SitePage, "path" | "title">) {
  await expect(page).toHaveURL((url) => url.pathname === path);
  await expect(page).toHaveTitle(siteTitle(title));
  await expect(firstHeading(page)).toBeVisible();
}

test(`トップに最新記事が新しい順に最大 ${MAX_LATEST_POSTS} 件並ぶ`, async ({ page }) => {
  await open(page, "/");
  await expectCards(page, latestPosts);
});

for (const post of latestPosts) {
  test(`トップのカードから記事が開く: ${post.path}`, async ({ page }) => {
    await open(page, "/");
    await cards(page).locator(`a[href="${post.path}"]`).click();
    await expectOpened(page, post);
  });
}

for (const tag of tags) {
  test(`メニューからタグのページへ行け、そのタグの記事が全部出る: ${tag}`, async ({
    page,
    isMobile,
  }) => {
    await open(page, "/");
    if (isMobile) {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
    }
    await page
      .getByRole("navigation", { name: "Sidebar Navigation" })
      .getByRole("link", { name: tag, exact: true })
      .click();
    await expectOpened(page, { path: tagPath(tag), title: `${tag} の記事一覧` });
    await expectCards(
      page,
      posts.filter((post) => post.tags.includes(tag)),
    );
  });
}

for (const { name, label, order } of [
  { name: "次", label: "Next page", order: posts.toReversed() },
  { name: "前", label: "Previous page", order: posts },
]) {
  test(`${name}の記事へのリンクで端から端までたどれる`, async ({ page }) => {
    const [start, ...rest] = order;
    await open(page, start.path);
    for (const post of rest) {
      // 題名は本文より先に変わる。リンクの文字が次の記事のものになるのを待たないと、前の記事のリンクを押しうる
      await page.getByRole("link", { name: `${label} ${post.title}` }).click();
      await expectOpened(page, post);
    }
    await expect(page.getByRole("link", { name: label })).toHaveCount(0);
  });
}

for (const post of posts) {
  test(`検索で記事が見つかる: ${post.path}`, async ({ page }) => {
    // 検索の索引に入るのは title ではなく本文の見出しなので、見出しで探す
    await open(page, post.path);
    const heading = (await firstHeading(page).innerText()).replaceAll("\u200b", "").trim();

    await open(page, "/");
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("searchbox").fill(heading);
    await page.locator(`#localsearch-list a[href^="${post.path}#"]`).first().click();
    await expectOpened(page, post);
  });
}

test.describe("無いページ", () => {
  test.use({ allowedErrors: [/the server responded with a status of 404/] });

  for (const path of ["/no-such-page", "/posts/no-such-post", "/tags/no-such-tag"]) {
    test(`404 の表示になる: ${path}`, async ({ page }) => {
      await open(page, path, 404);
      await expect(page.getByRole("heading", { name: "PAGE NOT FOUND" })).toBeVisible();
    });
  }
});
