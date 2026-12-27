import type { CheckResult } from "./release-age.ts";

// CRLF は mise と setup-node では読めるが、Cloudflare のビルドで読めるか分からないので落とす
const exactVersionRegex = /^(?<version>\d+\.\d+\.\d+)\n?$/;

// setup-node は範囲や latest なら幅のある版を入れ、空ならランナー付属の Node.js のまま進むので、
// 書いてある版と動いている版が同じかを確かめる。
export function checkNodeVersion(nodeVersion: string | undefined, running: string): CheckResult {
  if (nodeVersion === undefined) {
    return { ok: false, message: ".node-version が無い" };
  }
  const version = exactVersionRegex.exec(nodeVersion)?.groups?.version;
  if (version === undefined) {
    return {
      ok: false,
      message: `.node-version を x.y.z の 1 行 (改行は LF) として読めない: ${JSON.stringify(nodeVersion)}`,
    };
  }
  const detail = `.node-version の ${version}、動いている Node.js ${running}`;
  if (version !== running) {
    return { ok: false, message: `版が違う: ${detail}` };
  }
  return { ok: true, message: `一致: ${detail}` };
}

// mise はどちらも .node-version より優先する。.nvmrc は Cloudflare のビルドも読む
const otherVersionFiles = [".nvmrc", ".tool-versions"];

const tableRegex = /^\s*(?:\[(?<table>[^[\]]+)\]|\[\[(?<table>[^[\]]+)\]\])\s*(?:#.*)?$/;
const keyRegex = /^(?<key>[^=]+)=/;
// nodejs と core: つきは mise での node の別名。tools だけのキーはインラインテーブルで、中を行では読めない
const nodeKeyPathRegex = /^tools(?:$|\.(?:core:)?node(?:js)?(?:\.|$))/;

function normalizeKey(key: string): string {
  return key.replace(/[\s"']/g, "");
}

// CI は pnpm install をせずに動かすので、TOML の解析器を使わずに行ごとのキーだけを見る
function hasMiseNode(miseToml: string): boolean {
  let prefix = "";
  for (const line of miseToml.split("\n")) {
    const table = tableRegex.exec(line)?.groups?.table;
    if (table !== undefined) {
      prefix = `${normalizeKey(table)}.`;
      continue;
    }
    const key = keyRegex.exec(line)?.groups?.key ?? "";
    if (nodeKeyPathRegex.test(prefix + normalizeKey(key))) {
      return true;
    }
  }
  return false;
}

// mise は devEngines.runtime も .node-version より優先する
function hasDevEnginesNode(packageJson: string): boolean {
  const runtime = JSON.parse(packageJson).devEngines?.runtime ?? [];
  return [runtime].flat().some(({ name }) => name === "node");
}

export function checkNoOtherNodeVersion(files: {
  miseToml: string;
  packageJson: string;
  rootFiles: string[];
}): CheckResult {
  const found = otherVersionFiles.filter((file) => files.rootFiles.includes(file));
  if (hasMiseNode(files.miseToml)) {
    found.push("mise.toml の [tools] の node (または行で読めない tools = {…})");
  }
  if (hasDevEnginesNode(files.packageJson)) {
    found.push("package.json の devEngines.runtime の node");
  }
  if (found.length > 0) {
    return {
      ok: false,
      message: `Node.js の版は .node-version だけに書く。次を消す: ${found.join("、")}`,
    };
  }
  return { ok: true, message: "Node.js の版を書いた所は .node-version だけ" };
}
