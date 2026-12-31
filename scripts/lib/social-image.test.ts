import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { type SocialImage, socialImage, thumbnailProblem } from "./social-image.ts";

const ORIGIN = "https://blog.pandam.dev";
const FALLBACK = "/images/icon.png";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000004b000000276", "hex");
const size = { width: 1200, height: 630 };
const fallback: SocialImage = { url: `${ORIGIN}${FALLBACK}`, size, isThumbnail: false };

describe("thumbnail", () => {
  let publicDir: string;
  before(() => {
    publicDir = mkdtempSync(join(tmpdir(), "social-image-"));
    for (const [path, bytes] of [
      [FALLBACK, PNG],
      ["/images/a.png", PNG],
      ["/images/写真 1&2#.png", PNG],
      ["/images/a.gif", Buffer.from("GIF89a")],
    ] as const) {
      mkdirSync(dirname(join(publicDir, path)), { recursive: true });
      writeFileSync(join(publicDir, path), bytes);
    }
  });
  after(() => rmSync(publicDir, { recursive: true }));

  const cases: { name: string; thumbnail: unknown; image: SocialImage; hasProblem?: boolean }[] = [
    { name: "項目が無い", thumbnail: undefined, image: fallback },
    { name: "値が無い", thumbnail: null, image: fallback },
    { name: "空文字", thumbnail: "", image: fallback },
    { name: "共通の画像を書いた", thumbnail: FALLBACK, image: fallback },
    { name: "ある画像", thumbnail: "/images/a.png", image: { url: `${ORIGIN}/images/a.png`, size, isThumbnail: true } },
    {
      name: "日本語・空白・記号",
      thumbnail: "/images/写真 1&2#.png",
      image: { url: `${ORIGIN}/images/%E5%86%99%E7%9C%9F%201%262%23.png`, size, isThumbnail: true },
    },
    {
      name: "大きさの分からない形式",
      thumbnail: "/images/a.gif",
      image: { url: `${ORIGIN}/images/a.gif`, size: undefined, isThumbnail: true },
    },
    {
      name: "外の画像",
      thumbnail: "https://example.com/写 真.png?a=1&b=2",
      image: { url: "https://example.com/%E5%86%99%20%E7%9C%9F.png?a=1&b=2", isThumbnail: true },
    },
    { name: "ファイルが無い", thumbnail: "/images/b.png", image: fallback, hasProblem: true },
    { name: "フォルダ", thumbnail: "/images", image: fallback, hasProblem: true },
    { name: "先頭に / が無い", thumbnail: "images/a.png", image: fallback, hasProblem: true },
    { name: "URL として読めない", thumbnail: "https://", image: fallback, hasProblem: true },
    { name: "文字列でない", thumbnail: 2026, image: fallback, hasProblem: true },
  ];
  for (const { name, thumbnail, image, hasProblem = false } of cases) {
    it(name, () => {
      assert.deepEqual(socialImage(thumbnail, FALLBACK, publicDir), image);
      const problem = thumbnailProblem(thumbnail, publicDir);
      assert.equal(problem !== undefined, hasProblem);
      assert.ok(problem === undefined || problem.includes(`「${thumbnail}」`));
    });
  }
});
