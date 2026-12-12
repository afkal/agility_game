// Makes public/jumping-right.png, the dog stretched out in a jump, from the
// standing silhouette: the legs are cut off at DOG_LEGS and turned to
// JUMP_POSE around their joints. The result is a plain picture, so it can be
// checked by eye, or replaced by a drawn one.
//
// Run with: npm run make:jump-sprite

import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { DOG_LEGS, JUMP_POSE, PICTURE_UNITS } from '../src/game/dogs.ts';

interface Rgba {
  width: number;
  height: number;
  data: Uint8Array;
}

function readPng(path: string): Rgba {
  const file = readFileSync(path);
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const type = file.toString('ascii', at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 6 || body[12] !== 0) throw new Error('Expected an 8-bit RGBA, non-interlaced PNG');
    } else if (type === 'IDAT') {
      idat.push(body);
    }
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const data = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? data[y * stride + x - 4]! : 0;
      const up = y > 0 ? data[(y - 1) * stride + x]! : 0;
      const upLeft = x >= 4 && y > 0 ? data[(y - 1) * stride + x - 4]! : 0;
      let value = line[x]!;
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        value += pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      data[y * stride + x] = value & 255;
    }
  }
  return { width, height, data };
}

function writePng(path: string, image: Rgba): void {
  const stride = image.width * 4;
  const raw = Buffer.alloc(image.height * (stride + 1));
  for (let y = 0; y < image.height; y++) raw.set(image.data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const chunk = (type: string, body: Buffer) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length, 0);
    head.write(type, 4, 'ascii');
    let crc = 0xffffffff;
    for (const byte of Buffer.concat([head.subarray(4), body])) crc = crcTable[(crc ^ byte) & 255]! ^ (crc >>> 8);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 0);
    return Buffer.concat([head, body, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(image.width, 0);
  ihdr.writeUInt32BE(image.height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  writeFileSync(
    path,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
}

const source = readPng('public/standing-right.png');
const k = source.width / PICTURE_UNITS;
const toUnits = (px: number) => px / k - PICTURE_UNITS / 2;
const inside = (r: { x0: number; y0: number; x1: number; y1: number }, x: number, y: number) =>
  x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1;

/** The source's alpha at a point in pixels, smoothly between pixels. */
function alphaAt(px: number, py: number): number {
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  let sum = 0;
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    const x = x0 + dx;
    const y = y0 + dy;
    if (x < 0 || y < 0 || x >= source.width || y >= source.height) continue;
    const weight = (dx ? px - x0 : 1 - (px - x0)) * (dy ? py - y0 : 1 - (py - y0));
    sum += source.data[(y * source.width + x) * 4 + 3]! * weight;
  }
  return sum;
}

const out: Rgba = { width: source.width, height: source.height, data: new Uint8Array(source.data.length) };
for (let py = 0; py < source.height; py++) {
  for (let px = 0; px < source.width; px++) {
    const x = toUnits(px + 0.5);
    const y = toUnits(py + 0.5);
    // The body, without the legs cut off it.
    let alpha = DOG_LEGS.some((leg) => inside(leg.cut, x, y)) ? 0 : source.data[(py * source.width + px) * 4 + 3]!;
    // Each leg, turned around its joint: find where this point was before turning.
    for (const leg of DOG_LEGS) {
      const angle = -JUMP_POSE[leg.key];
      const dx = x - leg.pivot.x;
      const dy = y - leg.pivot.y;
      const sx = leg.pivot.x + dx * Math.cos(angle) - dy * Math.sin(angle);
      const sy = leg.pivot.y + dx * Math.sin(angle) + dy * Math.cos(angle);
      if (!inside(leg.cut, sx, sy) && !inside(leg.overlap, sx, sy)) continue;
      alpha = Math.max(alpha, alphaAt((sx + PICTURE_UNITS / 2) * k - 0.5, (sy + PICTURE_UNITS / 2) * k - 0.5));
    }
    out.data[(py * source.width + px) * 4 + 3] = Math.round(alpha);
  }
}
// A round joint where each leg meets the body, as a real shoulder and hip,
// so the turned leg joins the body without a step.
for (let py = 0; py < out.height; py++)
  for (let px = 0; px < out.width; px++) {
    const x = toUnits(px + 0.5);
    const y = toUnits(py + 0.5);
    for (const leg of DOG_LEGS) {
      const edge = (leg.joint - Math.hypot(x - leg.pivot.x, y - leg.pivot.y)) * k;
      const i = (py * out.width + px) * 4 + 3;
      if (edge > 0) out.data[i] = Math.max(out.data[i]!, Math.round(255 * Math.min(edge, 1)));
    }
  }

// Close the small notches left where a turned leg meets the body: fill gaps
// narrower than a few pixels, only near the joints, so the rest of the outline stays as drawn.
const CLOSE_RADIUS = 7;
const NEAR_JOINT = 4;
const nearJoint = (x: number, y: number) =>
  DOG_LEGS.some(
    (leg) =>
      x >= Math.min(leg.cut.x0, leg.overlap.x0) - NEAR_JOINT &&
      x < Math.max(leg.cut.x1, leg.overlap.x1) + NEAR_JOINT &&
      y >= leg.overlap.y0 - NEAR_JOINT &&
      y < leg.cut.y0 + NEAR_JOINT,
  );
const disc: [number, number][] = [];
for (let dy = -CLOSE_RADIUS; dy <= CLOSE_RADIUS; dy++)
  for (let dx = -CLOSE_RADIUS; dx <= CLOSE_RADIUS; dx++) if (dx * dx + dy * dy <= CLOSE_RADIUS * CLOSE_RADIUS) disc.push([dx, dy]);
const alpha = (data: Uint8Array, x: number, y: number) =>
  x < 0 || y < 0 || x >= out.width || y >= out.height ? 0 : data[(y * out.width + x) * 4 + 3]!;
const spread = (data: Uint8Array, pick: (a: number, b: number) => number, start: number) => {
  const next = new Uint8Array(data);
  for (let py = 0; py < out.height; py++)
    for (let px = 0; px < out.width; px++) {
      let value = start;
      for (const [dx, dy] of disc) value = pick(value, alpha(data, px + dx, py + dy));
      next[(py * out.width + px) * 4 + 3] = value;
    }
  return next;
};
const closed = spread(spread(out.data, Math.max, 0), Math.min, 255);
for (let py = 0; py < out.height; py++)
  for (let px = 0; px < out.width; px++) {
    const i = (py * out.width + px) * 4 + 3;
    if (nearJoint(toUnits(px + 0.5), toUnits(py + 0.5))) out.data[i] = closed[i]!;
  }

writePng('public/jumping-right.png', out);
console.log('Wrote public/jumping-right.png');
