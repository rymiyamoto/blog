import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkMiseReadsNodeVersion,
  checkNodeVersion,
  checkNoOtherNodeVersion,
} from "./node-version.ts";

describe("checkNodeVersion", () => {
  const RUNNING = "26.12.1";
  const same = /^一致/;
  const differs = /^バージョンが違う/;
  const unreadable = /x\.y\.z の 1 行 \(改行は LF\) として読めない/;
  const cases: { name: string; content?: string; running?: string; message: RegExp }[] = [
    { name: "x.y.z と改行", content: "26.12.1\n", message: same },
    { name: "末尾の改行なし", content: "26.12.1", message: same },

    { name: "パッチが 1 つ下", content: "26.12.1\n", running: "26.12.0", message: differs },
    { name: "パッチが 1 つ上", content: "26.12.1\n", running: "26.12.2", message: differs },
    { name: "前方だけ一致", content: "26.12.1\n", running: "26.12.10", message: differs },
    { name: "マイナーが違う", content: "26.12.1\n", running: "26.13.1", message: differs },
    { name: "メジャーが違う", content: "26.12.1\n", running: "24.12.1", message: differs },

    { name: "ファイルなし", message: /\.node-version が無い/ },
    { name: "空", content: "", message: unreadable },
    { name: "改行だけ", content: "\n", message: unreadable },
    { name: "x", content: "26\n", message: unreadable },
    { name: "x.y", content: "26.12\n", message: unreadable },
    { name: "x.y.z.w", content: "26.12.1.0\n", message: unreadable },
    { name: "区切りが点でない", content: "26-12-1\n", message: unreadable },
    { name: "先頭に v", content: "v26.12.1\n", message: unreadable },
    { name: "先頭に node", content: "node 26.12.1\n", message: unreadable },
    { name: "プレリリース", content: "26.12.1-rc.1\n", message: unreadable },
    { name: "範囲 (^)", content: "^26.12.1\n", message: unreadable },
    { name: "範囲 (>=)", content: ">=26.12.1\n", message: unreadable },
    { name: "latest", content: "latest\n", message: unreadable },
    { name: "lts/*", content: "lts/*\n", message: unreadable },
    { name: "CRLF", content: "26.12.1\r\n", message: unreadable },
    { name: "末尾の改行が 2 つ", content: "26.12.1\n\n", message: unreadable },
    { name: "複数行", content: "26.12.1\n24.0.0\n", message: unreadable },
    { name: "前にコメントの行", content: "# LTS\n26.12.1\n", message: unreadable },
    { name: "行末のコメント", content: "26.12.1 # LTS\n", message: unreadable },
    { name: "前に空白", content: " 26.12.1\n", message: unreadable },
    { name: "後ろに空白", content: "26.12.1 \n", message: unreadable },
    { name: "BOM", content: "\uFEFF26.12.1\n", message: unreadable },
  ];
  for (const { name, content, running = RUNNING, message } of cases) {
    it(name, () => {
      const result = checkNodeVersion(content, running);
      assert.match(result.message, message);
      assert.equal(result.ok, message === same);
    });
  }
});

