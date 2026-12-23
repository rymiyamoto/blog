// node --test と同じようにテストを走らせ、当たるファイルが 0、またはテストが 0 件のファイルがあれば
// 終了コード 1 にする (node --test はどちらでも成功する。規則は scripts/lib/test-run.ts)。
// glob はシェルに展開させず、引用符で囲んで渡す: node scripts/run-tests.ts "scripts/lib/*.test.ts"
import { globSync } from "node:fs";
import { relative } from "node:path";
import { run } from "node:test";
import { spec } from "node:test/reporters";
import { testRunProblems } from "./lib/test-run.ts";

const patterns = process.argv.slice(2);
if (patterns.length === 0) {
  console.error('使い方: node scripts/run-tests.ts "<glob>"...');
  process.exit(2);
}

const files = globSync(patterns).sort();
const testsPerFile = new Map<string, number>();
let success = false;

function report(): void {
  const problems = testRunProblems(patterns, files, testsPerFile);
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
      testsPerFile.set(relative(process.cwd(), event.file), event.counts.tests);
    }
  });
  stream.on("end", report);
  stream.compose(spec).pipe(process.stdout);
}
