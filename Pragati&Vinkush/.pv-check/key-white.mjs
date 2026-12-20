// Decode PNG (8-bit RGB/RGBA non-interlaced), key border-connected near-white
// to transparency, trim, optionally normalise onto a canvas, re-encode PNG.
import fs from "node:fs";
import zlib from "node:zlib";

const CRC_TABLE = (() => {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePNG(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // RGBA
  const stride = w * 4 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function decodePNG(buf) {
  if (buf[0] !== 137) throw new Error("not png");
  let off = 8, w = 0, h = 0, depth = 0, ctype = 0, interlace = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      depth = data[8]; ctype = data[9]; interlace = data[12];
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  if (depth !== 8 || interlace !== 0 || (ctype !== 2 && ctype !== 6))
    throw new Error(`unsupported png depth=${depth} ctype=${ctype} interlace=${interlace}`);
  const bpp = ctype === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let p = 0;
      if (f === 1) p = a;
      else if (f === 2) p = b;
      else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = (line[i] + p) & 0xff;
    }
    for (let x = 0; x < w; x++) {
      const s = x * bpp, d = (y * w + x) * 4;
      out[d] = line[s]; out[d + 1] = line[s + 1]; out[d + 2] = line[s + 2];
      out[d + 3] = bpp === 4 ? line[s + 3] : 255;
    }
    prev = line;
  }
  return { w, h, rgba: out };
}

function keyWhite(img) {
  const { w, h, rgba } = img;
  const minRGB = (i) => Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);
  const nearWhite = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) nearWhite[i] = minRGB(i * 4) > 230 ? 1 : 0;
  console.log(" corners:", [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4]
    .map((i) => [rgba[i], rgba[i + 1], rgba[i + 2]].join(",")));
  const seen = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => { const p = y * w + x; if (!seen[p] && nearWhite[p]) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const p = stack.pop();
    const x = p % w, y = (p / w) | 0;
    if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1);
  }
  for (let i = 0; i < w * h; i++) {
    if (!seen[i]) continue;
    const m = minRGB(i * 4);
    const a = Math.max(0, Math.min(1, (240 - m) / 12)) * 255;
    rgba[i * 4 + 3] = Math.min(rgba[i * 4 + 3], Math.round(a));
  }
  return img;
}

function trim(img) {
  const { w, h, rgba } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (rgba[(y * w + x) * 4 + 3] > 12) {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  const nw = x1 - x0 + 1, nh = y1 - y0 + 1;
  const out = Buffer.alloc(nw * nh * 4);
  for (let y = 0; y < nh; y++)
    rgba.copy(out, y * nw * 4, ((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + nw) * 4);
  return { w: nw, h: nh, rgba: out };
}

function scaleTo(img, targetH) {
  const s = targetH / img.h;
  const nw = Math.round(img.w * s), nh = targetH;
  const { w, h, rgba } = img;
  const out = Buffer.alloc(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const sy = (y + 0.5) * (h / nh) - 0.5;
    const y0 = Math.max(0, Math.floor(sy)), y1 = Math.min(h - 1, y0 + 1);
    const fy = Math.min(1, Math.max(0, sy - y0));
    for (let x = 0; x < nw; x++) {
      const sx = (x + 0.5) * (w / nw) - 0.5;
      const x0 = Math.max(0, Math.floor(sx)), x1 = Math.min(w - 1, x0 + 1);
      const fx = Math.min(1, Math.max(0, sx - x0));
      const d = (y * nw + x) * 4;
      for (let c = 0; c < 4; c++) {
        const v00 = rgba[(y0 * w + x0) * 4 + c], v10 = rgba[(y0 * w + x1) * 4 + c];
        const v01 = rgba[(y1 * w + x0) * 4 + c], v11 = rgba[(y1 * w + x1) * 4 + c];
        out[d + c] = Math.round(
          (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy);
      }
    }
  }
  return { w: nw, h: nh, rgba: out };
}

function placeOnCanvas(img, cw, ch, bottomPad) {
  const out = Buffer.alloc(cw * ch * 4);
  const ox = Math.round((cw - img.w) / 2), oy = ch - bottomPad - img.h;
  for (let y = 0; y < img.h; y++)
    img.rgba.copy(out, ((oy + y) * cw + ox) * 4, y * img.w * 4, (y + 1) * img.w * 4);
  return { w: cw, h: ch, rgba: out };
}

function process(src, dest, opts = {}) {
  const raw = decodePNG(fs.readFileSync(src));
  console.log(src, `${raw.w}x${raw.h}`);
  let img = trim(keyWhite(raw));
  console.log(" trimmed:", `${img.w}x${img.h}`);
  if (opts.targetH) {
    img = scaleTo(img, opts.targetH);
    img = placeOnCanvas(img, opts.canvasW, opts.canvasH, opts.bottomPad ?? 30);
  } else if (opts.pad) {
    const p = opts.pad;
    img = placeOnCanvas(img, img.w + p * 2, img.h + p * 2, p);
  }
  fs.writeFileSync(dest, encodePNG(img.w, img.h, img.rgba));
  console.log(" ->", dest, `${img.w}x${img.h}`, fs.statSync(dest).size);
}

const GEN = "generated_images/";
process(GEN + "call_01a290bf50ac707389f19eaeaea321ea.png", "assets/solo-haldi-her-v8.png",
  { targetH: 1245, canvasW: 920, canvasH: 1400, bottomPad: 36 });
process(GEN + "call_01a290bf52ce763a99508dea242fa6e3.png", "assets/solo-haldi-him-v8.png",
  { targetH: 1305, canvasW: 920, canvasH: 1400, bottomPad: 36 });
process(GEN + "call_01a290bfd907765b9b38fc0098ed7ca6.png", "assets/couple-cover-cutout.png", { pad: 24 });
fs.copyFileSync(GEN + "call_01a290bfd6bb71069af012375f1097c3.jpg", "assets/couple-haldi-v8.jpg");
console.log("couple-haldi-v8.jpg copied");
