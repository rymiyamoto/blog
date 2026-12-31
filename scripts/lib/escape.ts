const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;" };

/**
 * HTML の本文か、単引用符で囲む属性に入れる文字列にする。
 * 属性に入れる JSON を読める形で残すため二重引用符は置き換えないので、二重引用符で囲む属性には使えない。
 */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>']/g, (char) => ENTITIES[char]);
}

/** 二重引用符で囲む属性に入れる文字列にする。改行は、Markdown の空行や、正規表現の m フラグで行の区切りとして読まれないよう実体参照にする。 */
export function escapeAttribute(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r\n?|\n/g, "&#10;")
    .replace(/[\u2028\u2029]/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** 見出しやリンクの文字など、Markdown の行の途中に入れる文字列にする。 */
export function escapeMarkdown(text: string): string {
  return text.replace(/[\\`*_[\]<>&~]/g, "\\$&");
}