describe("checkNoOtherNodeVersion", () => {
  const MISE = '[settings]\nidiomatic_version_file_enable_tools = ["pnpm", "node"]\n';
  const tools = (line: string) => `${MISE}[tools]\n${line}\n`;
  const devEngines = (runtime: unknown) => JSON.stringify({ devEngines: { runtime } });
  const mise = /mise\.toml の \[tools\] の node/;
  const cases: {
    name: string;
    miseToml?: string;
    packageJson?: string;
    rootFiles?: string[];
    found?: RegExp;
  }[] = [
    { name: "どこにも無い" },
    { name: "空の mise.toml", miseToml: "" },
    { name: "ほかのツールだけ", miseToml: tools('go = "1.27.5"') },
    {
      name: "名前の一部が node",
      miseToml: tools('node-build = "1"\nnodejs_x = "1"\n"npm:node" = "1"\nxnode = "1"'),
    },
    { name: "名前の一部が node のテーブル", miseToml: '[tools.node-build]\nversion = "1"\n' },
    { name: "名前の一部が node の [[ ]]", miseToml: '[[tools.nodejs-x]]\nversion = "1"\n' },
    { name: "ほかのテーブルの [[ ]] の node", miseToml: '[tools]\n[[env.node]]\nnode = "1"\n' },
    { name: "コメントの node", miseToml: tools('# node = "1"\n# [tools.node]\ngo = "1" # node = "1"') },
    { name: "ほかのテーブルの node", miseToml: `${tools('go = "1"')}[env]\nnode = "1"\n[settings.node]\n` },
    { name: "[tools] で終わるほかのテーブルの node", miseToml: '[env.tools]\nnode = "1"\n' },
    { name: "テーブルの外の node", miseToml: 'node = "1"\n[tools]\n' },

    { name: "node", miseToml: tools('node = "26.12.1"'), found: mise },
    { name: "ほかのツールの後の node", miseToml: tools('go = "1"\nnode = "1"'), found: mise },
    { name: "配列の後の node", miseToml: tools('go = [\n  "1",\n]\nnode = "1"'), found: mise },
    { name: "空白なし", miseToml: tools('node="1"'), found: mise },
    { name: "字下げ", miseToml: tools('  node = "1"'), found: mise },
    { name: "CRLF", miseToml: tools('node = "1"').replaceAll("\n", "\r\n"), found: mise },
    {
      name: "CRLF で見出しの行末にコメント",
      miseToml: '[tools] # ツール\r\nnode = "1"\r\n',
      found: mise,
    },
    {
      name: "CRLF で [[ ]] の行末にコメント",
      miseToml: '[[tools.node]] # ツール\r\nversion = "1"\r\n',
      found: mise,
    },
    { name: "引用符つき", miseToml: tools('"node" = "1"'), found: mise },
    { name: "単引用符つき", miseToml: tools("'node' = \"1\""), found: mise },
    { name: "配列", miseToml: tools('node = ["1"]'), found: mise },
    { name: "node.version", miseToml: tools('node.version = "1"'), found: mise },
    { name: "nodejs", miseToml: tools('nodejs = "1"'), found: mise },
    { name: "core:node", miseToml: tools('"core:node" = "1"'), found: mise },
    { name: "core:nodejs", miseToml: tools('"core:nodejs" = "1"'), found: mise },
    { name: "[tools.node]", miseToml: '[tools.node]\nversion = "1"\n', found: mise },
    { name: '[tools."core:node"]', miseToml: '[tools."core:node"]\nversion = "1"\n', found: mise },
    { name: "[ tools . nodejs ]", miseToml: '[ tools . nodejs ]\nversion = "1"\n', found: mise },
    { name: "[[tools.node]]", miseToml: '[[tools.node]]\nversion = "1"\n', found: mise },
    { name: "[[tools.nodejs]]", miseToml: '[[tools.nodejs]]\nversion = "1"\n', found: mise },
    { name: '[[tools."core:node"]]', miseToml: '[[tools."core:node"]]\nversion = "1"\n', found: mise },
    { name: "[[tools.'core:nodejs']]", miseToml: `[[tools.'core:nodejs']]\nversion = "1"\n`, found: mise },
    { name: "[[ ]] の字下げと空白と行末のコメント", miseToml: '  [[ tools . node ]] # [[ツール]]\nversion = "1"\n', found: mise },
    {
      name: "[[tools.go]] の後の [[tools.node]]",
      miseToml: '[[tools.go]]\nversion = "1"\n[[tools.node]]\nversion = "1"\n',
      found: mise,
    },
    {
      name: "]] で終わる配列の行の後の node",
      miseToml: tools('go = [[\n  "1"], [\n  ["1"]]\n]\nnode = "1"'),
      found: mise,
    },
    { name: "見出しの行末にコメント", miseToml: '[tools] # ツール\nnode = "1"\n', found: mise },
    { name: "見出しの字下げ", miseToml: '  [tools]\n  node = "1"\n', found: mise },
    { name: "見出しの行末のコメントに ]", miseToml: '[tools] # [ツール]\nnode = "1"\n', found: mise },
    {
      name: "[ ] で始まる配列の行の後の node",
      miseToml: tools('go = [\n  ["1"],\n]\nnode = "1"'),
      found: mise,
    },
    { name: '["tools"]', miseToml: '["tools"]\nnode = "1"\n', found: mise },
    { name: "最上位の tools.node", miseToml: 'tools.node = "1"\n', found: mise },
    { name: "インラインの tools", miseToml: 'tools = { node = "1" }\n', found: mise },

    { name: ".node-version だけ", rootFiles: [".node-version", "mise.toml"] },
    { name: ".nvmrc", rootFiles: [".node-version", ".nvmrc"], found: /消す: \.nvmrc$/ },
    { name: ".tool-versions", rootFiles: [".tool-versions"], found: /消す: \.tool-versions$/ },

    { name: "devEngines が packageManager だけ", packageJson: '{"devEngines":{"packageManager":{}}}' },
    { name: "devEngines の runtime が node 以外", packageJson: devEngines({ name: "bun" }) },
    { name: "devEngines の runtime", packageJson: devEngines({ name: "node" }), found: /devEngines/ },
    {
      name: "devEngines の runtime の配列",
      packageJson: devEngines([{ name: "bun" }, { name: "node" }]),
      found: /devEngines/,
    },
    {
      name: "複数の所",
      miseToml: tools('node = "1"'),
      packageJson: devEngines({ name: "node" }),
      rootFiles: [".nvmrc", ".tool-versions"],
      found: /\.nvmrc、\.tool-versions、mise\.toml.*、package\.json/,
    },
  ];
  for (const { name, miseToml = MISE, packageJson = "{}", rootFiles = [], found } of cases) {
    it(name, () => {
      const result = checkNoOtherNodeVersion({ miseToml, packageJson, rootFiles });
      assert.match(result.message, found ?? /\.node-version だけ$/);
      assert.equal(result.ok, found === undefined);
    });
  }
});

