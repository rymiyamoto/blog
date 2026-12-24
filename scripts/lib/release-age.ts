// renovate.json の vulnerabilityAlerts.minimumReleaseAge と pnpm-workspace.yaml の minimumReleaseAge が
// 同じ長さかを確かめる。Renovate の脆弱性の更新がこれより早く PR を作ると、pnpm が新しすぎる版を拒んで
// lockfile を作れない。

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
const YEAR_MS = 365.25 * DAY_MS;

// renovate@45.49.8 の lib/util/pretty-time.ts の toMs と、その中で使う ms@2.1.3 の parse を写したもの。
// Renovate は読めない値を 0 (待たない) として黙って進めるので、ここでは null を返して検査を落とす。
const splitRegex = /(?<part>.*?[a-z]+)/;
const monthRegex = /^(?<months>\d+)\s*(?:months?|M)$/;
const msRegex =
  /^(-?(?:\d+)?\.?\d+) *(milliseconds?|msecs?|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|years?|yrs?|y)?$/i;

function msParse(spec: string): number | undefined {
  if (spec.length > 100) {
    return undefined;
  }
  const match = msRegex.exec(spec);
  if (!match) {
    return undefined;
  }
  const n = Number.parseFloat(match[1]);
  switch ((match[2] ?? "ms").toLowerCase()) {
    case "years":
    case "year":
    case "yrs":
    case "yr":
    case "y":
      return n * YEAR_MS;
    case "weeks":
    case "week":
    case "w":
      return n * WEEK_MS;
    case "days":
    case "day":
    case "d":
      return n * DAY_MS;
    case "hours":
    case "hour":
    case "hrs":
    case "hr":
    case "h":
      return n * HOUR_MS;
    case "minutes":
    case "minute":
    case "mins":
    case "min":
    case "m":
      return n * MINUTE_MS;
    case "seconds":
    case "second":
    case "secs":
    case "sec":
    case "s":
      return n * SECOND_MS;
    default:
      return n;
  }
}

export function renovateDurationToMs(time: string): number | null {
  const specs = time
    .split(splitRegex)
    .map((x) => x.trim())
    .filter((x) => x.length > 0)
    .map((spec) => spec.replace(monthRegex, (_, months: string) => `${Number(months) * 30} days`));
  if (specs.length === 0) {
    return null;
  }
  let total = 0;
  for (const spec of specs) {
    const millis = msParse(spec);
    if (millis === undefined || Number.isNaN(millis)) {
      return null;
    }
    total += millis;
  }
  return total;
}

export type CheckResult = { ok: true; message: string } | { ok: false; message: string };

function readVulnerabilityAlertsAge(renovateJson: string): { ms: number; raw: string } | string {
  let config: unknown;
  try {
    config = JSON.parse(renovateJson);
  } catch (err) {
    return `renovate.json を JSON として読めない: ${(err as Error).message}`;
  }
  const alerts = (config as { vulnerabilityAlerts?: unknown } | null)?.vulnerabilityAlerts;
  if (typeof alerts !== "object" || alerts === null) {
    return "renovate.json に vulnerabilityAlerts が無い";
  }
  const raw = (alerts as { minimumReleaseAge?: unknown }).minimumReleaseAge;
  if (raw === undefined) {
    return "renovate.json に vulnerabilityAlerts.minimumReleaseAge が無い";
  }
  if (typeof raw !== "string") {
    return `renovate.json の vulnerabilityAlerts.minimumReleaseAge が文字列でない: ${JSON.stringify(raw)}`;
  }
  const ms = renovateDurationToMs(raw);
  if (ms === null) {
    return `renovate.json の vulnerabilityAlerts.minimumReleaseAge を Renovate の規則で読めない: ${JSON.stringify(raw)}`;
  }
  return { ms, raw };
}

// YAML の解析器を入れずに済ませるため、最上位の `minimumReleaseAge: <整数>` の行だけを読む。
// それ以外の書き方 (引用符・フロー形式・アンカーなど) は読めないものとして落とす。
const workspaceLineRegex = /^minimumReleaseAge[ \t]*:(?<value>.*)$/gm;

