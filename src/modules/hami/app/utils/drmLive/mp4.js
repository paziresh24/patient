/**
 * TRIAL: the pieces of a protected live video, made in the browser — a fragmented MP4 (ISO BMFF)
 * with Common Encryption (cenc, AES-CTR) for H.264 from WebCodecs. Used by hooks/useDrmLiveLayer.
 */
// ---------- mp4 boxes ----------
const u8 = (...a) => new Uint8Array(a);
const u16 = (n) => u8(n >> 8, n & 255);
const u32 = (n) => u8((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const u64 = (n) => {
  const hi = Math.floor(n / 2 ** 32);
  return cat(u32(hi), u32(n >>> 0));
};
const str = (s) => new TextEncoder().encode(s);
export const hex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
function cat(...parts) {
  const len = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
const box = (type, ...body) => {
  const b = cat(...body);
  return cat(u32(b.length + 8), str(type), b);
};
const full = (type, v, flags, ...body) => box(type, u8(v), u8((flags >> 16) & 255, (flags >> 8) & 255, flags & 255), ...body);
const zeros = (n) => new Uint8Array(n);

const WV_SYSTEM = hex("edef8ba979d64acea3c827dcd51d21ed");
export function initSegment({ w, h, avcC, keyId, pssh }) {
  const matrix = cat(u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000));
  const encv = box(
    "encv",
    zeros(6), u16(1), zeros(16), u16(w), u16(h), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(0x18), u16(0xffff),
    box("avcC", avcC),
    box("sinf", box("frma", str("avc1")), full("schm", 0, 0, str("cenc"), u32(0x10000)), box("schi", full("tenc", 0, 0, u8(0, 0, 1, 8), keyId))),
  );
  const stbl = box(
    "stbl",
    full("stsd", 0, 0, u32(1), encv),
    full("stts", 0, 0, u32(0)),
    full("stsc", 0, 0, u32(0)),
    full("stsz", 0, 0, u32(0), u32(0)),
    full("stco", 0, 0, u32(0)),
  );
  const trak = box(
    "trak",
    full("tkhd", 0, 3, u32(0), u32(0), u32(1), u32(0), u32(0), zeros(8), u16(0), u16(0), u16(0), u16(0), matrix, u32(w << 16), u32(h << 16)),
    box(
      "mdia",
      full("mdhd", 0, 0, u32(0), u32(0), u32(90000), u32(0), u16(0x55c4), u16(0)),
      full("hdlr", 0, 0, u32(0), str("vide"), zeros(12), str("v\0")),
      box("minf", full("vmhd", 0, 1, zeros(8)), box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))), stbl),
    ),
  );
  const moov = box(
    "moov",
    full("mvhd", 0, 0, u32(0), u32(0), u32(1000), u32(0), u32(0x10000), u16(0x100), zeros(10), matrix, zeros(24), u32(2)),
    trak,
    box("mvex", full("trex", 0, 0, u32(1), u32(1), u32(0), u32(0), u32(0))),
    full("pssh", 0, 0, WV_SYSTEM, u32(pssh.length), pssh),
  );
  return cat(box("ftyp", str("iso6"), u32(0), str("iso6"), str("cmfc"), str("avc1"), str("mp41")), moov);
}

let seq = 1;
export function mediaSegment({ sample, iv, subs, time, dur, key }) {
  const sencBody = cat(u32(1), iv, u16(subs.length), ...subs.map(([c, p]) => cat(u16(c), u32(p))));
  const auxSize = 8 + 2 + subs.length * 6;
  const build = (dataOffset, saioOff) =>
    box(
      "moof",
      full("mfhd", 0, 0, u32(seq)),
      box(
        "traf",
        full("tfhd", 0, 0x020000, u32(1)),
        full("tfdt", 1, 0, u64(time)),
        full("trun", 0, 0x000701, u32(1), u32(dataOffset), u32(dur), u32(sample.length), u32(key ? 0x02000000 : 0x01010000)),
        full("senc", 0, 2, sencBody),
        full("saiz", 0, 0, u8(0), u32(1), u8(auxSize)),
        full("saio", 0, 0, u32(1), u32(saioOff)),
      ),
    );
  const probe = build(0, 0);
  // the IV of the one sample sits right after the senc header (size, type, version/flags, sample_count)
  const moofHead = 8 + (8 + 8) + 8 + 16 + 20 + 32; // moof hdr + mfhd + traf hdr + tfhd + tfdt(v1) + trun
  const saioOff = moofHead + 8 + 4 + 4;
  const moof = build(probe.length + 8, saioOff);
  seq++;
  return cat(moof, box("mdat", sample));
}

// ---------- CENC: AVC NAL units, slice data encrypted in 16-byte blocks, headers clear ----------
export async function encryptSample(cryptoKey, data) {
  const iv = crypto.getRandomValues(new Uint8Array(8));
  const subs = [];
  const protectedParts = [];
  let o = 0;
  while (o < data.length) {
    const n = (data[o] << 24) | (data[o + 1] << 16) | (data[o + 2] << 8) | data[o + 3];
    const nalType = data[o + 4] & 0x1f;
    const total = 4 + n;
    if ((nalType === 1 || nalType === 5) && n > 48) {
      let clear = 4 + 32; // slice header stays clear
      let prot = total - clear;
      prot -= prot % 16;
      clear = total - prot;
      subs.push([clear, prot]);
      protectedParts.push([o + clear, prot]);
    } else subs.push([total, 0]);
    o += total;
  }
  const plain = cat(...protectedParts.map(([s, l]) => data.subarray(s, s + l)));
  const enc = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-CTR", counter: cat(iv, zeros(8)), length: 64 }, cryptoKey, plain),
  );
  const out = data.slice();
  let p = 0;
  for (const [s, l] of protectedParts) {
    out.set(enc.subarray(p, p + l), s);
    p += l;
  }
  // merge runs of clear-only NALs into the next entry is optional; senc allows clear-only entries
  return { sample: out, iv, subs };
}

