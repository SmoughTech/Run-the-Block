// Just enough of the zip format to pack a release without another dependency.
import { deflateRawSync, crc32 } from 'node:zlib';
export function zip(files) { // [{ name, data }]; fixed dates, so the same files always give the same zip
  const out = [], dir = []; let at = 0; const push = (b) => { out.push(b); at += b.length; };
  for (const { name, data } of files) {
    const n = Buffer.from(name), z = deflateRawSync(data, { level: 9 }), h = Buffer.alloc(30), c = Buffer.alloc(46), start = at;
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8); h.writeUInt16LE(0, 10); h.writeUInt16LE(0x5c21, 12); h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(start, 42); push(h); push(n); push(z); dir.push(c, n);
  }
  const start = at; for (const b of dir) push(b); const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(at - start, 12); e.writeUInt32LE(start, 16); push(e); return Buffer.concat(out);
}
