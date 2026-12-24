// scripts/lib/run-tests.test.ts が scripts/run-tests.ts に渡す、skip と todo のテストしか無いファイル
import { test } from "node:test";

test.skip("飛ばす", () => {});
test.todo("あとで書く");
test("中で飛ばす", (t) => t.skip());
