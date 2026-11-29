// The World Today - Saturday, 28 November 2026.
// A make.fun news-image entry (Node 22, standard library only).
//
// The front page is stored beside this file as entry.png.b64 — the PNG's
// base64 text on one line. The picture itself is the entry, and keeping it
// as text means the whole repository is plain text. This program decodes
// it, checks it against the gate's limits, and writes the picture to the
// grader's output directory, which is /output on the grader and
// $MAKEFUN_OUTPUT_DIR locally:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MAX_BYTES = 1_048_576;
const MAX_WIDTH = 1024;
const MAX_HEIGHT = 1024;

const encoded = new URL("./entry.png.b64", import.meta.url);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const target = join(outDir, "entry.png");

// The stored text is one long base64 line; trimming the trailing newline
// keeps the decode exact.
const picture = Buffer.from(readFileSync(encoded, "utf8").trim(), "base64");

const problems = checkPicture(picture);
for (const p of problems) console.error(p);
if (problems.length > 0) process.exit(1);

mkdirSync(outDir, { recursive: true });
writeFileSync(target, picture);
console.log(`wrote ${target} (${picture.length} bytes)`);

// Every gate limit the picture breaks, one message per broken limit.
// A PNG's size comes from its IHDR chunk; a JPEG's from its first frame
// header. Anything else is not a picture the gate accepts.
function checkPicture(buf: Buffer): string[] {
  const found: string[] = [];
  if (buf.length > MAX_BYTES) {
    found.push(`picture cap: entry.png is ${buf.length} bytes (max ${MAX_BYTES})`);
  }
  const size = measure(buf);
  if (size === null) {
    found.push("picture: entry.png is neither a PNG nor a JPEG whose size can be read");
  } else if (size.width > MAX_WIDTH || size.height > MAX_HEIGHT) {
    found.push(`picture cap: entry.png is ${size.width}x${size.height} pixels (max ${MAX_WIDTH}x${MAX_HEIGHT})`);
  } else if (size.width < 1 || size.height < 1) {
    found.push(`picture cap: entry.png is ${size.width}x${size.height} pixels (min 1x1)`);
  }
  return found;
}

function measure(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const u32 = (at: number): number =>
    ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 24 && pngSig.every((v, i) => b[i] === v) &&
      String.fromCharCode(...b.subarray(12, 16)) === "IHDR") {
    return { width: u32(16), height: u32(20) };
  }
  // A JPEG: walk its segments to the first frame header (SOF0-SOF15,
  // skipping DHT, JPG and DAC markers).
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const m = b[at + 1]!;
    if (m === 0xff) at += 1;
    else if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) at += 2;
    else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return { width: u16(at + 7), height: u16(at + 5) };
    } else if (m === 0xd9 || m === 0xda) return null;
    else at += 2 + u16(at + 2);
  }
  return null;
}
