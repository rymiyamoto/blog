import type { CheckResult } from "./release-age.ts";

// TOML の解析器を入れずに済ませるため、[tools] の表の `node = "x.y.z"` の行だけを読む。
// それ以外の書き方 (配列・インラインテーブル・範囲・[tools.node] など) は読めないものとして落とす。
const headerRegex = /^[ \t]*\[/;
const toolsHeaderRegex = /^[ \t]*\[[ \t]*tools[ \t]*\][ \t]*(?:#.*)?$/;
const nodeKeyRegex = /^[ \t]*(?:node|"node"|'node')[ \t]*(?<rest>[.=].*)$/;
// mise はこれらも node として扱い、node と並べると後に書いた側の版を使う
const aliasKeyRegex = /^[ \t]*(?<quote>["']?)(?:nodejs|core:node(?:js)?)\k<quote>[ \t]*[.=]/;
const aliasHeaderRegex =
  /^[ \t]*\[[ \t]*tools[ \t]*\.[ \t]*(?<quote>["']?)(?:nodejs|core:node(?:js)?)\k<quote>[ \t]*\]/;
const exactVersionRegex =
  /^=[ \t]*(?<quote>["'])(?<version>\d+\.\d+\.\d+)\k<quote>[ \t]*(?:#.*)?$/;

function readMiseNodeVersion(miseToml: string): { version: string } | string {
  // 複数行の文字列の中身は、行だけを見ると表の見出しやキーと区別できない
  if (/"""|'''/.test(miseToml)) {
    return "mise.toml に複数行の文字列があり、行ごとに読めない";
  }
  let inTools = false;
  let toolsCount = 0;
  let hasAlias = false;
  const values: string[] = [];
  for (const line of miseToml.split(/\r?\n/)) {
    if (headerRegex.test(line)) {
      inTools = toolsHeaderRegex.test(line);
      toolsCount += inTools ? 1 : 0;
      hasAlias ||= aliasHeaderRegex.test(line);
      continue;
    }
    hasAlias ||= inTools && aliasKeyRegex.test(line);
    const rest = inTools ? nodeKeyRegex.exec(line)?.groups?.rest : undefined;
    if (rest !== undefined) {
      values.push(rest);
    }
  }
  if (toolsCount > 1) {
    return "mise.toml に [tools] が複数ある";
  }
  if (hasAlias) {
    return "mise.toml の [tools] に node の別名 (nodejs・core:node) がある。node だけにする";
  }
  if (values.length === 0) {
    return 'mise.toml の [tools] の下に node の行が見つからない。[tools] の見出しの下に node = "x.y.z" の 1 行で書く';
  }
  if (values.length > 1) {
    return "mise.toml の [tools] に node が複数ある";
  }
  const version = exactVersionRegex.exec(values[0])?.groups?.version;
  if (version === undefined) {
    return `mise.toml の [tools] の node を引用符つきの x.y.z として読めない: node ${values[0]}`;
  }
  return { version };
}

// setup-node は node が配列や version の無いテーブルなどだと警告だけでランナー付属の Node.js のまま進み、
// 範囲や latest なら幅のある版を入れるので、書いてある版と動いている版が同じかを確かめる。
export function checkNodeVersion(miseToml: string, running: string): CheckResult {
  const mise = readMiseNodeVersion(miseToml);
  if (typeof mise === "string") {
    return { ok: false, message: mise };
  }
  const detail = `mise.toml の node ${mise.version}、動いている Node.js ${running}`;
  if (mise.version !== running) {
    return { ok: false, message: `版が違う: ${detail}` };
  }
  return { ok: true, message: `一致: ${detail}` };
}
