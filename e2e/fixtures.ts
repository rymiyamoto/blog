import { test as base, expect, type Page } from "@playwright/test";

type Fixtures = {
  allowedErrors: RegExp[];
  isolated: void;
  noErrors: void;
};

export const test = base.extend<Fixtures>({
  allowedErrors: [[], { option: true }],

  // 外のサイトの都合で落ちないよう、外部への通信は空の応答に差し替える。
  // 止める (abort) とコンソールにエラーが出て、サイト自身のエラーと見分けにくくなる
  isolated: [
    async ({ context, baseURL }, use) => {
      const origin = new URL(baseURL!).origin;
      await context.route(
        (url) => url.origin !== origin,
        (route) =>
          route.fulfill({
            status: 200,
            headers: { "access-control-allow-origin": "*" },
            contentType: route.request().resourceType() === "stylesheet" ? "text/css" : "text/plain",
            body: "",
          }),
      );
      await use();
    },
    { auto: true },
  ],

  noErrors: [
    async ({ page, allowedErrors }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(`${error.stack ?? error}`));
      page.on("console", (message) => {
        if (message.type() === "error") {
          errors.push(`${message.text()} (${message.location().url})`);
        }
      });
      await use();
      const unexpected = errors.filter((error) => !allowedErrors.some((allowed) => allowed.test(error)));
      expect(unexpected, "ページとコンソールのエラー").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const siteTitle = (title: string) => `${title} - パンダムの徒然なる日記`;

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
