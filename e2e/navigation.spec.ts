import type { Page } from "@playwright/test";
import { MAX_LATEST_POSTS } from "../docs/src/constants/post.ts";
import { canonicalLink, expect, firstHeading, open, publicUrl, servedShareTags, shareTags, siteTitle, test } from "./fixtures.ts";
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
  await expect(canonicalLink(page)).toHaveAttribute("href", publicUrl(path));
  await expect(firstHeading(page)).toBeVisible();
  expect(await shareTags(page), "直接開いたときと同じ meta タグ").toEqual(await servedShareTags(page, path));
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
      await page.locator('button[aria-controls="VPSidebarNav"]').click();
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

test("メニューの About から、同じタブで自己紹介のサイトへ移る", async ({ page, isMobile }) => {
  await open(page, "/");
  if (isMobile) {
    await page.locator("button.VPNavBarHamburger").click();
  }
  await page.getByRole("link", { name: "About", exact: true }).click();
  await expect(page).toHaveURL("https://pandam.dev/");
});

const nextLink = (page: Page) => page.getByRole("link", { name: "Next page" });
const previousLink = (page: Page) => page.getByRole("link", { name: "Previous page" });

for (const [index, newer] of posts.slice(0, -1).entries()) {
  const older = posts[index + 1];
  test(`前後の記事へのリンクで行き来できる: ${older.path} と ${newer.path}`, async ({ page }) => {
    await open(page, older.path);
    await nextLink(page).click();
    await expectOpened(page, newer);

    await open(page, newer.path);
    await previousLink(page).click();
    await expectOpened(page, older);
  });
}

test("一番古い記事に前の、一番新しい記事に次の記事へのリンクが無い", async ({ page }) => {
  await open(page, posts.at(-1)!.path);
  await expect(previousLink(page)).toHaveCount(0);
  await open(page, posts[0].path);
  await expect(nextLink(page)).toHaveCount(0);
});

// 検索の結果は 16 件で打ち切られるので、ほかの記事に無い語があればそれで探す
async function searchWord(page: Page, post: SitePage): Promise<string> {
  // 検索の索引に入るのは最初の見出しから後ろだけ
  const texts = await firstHeading(page)
    .locator("xpath=self::* | following-sibling::*")
    .allInnerTexts();
  const words = texts
    // 検索は空白と約物で区切ったあと、漢字・かなの並びをさらに単語に分け、どれかに当たれば結果に出す。
    // ここでは長い語を選びたいので、単語までは分けない。< と > は索引では &lt; と &gt; になっている
    .flatMap((text) => text.split(/[\s\p{P}<>]+/u))
    // リンクカードの中身は索引に入らない。Markdown に無い語を除けば外れる
    .filter((word) => word !== "" && post.markdown.includes(word))
    .sort((a, b) => b.length - a.length);
  const others = posts.filter((other) => other !== post);
  const word =
    words.find((word) => others.every((other) => !other.markdown.includes(word))) ?? words[0];
  expect(word, "検索に使える語").toBeDefined();
  return word;
}

for (const post of posts) {
  test(`検索で記事が見つかる: ${post.path}`, async ({ page }) => {
    await open(page, post.path);
    const word = await searchWord(page, post);

    await open(page, "/");
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("searchbox").fill(word);
    await page.locator(`#localsearch-list a[href^="${post.path}#"]`).first().click();
    await expectOpened(page, post);
  });
}

for (const path of ["/no-such-page", "/posts/no-such-post", "/tags/no-such-tag"]) {
  test.describe(`無いページ: ${path}`, () => {
    test.use({ missingPath: path });

    test("404 の表示になる", async ({ page }) => {
      await open(page, path, 404);
      await expect(page.getByRole("heading", { name: "PAGE NOT FOUND" })).toBeVisible();
      await expect(canonicalLink(page)).toHaveCount(0);
      await expect(page.locator("head meta:is([property], [name^='twitter:'])")).toHaveCount(0);
    });
  });
}
