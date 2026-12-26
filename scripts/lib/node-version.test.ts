import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkNodeVersion } from "./node-version.ts";

describe("checkNodeVersion", () => {
  const RUNNING = "26.12.1";
  const tools = (line: string) => `[tools]\n${line}\n`;
  const PLAIN = tools('node = "26.12.1"');
  const same = /^一致/;
  const differs = /^版が違う/;
  const unreadable = /x\.y\.z として読めない/;
  const alias = /node の別名/;
  const missing = /node の行が見つからない.*node = "x\.y\.z" の 1 行で書く/;
  const cases: { name: string; miseToml: string; running?: string; message: RegExp }[] = [
    { name: "x.y.z", miseToml: PLAIN, message: same },
    { name: "単引用符", miseToml: tools("node = '26.12.1'"), message: same },
    { name: "空白なし", miseToml: tools('node="26.12.1"'), message: same },
    { name: "字下げと行末のコメント", miseToml: tools('  node = "26.12.1" # LTS'), message: same },
    { name: "引用符つきのキー", miseToml: tools('"node" = "26.12.1"'), message: same },
    { name: "単引用符つきのキー", miseToml: tools("'node' = \"26.12.1\""), message: same },
    { name: "CRLF", miseToml: PLAIN.replaceAll("\n", "\r\n"), message: same },
    {
      name: "見出しの空白とコメント",
      miseToml: ' [ tools ] # 道具\nnode = "26.12.1"\n',
      message: same,
    },
    {
      name: "ほかの表の node は見ない",
      miseToml: `min_version = "2026.4.27"\n[env]\nnode = "1.0.0"\n${PLAIN}[settings]\nnode = "2.0.0"\n[tools.go]\nnode = "3.0.0"\n`,
      message: same,
    },
    {
      name: "コメント行の node と見出しは見ない",
      miseToml: `${tools('# node = "1.0.0"\n# [env]')}node = "26.12.1"\n`,
      message: same,
    },
    {
      name: "node で始まる・終わる別のキーは見ない",
      miseToml: tools('node-build = "1.0.0"\nnode_x = "1.0.0"\n"npm:node" = "1"\nnode = "26.12.1"'),
      message: same,
    },

    { name: "パッチが 1 つ下", miseToml: PLAIN, running: "26.12.0", message: differs },
    { name: "パッチが 1 つ上", miseToml: PLAIN, running: "26.12.2", message: differs },
    { name: "動いている版の前方だけ一致", miseToml: PLAIN, running: "26.12.10", message: differs },
    { name: "マイナーが違う", miseToml: PLAIN, running: "26.13.1", message: differs },
    { name: "メジャーが違う", miseToml: PLAIN, running: "24.12.1", message: differs },

    { name: "x", miseToml: tools('node = "26"'), message: unreadable },
    { name: "x.y", miseToml: tools('node = "26.12"'), message: unreadable },
    { name: "x.y.z.w", miseToml: tools('node = "26.12.1.0"'), message: unreadable },
    { name: "区切りが点でない", miseToml: tools('node = "26-12-1"'), message: unreadable },
    { name: "先頭に v", miseToml: tools('node = "v26.12.1"'), message: unreadable },
    { name: "プレリリース", miseToml: tools('node = "26.12.1-rc.1"'), message: unreadable },
    { name: "範囲 (^)", miseToml: tools('node = "^26.12.1"'), message: unreadable },
    { name: "範囲 (>=)", miseToml: tools('node = ">=26.12.1"'), message: unreadable },
    { name: "latest", miseToml: tools('node = "latest"'), message: unreadable },
    { name: "lts", miseToml: tools('node = "lts"'), message: unreadable },
    { name: "空文字列", miseToml: tools('node = ""'), message: unreadable },
    { name: "値なし", miseToml: tools("node ="), message: unreadable },
    { name: "配列", miseToml: tools('node = ["26.12.1"]'), message: unreadable },
    { name: "複数行の配列", miseToml: tools('node = [\n  "26.12.1",\n]'), message: unreadable },
    {
      name: "インラインテーブル",
      miseToml: tools('node = { version = "26.12.1" }'),
      message: unreadable,
    },
    { name: "ドットつきのキー", miseToml: tools('node.version = "26.12.1"'), message: unreadable },
    { name: "引用符なし", miseToml: tools("node = 26.12.1"), message: unreadable },
    { name: "引用符の種類が違う", miseToml: tools("node = \"26.12.1'"), message: unreadable },
    { name: "値の後ろに余分", miseToml: tools('node = "26.12.1" "x"'), message: unreadable },

    { name: "空のファイル", miseToml: "", message: missing },
    { name: "[tools] に node の行なし", miseToml: tools('go = "1.27.5"'), message: missing },
    { name: "node がコメントだけ", miseToml: tools('# node = "26.12.1"'), message: missing },
    { name: "表の外の node", miseToml: 'node = "26.12.1"\n[tools]\n', message: missing },
    { name: "ほかの表の node だけ", miseToml: '[tools]\n[env]\nnode = "26.12.1"\n', message: missing },
    { name: "[tools.node] の表", miseToml: '[tools.node]\nversion = "26.12.1"\n', message: missing },
    { name: "[[tools]]", miseToml: '[[tools]]\nnode = "26.12.1"\n', message: missing },
    {
      name: "最上位の tools のインラインテーブル",
      miseToml: 'tools = { node = "26.12.1" }\n',
      message: missing,
    },
    { name: "最上位の tools.node", miseToml: 'tools.node = "26.12.1"\n', message: missing },
    { name: '["tools"]', miseToml: '["tools"]\nnode = "26.12.1"\n', message: missing },
    { name: "見出しがコメント", miseToml: '# [tools]\nnode = "26.12.1"\n', message: missing },

    {
      name: "node が複数",
      miseToml: tools('node = "26.12.1"\nnode = "26.12.1"'),
      message: /node が複数ある/,
    },
    {
      name: "node が引用符つきのキーと重複",
      miseToml: tools('node = "26.12.1"\n"node" = "24.0.0"'),
      message: /node が複数ある/,
    },
    {
      name: "nodejs を併記",
      miseToml: tools('node = "26.12.1"\nnodejs = "26.13.1"'),
      message: alias,
    },
    {
      name: "nodejs を先に併記",
      miseToml: tools('nodejs = "26.13.1"\nnode = "26.12.1"'),
      message: alias,
    },
    {
      name: "二重引用符つきの nodejs を併記",
      miseToml: tools('node = "26.12.1"\n"nodejs" = "26.13.1"'),
      message: alias,
    },
    {
      name: "単引用符つきの nodejs を併記",
      miseToml: tools("node = \"26.12.1\"\n'nodejs' = \"26.13.1\""),
      message: alias,
    },
    {
      name: "core:node を併記",
      miseToml: tools('node = "26.12.1"\n"core:node" = "26.13.1"'),
      message: alias,
    },
    {
      name: "単引用符つきの core:node を併記",
      miseToml: tools("node = \"26.12.1\"\n'core:node' = \"26.13.1\""),
      message: alias,
    },
    {
      name: "引用符なしの core:node を併記",
      miseToml: tools('node = "26.12.1"\ncore:node = "26.13.1"'),
      message: alias,
    },
    {
      name: "core:nodejs を併記",
      miseToml: tools('node = "26.12.1"\n"core:nodejs" = "26.13.1"'),
      message: alias,
    },
    {
      name: "ドットつきの nodejs を併記",
      miseToml: tools('node = "26.12.1"\nnodejs.version = "26.13.1"'),
      message: alias,
    },
    {
      name: "[tools.nodejs] を併記",
      miseToml: `${PLAIN}[tools.nodejs]\nversion = "26.13.1"\n`,
      message: alias,
    },
    {
      name: '[tools."core:node"] を併記',
      miseToml: `${PLAIN}[tools."core:node"]\nversion = "26.13.1"\n`,
      message: alias,
    },
    {
      name: "字下げした nodejs を併記",
      miseToml: tools('node = "26.12.1"\n  nodejs = "26.13.1"'),
      message: alias,
    },
    {
      name: "[tools.nodejs] の後ろにほかの表",
      miseToml: `${PLAIN}[tools.nodejs]\nversion = "26.13.1"\n[settings]\n`,
      message: alias,
    },
    {
      name: '[tools."core:nodejs"] を併記',
      miseToml: `${PLAIN}[tools."core:nodejs"]\nversion = "26.13.1"\n`,
      message: alias,
    },
    {
      name: "[tools.'core:node'] を併記",
      miseToml: `${PLAIN}[tools.'core:node']\nversion = "26.13.1"\n`,
      message: alias,
    },
    {
      name: "字下げした [tools.nodejs] を併記",
      miseToml: `${PLAIN}  [tools.nodejs]\n  version = "26.13.1"\n`,
      message: alias,
    },
    {
      name: "見出しの中に空白のある [ tools . nodejs ] を併記",
      miseToml: `${PLAIN}[ tools . nodejs ]\nversion = "26.13.1"\n`,
      message: alias,
    },
    { name: "nodejs だけ", miseToml: tools('nodejs = "26.12.1"'), message: alias },
    {
      name: "ほかの表の nodejs は見ない",
      miseToml: `[env]\nnodejs = "1.0.0"\n${PLAIN}[settings]\nnodejs = "2.0.0"\n[settings.nodejs]\n`,
      message: same,
    },
    {
      name: "別名に似た別のキーは見ない",
      miseToml: tools(
        '# nodejs = "1"\nnodejs-x = "1"\n"npm:nodejs" = "1"\n"core:node-x" = "1"\nnode = "26.12.1"',
      ),
      message: same,
    },
    {
      name: "別名で始まる別の表は見ない",
      miseToml: `${PLAIN}[tools.nodejs-x]\nversion = "1"\n`,
      message: same,
    },
    {
      name: "[tools] が複数",
      miseToml: `${PLAIN}[env]\n[tools]\ngo = "1.27.5"\n`,
      message: /\[tools\] が複数ある/,
    },
    {
      name: '複数行の文字列 (""") の中の [tools]',
      miseToml: `[env]\nA = """\n${PLAIN}"""\n`,
      message: /複数行の文字列/,
    },
    {
      name: "複数行の文字列 (''') の中の [tools]",
      miseToml: `[env]\nA = '''\n${PLAIN}'''\n`,
      message: /複数行の文字列/,
    },
  ];
  for (const { name, miseToml, running = RUNNING, message } of cases) {
    it(name, () => {
      const result = checkNodeVersion(miseToml, running);
      assert.match(result.message, message);
      assert.equal(result.ok, message === same);
    });
  }
});
