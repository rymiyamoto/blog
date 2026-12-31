export type ImageSize = { width: number; height: number };

const PNG_SIGNATURE = "89504e470d0a1a0a";

function pngSize(bytes: Buffer): ImageSize | undefined {
  // 先頭のチャンクは必ず IHDR で、幅と高さがその最初に並ぶ
  return bytes.length < 24 ? undefined : { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function jpegSize(bytes: Buffer): ImageSize | undefined {
  let offset = 2;
  while (offset + 9 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1];
    // Exif の向きの指定があると、記録された幅と高さが表示と入れ替わることがある
    if (marker === 0xe1 && bytes.toString("latin1", offset + 4, offset + 8) === "Exif") {
      return undefined;
    }
    // SOF0〜SOF15。間の C4・C8・CC は別の用途
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
    }
    offset += 2 + bytes.readUInt16BE(offset + 2);
  }
  return undefined;
}

/** PNG と JPEG の幅と高さ (px) を返す。ほかの形式や、表示の向きが確かでない画像では undefined になる。 */
export function imageSize(bytes: Buffer): ImageSize | undefined {
  if (bytes.toString("hex", 0, 8) === PNG_SIGNATURE) {
    return pngSize(bytes);
  }
  return bytes.toString("hex", 0, 2) === "ffd8" ? jpegSize(bytes) : undefined;
}