function readPnpmMinutes(workspaceYaml: string): { minutes: number } | string {
  const lines = [...workspaceYaml.matchAll(workspaceLineRegex)];
  if (lines.length === 0) {
    return "pnpm-workspace.yaml の最上位に minimumReleaseAge が無い";
  }
  if (lines.length > 1) {
    return "pnpm-workspace.yaml に minimumReleaseAge が複数ある";
  }
  const value = (lines[0].groups?.value ?? "").replace(/(^|[ \t])#.*$/, "").trim();
  if (value === "" || value === "~" || value === "null") {
    return "pnpm-workspace.yaml の minimumReleaseAge が null";
  }
  if (!/^\d+$/.test(value)) {
    return `pnpm-workspace.yaml の minimumReleaseAge を分の整数として読めない: ${JSON.stringify(value)}`;
  }
  return { minutes: Number(value) };
}

export function checkReleaseAge(renovateJson: string, workspaceYaml: string): CheckResult {
  const renovate = readVulnerabilityAlertsAge(renovateJson);
  if (typeof renovate === "string") {
    return { ok: false, message: renovate };
  }
  const pnpm = readPnpmMinutes(workspaceYaml);
  if (typeof pnpm === "string") {
    return { ok: false, message: pnpm };
  }
  const pnpmMs = pnpm.minutes * MINUTE_MS;
  const detail = `renovate.json の vulnerabilityAlerts.minimumReleaseAge ${JSON.stringify(renovate.raw)} (${renovate.ms / MINUTE_MS} 分)、pnpm-workspace.yaml の minimumReleaseAge ${pnpm.minutes} 分`;
  if (renovate.ms !== pnpmMs) {
    return { ok: false, message: `長さが違う: ${detail}` };
  }
  return { ok: true, message: `一致: ${detail}` };
}

// matchUpdateTypes が lockFileMaintenance に当たらないと言い切れるか。Renovate は要素を glob (大文字小文字を
// 区別しない)・正規表現として読むので、否定 (!major)・glob (*、lock*)・正規表現 (/^lock/)・大文字小文字の違い
// (LockFileMaintenance) は lockFileMaintenance にも当たりうる。英字だけの字面どおりの更新の種類を並べ、
// 大文字小文字を区別せずに lockFileMaintenance を含まないときだけ当たらないとみなす。
// 空の matchUpdateTypes は何にも当たらず、ルールとして意味が無いので書き間違いとして落とす。
function excludesLockFileMaintenance(types: unknown): boolean {
  if (!Array.isArray(types) || types.length === 0) {
    return false;
  }
  return types.every(
    (type) =>
      typeof type === "string" &&
      /^[A-Za-z]+$/.test(type) &&
      type.toLowerCase() !== "lockfilemaintenance",
  );
}

// extends に書いてよいプリセット。プリセットの中身は Renovate が取ってきて展開するまで分からず、ここでは
// 展開しないので、中身を確かめたものだけを並べる。
const KNOWN_PRESETS: readonly string[] = [
  "config:recommended",
  ":semanticCommits",
  ":semanticCommitTypeAll(chore)",
];

// 待つ期間を表すキー。stabilityDays は古い名前で、Renovate は読み込むときに minimumReleaseAge に書き換える
// (lib/config/migrations/custom/stability-days-migration.ts)。書き換えは minimumReleaseAge が null か無いときに
// 起きるので、minimumReleaseAge: null と並べて書いても stabilityDays の側が勝つ。
const AGE_KEYS = ["minimumReleaseAge", "stabilityDays"] as const;

// Renovate (45.49.8) が読み込むときにルールへ書き換える古いキー。言語のキー (js など) は matchCategories の
// ルールに (lib/config/migration.ts)、packages・pathRules・packageFiles は packageRules に移す
// (lib/config/migrations/custom/。packageFiles のパスは includePaths に移る)。書き換えた先は外のルールとつながり、
// 検査で写しきれないので中身を見ずに落とす。
// 書き換えは値がオブジェクトや並びのときだけ起きるので、constraints の node: "22" のような値は落とさない。
const LEGACY_KEYS: readonly string[] = [
  "docker",
  "dotnet",
  "golang",
  "java",
  "js",
  "node",
  "php",
  "python",
  "ruby",
  "rust",
  "packages",
  "pathRules",
  "packageFiles",
];

// Renovate (45.49.8) がルールの中から別のルールに分ける、更新の種類ごとのブロック (lib/config/massage.ts)。
// 分けたルールは外の matchUpdateTypes にその種類を足したものになる。
const UPDATE_TYPE_BLOCKS = ["major", "minor", "patch", "pin", "digest", "rollback"] as const;

// lockfile の作り直し (lockFileMaintenance) には版の公開日が無く、全体の minimumReleaseAge を引き継ぐと
// renovate/stability-days が保留のまま残る (PR が作られないこともある) ので、待たない設定のままかを確かめる。
// Renovate は lockFileMaintenance の設定の後に packageRules を当てるので、matchUpdateTypes で
// lockFileMaintenance を外していないルールが minimumReleaseAge を持つと上書きされる。ほかの match* でも
// 外れうるが、Renovate の照合を写さずに済むよう matchUpdateTypes だけで判断する。
export function checkLockFileMaintenanceAge(renovateJson: string): CheckResult {
  let config: unknown;
  try {
    config = JSON.parse(renovateJson);
  } catch (err) {
    return { ok: false, message: `renovate.json を JSON として読めない: ${(err as Error).message}` };
  }

  const preset = unknownPreset(config, "");
  if (preset !== null) {
    return {
      ok: false,
      message: `renovate.json の ${preset.path} の ${JSON.stringify(preset.value)} は確かめていないプリセット。プリセットが lockFileMaintenance を待つ設定に戻さないことを確かめてから、scripts/lib/release-age.ts の KNOWN_PRESETS に足す`,
    };
  }

  const age = field(field(config, "lockFileMaintenance"), "minimumReleaseAge");
  if (age !== null) {
    return {
      ok: false,
      message: `renovate.json の lockFileMaintenance.minimumReleaseAge が null でない: ${JSON.stringify(age) ?? "無し"}`,
    };
  }

  return (
    findForceWait(config, "", false) ??
    findWait(config, "") ?? {
      ok: true,
      message: "lockFileMaintenance は待たない (minimumReleaseAge: null)",
    }
  );
}

type Failure = { ok: false; message: string };

const join = (path: string, key: string) => (path === "" ? key : `${path}.${key}`);

// どの深さの packageRules と lockFileMaintenance も見て、lockFileMaintenance を待たせうるものを返す。
// マネージャーごとの設定 (npm など) は全体に重なり、lockFileMaintenance の中の packageRules も
// lockFileMaintenance の更新に当たるので、場所で絞らない。vulnerabilityAlerts は脆弱性の更新にだけ
// 重なる (lib/workers/repository/updates/flatten.ts) ので外す。packageRules 以外の配列の中は Renovate が
// 設定として重ねないので見ない。
function findWait(node: unknown, path: string): Failure | null {
  if (typeof node !== "object" || node === null || Array.isArray(node)) {
    return null;
  }
  const legacy = legacyKey(node, path);
  if (legacy !== null) {
    return legacy;
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "vulnerabilityAlerts") {
      continue;
    }
    const keyPath = join(path, key);
    let found: Failure | null = null;
    if (key === "packageRules" && Array.isArray(value)) {
      for (const [i, rule] of value.entries()) {
        found = findRuleWait(rule, `${keyPath}[${i}]`);
        if (found !== null) {
          break;
        }
      }
    } else {
      if (key === "lockFileMaintenance") {
        found = lockFileMaintenanceWait(value, keyPath);
      }
      found ??= findWait(value, keyPath);
    }
    if (found !== null) {
      return found;
    }
  }
  return null;
}

