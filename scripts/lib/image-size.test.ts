import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { imageSize } from "./image-size.ts";

const PNG = "89504e470d0a1a0a 0000000d 49484452 000004b0 00000276";
const JFIF = "ffe0 0004 0000";
const EXIF = "ffe1 0008 457869660000";
const XMP = "ffe1 0006 68747470";
const HUFFMAN = "ffc4 0004 0000";
const sof = (marker: string) => `${marker} 0011 08 0276 04b0 03`;
const size = { width: 1200, height: 630 };

describe("imageSize", () => {
  const cases: { name: string; hex: string; expected: typeof size | undefined }[] = [
    { name: "空", hex: "", expected: undefined },
    { name: "PNG", hex: PNG, expected: size },
    { name: "高さの途中で終わる PNG", hex: PNG.slice(0, -2), expected: undefined },
    { name: "ベースラインの JPEG", hex: `ffd8 ${JFIF} ${sof("ffc0")}`, expected: size },
    { name: "プログレッシブの JPEG", hex: `ffd8 ${JFIF} ${HUFFMAN} ${sof("ffc2")}`, expected: size },
    { name: "SOF15 の JPEG", hex: `ffd8 ${sof("ffcf")}`, expected: size },
    { name: "Exif でない APP1 のある JPEG", hex: `ffd8 ${XMP} ${sof("ffc0")}`, expected: size },
    { name: "Exif のある JPEG", hex: `ffd8 ${EXIF} ${sof("ffc0")}`, expected: undefined },
    { name: "Exif で始まるコメントのある JPEG", hex: `ffd8 ${EXIF.replace("ffe1", "fffe")} ${sof("ffc0")}`, expected: size },
    { name: "SOF の無い JPEG", hex: `ffd8 ${JFIF}`, expected: undefined },
    { name: "SOF の途中で終わる JPEG", hex: "ffd8 ffc0 0011 08 0276 04", expected: undefined },
    { name: "マーカーの位置が壊れた JPEG", hex: `ffd8 00 ${sof("ffc0")}`, expected: undefined },
    { name: "GIF", hex: "474946383961 b004 7602 00000000000000000000000000000000", expected: undefined },
  ];
  for (const { name, hex, expected } of cases) {
    it(name, () => {
      assert.deepEqual(imageSize(Buffer.from(hex.replaceAll(" ", ""), "hex")), expected);
    });
  }
});
