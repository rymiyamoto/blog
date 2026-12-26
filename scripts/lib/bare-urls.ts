const BARE_URL = /^(https?:\/\/[^\s<>"'[\]()]+)\s*$/gm;

/** URL だけの行の URL を、書かれた順に返す。 */
export function bareUrls(text: string): string[] {
  return [...text.matchAll(BARE_URL)].map(([, url]) => url);
}

/** URL だけの行を、その URL の置き換え先に変える。置き換え先が無い URL の行はそのまま残す。 */
export function replaceBareUrls(text: string, replacements: Map<string, string>): string {
  return text.replace(BARE_URL, (line: string, url: string) => {
    const replacement = replacements.get(url);
    return replacement === undefined ? line : `${replacement}\n`;
  });
}