// 入れ子の packageRules は、Renovate が外と内のルールを重ねて平らにする (lib/config/migration.ts)。重ね方は
// キーごとに違い (matchUpdateTypes は並べてつなぐ、lockFileMaintenance: true は { enabled: true } として
// 中身ごと重ねる、など)、検査で写しきれないので、入れ子の中では待つ期間と lockFileMaintenance を書かせない。
function findRuleWait(rule: unknown, path: string): Failure | null {
  const legacy = legacyKey(rule, path) ?? unclearUpdateTypes(rule, path);
  if (legacy !== null) {
    return legacy;
  }
  if (Array.isArray(field(rule, "packageRules"))) {
    return nestedRuleWait(rule, path);
  }
  const types = field(rule, "matchUpdateTypes");
  if (excludesLockFileMaintenance(types)) {
    return null;
  }
  if (types !== undefined) {
    for (const key of UPDATE_TYPE_BLOCKS) {
      const found = ruleAgeWait(field(rule, key), `${path}.${key}`);
      if (found !== null) {
        return found;
      }
    }
  }
  return ruleAgeWait(rule, path) ?? findWait(rule, path);
}

// lockFileMaintenance に当たりうるルールに待つ期間が書いてあれば、落とす理由を返す。
function ruleAgeWait(rule: unknown, path: string): Failure | null {
  for (const key of AGE_KEYS) {
    const ruleAge = field(rule, key);
    if (ruleAge === undefined || ruleAge === null) {
      continue;
    }
    return (
      staleZero(`${path} の ${key}`, key, ruleAge) ?? {
        ok: false,
        message: `renovate.json の ${path} の ${key} ${JSON.stringify(ruleAge)} が lockFileMaintenance にも当たる。matchUpdateTypes に lockFileMaintenance 以外の更新の種類 (major など) を字面どおりに並べて絞る (lockFileMaintenance は大文字小文字を区別せずに当たるとみなす)`,
      }
    );
  }
  return null;
}

