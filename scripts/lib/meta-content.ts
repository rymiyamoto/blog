type Tag = { attributes: Map<string, string>; end: number };

// 値の始まりとみなす引用符は = の直後のものだけにする。ほかの引用符は、対になっていなくても後ろのタグを巻き込まない。
function readTag(html: string, start: number): Tag {
  const attributes = new Map<string, string>();
  let i = start;
  const readUntil = (stop: RegExp): string => {
    const from = i;
    while (i < html.length && !stop.test(html[i])) i++;
    return html.slice(from, i);
  };
  while (true) {
    readUntil(/[^\s/]/);
    if (i >= html.length || html[i] === ">") {
      return { attributes, end: i };
    }
    const name = readUntil(/[\s/>=]/).toLowerCase();
    readUntil(/\S/);
    if (html[i] !== "=") {
      continue;
    }
    i++;
    readUntil(/\S/);
    if (html[i] === '"' || html[i] === "'") {
      const quote = html[i++];
      attributes.set(name, readUntil(quote === '"' ? /"/ : /'/));
      i++;
    } else {
      attributes.set(name, readUntil(/[\s>]/));
    }
  }
}

/** property か name が key の meta タグの content を、書かれたまま (実体参照を戻さずに) 返す。無ければ空文字を返す。 */
export function metaContent(html: string, key: string): string {
  const metaStart = /<meta\s/gi;
  while (metaStart.test(html)) {
    const { attributes, end } = readTag(html, metaStart.lastIndex);
    if (html[end] !== ">") {
      break;
    }
    metaStart.lastIndex = end;
    const content = attributes.get("content");
    const matches = ["property", "name"].some((name) => attributes.get(name)?.toLowerCase() === key.toLowerCase());
    if (matches && content !== undefined) {
      return content.trim();
    }
  }
  return "";
}