describe("checkMiseReadsNodeVersion", () => {
  const KEY = "idiomatic_version_file_enable_tools";
  const settings = (line: string) => `min_version = "2026.4.27"\n\n[settings]\n${line}\n`;
  const cases: { name: string; miseToml?: string; ok: boolean }[] = [
    { name: "node だけ", miseToml: settings(`${KEY} = ["node"]`), ok: true },
    { name: "node が先頭", miseToml: settings(`${KEY} = ["node", "pnpm"]`), ok: true },
    { name: "node が中ほど", miseToml: settings(`${KEY} = ["go", "node", "pnpm"]`), ok: true },
    { name: "node が末尾", miseToml: settings(`${KEY} = ["pnpm", "node"]`), ok: true },
    { name: "単引用符", miseToml: settings(`${KEY} = ['pnpm', 'node']`), ok: true },
    { name: "空白なし", miseToml: settings(`${KEY}=["pnpm","node"]`), ok: true },
    { name: "字下げと余分な空白", miseToml: settings(`  ${KEY}  =  [ "pnpm" , "node" ]  `), ok: true },
    { name: "末尾のカンマ", miseToml: settings(`${KEY} = ["pnpm", "node",]`), ok: true },
    { name: "行末のコメント", miseToml: settings(`${KEY} = ["node"] # [バージョン]`), ok: true },
    { name: "CRLF", miseToml: settings(`${KEY} = ["node"]`).replaceAll("\n", "\r\n"), ok: true },
    {
      name: "CRLF で見出しと設定の行末にコメント",
      miseToml: `[settings] # 設定\r\n${KEY} = ["node"] # バージョン\r\n`,
      ok: true,
    },
    { name: "[ ] と # を含むほかの文字列", miseToml: settings(`${KEY} = ["a[b]#", 'c"d', "node"]`), ok: true },
    { name: "ほかの設定の後", miseToml: settings(`jobs = 4\n${KEY} = ["node"]`), ok: true },
    { name: "ほかのテーブルの後の [settings]", miseToml: `[env]\nA = "1"\n${settings(`${KEY} = ["node"]`)}`, ok: true },

    { name: "mise.toml なし", ok: false },
    { name: "空の mise.toml", miseToml: "", ok: false },
    { name: "設定なし", miseToml: settings("jobs = 4"), ok: false },
    { name: "空の配列", miseToml: settings(`${KEY} = []`), ok: false },
    { name: "pnpm だけ", miseToml: settings(`${KEY} = ["pnpm"]`), ok: false },
    { name: "前方だけ一致", miseToml: settings(`${KEY} = ["node-build", "nodejs"]`), ok: false },
    { name: "後方だけ一致", miseToml: settings(`${KEY} = ["npm:node", "xnode"]`), ok: false },
    { name: "文字列の中の 'node'", miseToml: settings(`${KEY} = ["a,'node',b"]`), ok: false },
    { name: "文字列の前に余分", miseToml: settings(`${KEY} = [x "node"]`), ok: false },
    { name: "文字列の後ろに余分", miseToml: settings(`${KEY} = ["node" x]`), ok: false },
    { name: "カンマ抜け", miseToml: settings(`${KEY} = ["pnpm" "node"]`), ok: false },
    { name: "カンマが先頭", miseToml: settings(`${KEY} = [, "node"]`), ok: false },
    { name: "カンマが 2 つ続く", miseToml: settings(`${KEY} = ["node",, "pnpm"]`), ok: false },
    { name: "末尾のカンマが 2 つ", miseToml: settings(`${KEY} = ["node",,]`), ok: false },
    { name: "引用符の種類が違う", miseToml: settings(`${KEY} = ["node']`), ok: false },
    {
      name: "エスケープした引用符の間の 'node'",
      miseToml: settings(String.raw`${KEY} = ["a\",'node',\"b"]`),
      ok: false,
    },
    {
      name: "node の前の文字列のエスケープ",
      miseToml: settings(String.raw`${KEY} = ["a\n", "node"]`),
      ok: false,
    },
    {
      name: "末尾の文字列のエスケープ",
      miseToml: settings(String.raw`${KEY} = ["node", "a\"]`),
      ok: false,
    },
    { name: "配列の後ろに余分", miseToml: settings(`${KEY} = ["node"] x`), ok: false },
    { name: "引用符なし", miseToml: settings(`${KEY} = [node]`), ok: false },
    { name: "配列でない", miseToml: settings(`${KEY} = "node"`), ok: false },
    { name: "複数行の配列", miseToml: settings(`${KEY} = [\n  "node",\n]`), ok: false },
    { name: "コメントアウトされた行", miseToml: settings(`# ${KEY} = ["node"]`), ok: false },
    { name: "node がコメントの中", miseToml: settings(`${KEY} = ["pnpm"] # ["node"]`), ok: false },
    { name: "途中からコメント", miseToml: settings(`${KEY} = ["pnpm", # "node"]`), ok: false },
    { name: "名前の後ろが違うキー", miseToml: settings(`${KEY}_x = ["node"]`), ok: false },
    { name: "名前の前が違うキー", miseToml: settings(`x_${KEY} = ["node"]`), ok: false },
    { name: "逆の意味のキー", miseToml: settings('idiomatic_version_file_disable_tools = ["node"]'), ok: false },
    { name: "テーブルの外", miseToml: `${KEY} = ["node"]\n[settings]\n`, ok: false },
    { name: "ほかのテーブル", miseToml: `[settings]\n[env]\n${KEY} = ["node"]\n`, ok: false },
    { name: "[settings.node]", miseToml: `[settings.node]\n${KEY} = ["node"]\n`, ok: false },
    { name: "[settings] がコメント", miseToml: `# [settings]\n${KEY} = ["node"]\n`, ok: false },
  ];
  for (const { name, miseToml, ok } of cases) {
    it(name, () => {
      const result = checkMiseReadsNodeVersion(miseToml);
      assert.match(result.message, ok ? /読む設定になっている$/ : /\[settings\] の下に.*1 行で書く/);
      assert.equal(result.ok, ok);
    });
  }
});
