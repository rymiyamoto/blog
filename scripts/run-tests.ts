// node --test と同じようにテストを走らせ、当たるファイルが 0、またはテストが 0 件 (skip・todo だけも含む) の
// ファイルがあれば終了コード 1 にする (node --test はどちらでも成功する。規則は scripts/lib/test-run.ts)。
// glob はシェルに展開させず、引用符で囲んで渡す: node scripts/run-tests.ts "scripts/lib/*.test.ts"
import { globSync } from "node:fs";
import { relative } from "node:path";
import { run } from "node:test";
import { spec } from "node:test/reporters";
import { type TestCounts, testRunProblems } from "./lib/test-run.ts";

const patterns = process.argv.slice(2);
if (patterns.length === 0) {
  console.error('使い方: node scripts/run-tests.ts "<glob>"...');
  process.exit(2);
}

const files = globSync(patterns).sort();
const countsPerFile = new Map<string, TestCounts>();
let success = false;

function report(): void {
  const problems = testRunProblems(patterns, files, countsPerFile);
  for (const problem of problems) {
    console.error(`::error::${problem}`);
  }
  if (!success || problems.length > 0) {
    process.exitCode = 1;
  }
}

if (files.length === 0) {
  report();
} else {
  const stream = run({ files });
  // ファイルごとの集計は file 付きで、全体の集計は file 無しで最後に来る
  stream.on("test:summary", (event) => {
    if (event.file === undefined) {
      success = event.success;
    } else {
      countsPerFile.set(relative(process.cwd(), event.file), event.counts);
    }
  });
  stream.on("end", report);
  stream.compose(spec).pipe(process.stdout);
}