// 外のルールの値も matchUpdateTypes も内のルールへ重なるので、どの段のルールも matchUpdateTypes にかかわらず
// 落とす。lockFileMaintenance は値の形 (true・false・null・中身) で重なり方が変わるので、キーがあれば落とす。
// 更新の種類ごとのブロックも、つながった matchUpdateTypes を引き継ぐので同じに扱う。
function nestedRuleWait(rule: unknown, path: string): Failure | null {
  // 配列のルールは Renovate の設定の誤りで、そのまま辿ると添字をキーとして読んでしまう
  if (typeof rule !== "object" || rule === null || Array.isArray(rule)) {
    return null;
  }
  const legacy = unclearUpdateTypes(rule, path);
  if (legacy !== null) {
    return legacy;
  }
  const places: [string, unknown][] = [
    [path, rule],
    ...UPDATE_TYPE_BLOCKS.map((key): [string, unknown] => [`${path}.${key}`, field(rule, key)]),
  ];
  for (const [at, node] of places) {
    for (const key of [...AGE_KEYS, "lockFileMaintenance"]) {
      const value = field(node, key);
      if (value === undefined || (value === null && key !== "lockFileMaintenance")) {
        continue;
      }
      return {
        ok: false,
        message: `renovate.json の ${at} の ${key} ${JSON.stringify(value)} が入れ子の packageRules の中にある。入れ子の packageRules の中では待つ期間と lockFileMaintenance を書かない (Renovate の重ね方を検査で再現しきれないため)`,
      };
    }
  }
  const nested = field(rule, "packageRules");
  if (Array.isArray(nested)) {
    for (const [i, inner] of nested.entries()) {
      const found = nestedRuleWait(inner, `${path}.packageRules[${i}]`);
      if (found !== null) {
        return found;
      }
    }
  }
  // マネージャーの設定などほかのキーの中も探す。内のルールは上で調べ終えている。packageRules ごと渡すと段ごとに
  // 辿り直し、時間が段の数の 2 の累乗で増える。
  const { packageRules: _, ...rest } = rule as Record<string, unknown>;
  return findWait(rest, path);
}

// ブロックや入れ子の packageRules に書き直すとまた落ちうるので、どこに書いてあっても一番上へ案内する。
// includePaths は一番上かマネージャーの設定でしか効かず、場所を変えると対象のファイルが変わる。
function legacyHint(key: string): string {
  if (key === "packageFiles") {
    return (
      "パスは同じ場所の includePaths に書く (ルールの中では効かないので消す)。" +
      "ファイルごとの設定は、一番上の packageRules に matchFileNames で絞った別のルールとして書く。外側の絞り込み (matchManagers・matchUpdateTypes など) も写す"
    );
  }
  const isRules = key === "packages" || key === "pathRules";
  const rule = isRules ? "別のルール" : ` matchCategories: ["${key}"] の別のルール`;
  return `Renovate が読み込むときにルールへ書き換えるので、一番上の packageRules に${rule}として書く。外側の絞り込み (matchManagers・matchUpdateTypes など) も写す`;
}

// 古いキーが設定として書いてあれば、落とす理由を返す。
function legacyKey(node: unknown, path: string): Failure | null {
  for (const key of LEGACY_KEYS) {
    const value = field(node, key);
    if (typeof value !== "object" || value === null) {
      continue;
    }
    return {
      ok: false,
      message: `renovate.json の ${join(path, key)} は古いキー。${legacyHint(key)}`,
    };
  }
  return null;
}

// Renovate はルールの updateTypes を matchUpdateTypes に改名し (lib/config/migrations/custom/package-rules-migration.ts)、
// 両方あれば後に書いたほうが勝つ。force とブロックの matchUpdateTypes は外のものを上書きし、ブロックの古いキーと
// packageRules は、ブロックを分けた後にもう一度かかる移行でルールに開かれて、外の matchUpdateTypes とつながる。
// どれもルールの matchUpdateTypes だけを見ても絞れているか分からないので、中身を見ずに落とす。
function unclearUpdateTypes(rule: unknown, path: string): Failure | null {
  if (field(rule, "updateTypes") !== undefined) {
    return {
      ok: false,
      message: `renovate.json の ${path}.updateTypes は古いキー。matchUpdateTypes で書く`,
    };
  }
  const misplaced: [string, unknown][] = [
    ["force.matchUpdateTypes", field(field(rule, "force"), "matchUpdateTypes")],
  ];
  for (const key of UPDATE_TYPE_BLOCKS) {
    const block = field(rule, key);
    const legacy = legacyKey(block, `${path}.${key}`);
    if (legacy !== null) {
      return legacy;
    }
    misplaced.push(
      [`${key}.matchUpdateTypes`, field(block, "matchUpdateTypes")],
      [`${key}.force.matchUpdateTypes`, field(field(block, "force"), "matchUpdateTypes")],
      [`${key}.packageRules`, field(block, "packageRules")],
    );
  }
  const found = misplaced.find(([, value]) => value !== undefined);
  if (found === undefined) {
    return null;
  }
  return {
    ok: false,
    message: `renovate.json の ${path}.${found[0]} は、ルールの matchUpdateTypes の絞り込みを変えることがある。ルールを分けて、それぞれの直下の matchUpdateTypes で絞る`,
  };
}

