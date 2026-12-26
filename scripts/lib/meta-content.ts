const META_TAG = /<meta\s(?:[^"'>]|"[^"]*"|'[^']*')*>/gi;
const ATTRIBUTE = /([^\s"'<>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function parseAttributes(tag: string): Map<string, string> {
  return new Map(
    Array.from(tag.matchAll(ATTRIBUTE), ([, name, double, single]) => [name.toLowerCase(), double ?? single]),
  );
}

/** property か name が key の meta タグの content を、書かれたまま (実体参照を戻さずに) 返す。無ければ空文字を返す。 */
export function metaContent(html: string, key: string): string {
  const content = Array.from(html.matchAll(META_TAG), ([tag]) => parseAttributes(tag))
    .filter((attributes) =>
      ["property", "name"].some((name) => attributes.get(name)?.toLowerCase() === key.toLowerCase()),
    )
    .map((attributes) => attributes.get("content"))
    .find((value) => value !== undefined);
  return content?.trim() ?? "";
}
