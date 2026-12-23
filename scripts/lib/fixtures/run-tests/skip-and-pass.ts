// scripts/lib/run-tests.test.ts が scripts/run-tests.ts に渡す、skip のテストと走るテストが 1 件ずつのファイル
import { test } from "node:test";

test.skip("飛ばす", () => {});
test("通る", () => {});
