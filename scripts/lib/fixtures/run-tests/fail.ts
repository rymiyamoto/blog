// scripts/lib/run-tests.test.ts が scripts/run-tests.ts に渡す、落ちるテストのファイル
import { test } from "node:test";

test("落ちる", () => {
  throw new Error("落ちるテスト");
});