// 待つ期間が書いてあれば、落とす理由を返す。null か無ければ null。
function lockFileMaintenanceWait(lockFileMaintenance: unknown, path: string): Failure | null {
  for (const key of AGE_KEYS) {
    const value = field(lockFileMaintenance, key);
    if (value !== undefined && value !== null) {
      return (
        staleZero(`${path}.${key}`, key, value) ?? {
          ok: false,
          message: `renovate.json の ${path}.${key} ${JSON.stringify(value)} が lockFileMaintenance を待たせることがある。消すか null にする`,
        }
      );
    }
  }
  return null;
}

// 設定を重ねるたびに force の中身が最後に上書きされる (lib/config/utils.ts の mergeChildConfig) ので、
// lockFileMaintenance の null も上書きしうる。どの深さの force も、中のルールの matchUpdateTypes も見ずに落とす。
// force の lockFileMaintenance は外のものと混ざらず丸ごと置き換わるので、中にも minimumReleaseAge: null が要る。
function findForceWait(node: unknown, path: string, inForce: boolean): Failure | null {
  if (Array.isArray(node)) {
    for (const [i, item] of node.entries()) {
      const found = findForceWait(item, `${path}[${i}]`, inForce);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }
  if (typeof node !== "object" || node === null) {
    return null;
  }
  for (const [key, value] of Object.entries(node)) {
    if (inForce && (AGE_KEYS as readonly string[]).includes(key) && value !== null) {
      return (
        staleZero(`${path} の ${key}`, key, value) ?? {
          ok: false,
          message: `renovate.json の ${path} の ${key} ${JSON.stringify(value)} は force の中にある。force の中身はどの設定より後に重なり lockFileMaintenance も待たせるので、待つ期間を書かない`,
        }
      );
    }
    const found = findForceWait(value, join(path, key), inForce || key === "force");
    if (found !== null) {
      return found;
    }
    if (inForce && key === "lockFileMaintenance" && field(value, "minimumReleaseAge") !== null) {
      return {
        ok: false,
        message: `renovate.json の ${join(path, key)} ${JSON.stringify(value)} は force の中にあり、外の lockFileMaintenance を置き換える。消すか、中に minimumReleaseAge: null を書く`,
      };
    }
  }
  return null;
}

// Renovate は stabilityDays: 0 を minimumReleaseAge: null に書き換えるので待たないが、古いキーは消して
// minimumReleaseAge で書かせる。
function staleZero(at: string, key: string, value: unknown): Failure | null {
  if (key !== "stabilityDays" || value !== 0) {
    return null;
  }
  return {
    ok: false,
    message: `renovate.json の ${at} 0 は古いキー。stabilityDays は消し、待つ期間は minimumReleaseAge で書く`,
  };
}

// どの深さの extends も見て、KNOWN_PRESETS に無いものを返す。無ければ null。
// Renovate は文字列 1 つの extends も配列とみなす。
function unknownPreset(node: unknown, path: string): { path: string; value: unknown } | null {
  if (Array.isArray(node)) {
    for (const [i, item] of node.entries()) {
      const found = unknownPreset(item, `${path}[${i}]`);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }
  if (typeof node !== "object" || node === null) {
    return null;
  }
  for (const [key, value] of Object.entries(node)) {
    const keyPath = path === "" ? key : `${path}.${key}`;
    if (key === "extends") {
      const presets = typeof value === "string" ? [value] : value;
      if (!Array.isArray(presets)) {
        return { path: keyPath, value };
      }
      for (const preset of presets) {
        if (typeof preset !== "string" || !KNOWN_PRESETS.includes(preset)) {
          return { path: keyPath, value: preset };
        }
      }
      continue;
    }
    const found = unknownPreset(value, keyPath);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

function field(obj: unknown, key: string): unknown {
  if (typeof obj !== "object" || obj === null) {
    return undefined;
  }
  return (obj as Record<string, unknown>)[key];
}
