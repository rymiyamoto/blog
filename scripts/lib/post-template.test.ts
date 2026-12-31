import assert from "node:assert/strict";
import { it } from "node:test";
import { POST_TEMPLATE } from "./post-template.ts";

it("記事のひな形に、画像を用意しないとビルドが止まる thumbnail を入れない", () => {
  assert.match(POST_TEMPLATE, /^---\ntitle: /);
  assert.doesNotMatch(POST_TEMPLATE, /^thumbnail:/m);
});
