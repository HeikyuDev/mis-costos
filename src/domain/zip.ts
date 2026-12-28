/** Minimal ZIP writer without compression, enough to bundle a few files. */
export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < data.length; index++) crc = CRC_TABLE[(crc ^ data[index]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Little-endian fields given as [bytes, value]. */
function record(...fields: [2 | 4, number][]): Uint8Array {
  const bytes = new Uint8Array(fields.reduce((size, [width]) => size + width, 0));
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const [width, value] of fields) {
    if (width === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += width;
  }
  return bytes;
}

const UTF8_NAMES = 0x0800;
const JAN_1_1980 = 0x0021;

export function createZip(entries: readonly ZipEntry[]): Uint8Array {
  const body: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let offset = 0;
  let indexSize = 0;
  for (const { name, data } of entries) {
    const label = new TextEncoder().encode(name);
    const shared: [2 | 4, number][] = [
      [2, 20], [2, UTF8_NAMES], [2, 0], [2, 0], [2, JAN_1_1980], [4, crc32(data)], [4, data.length], [4, data.length],
      [2, label.length], [2, 0],
    ];
    const local = record([4, 0x04034b50], ...shared);
    const central = record([4, 0x02014b50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]);
    body.push(local, label, data);
    index.push(central, label);
    offset += local.length + label.length + data.length;
    indexSize += central.length + label.length;
  }
  const end = record(
    [4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, indexSize], [4, offset], [2, 0],
  );
  const zip = new Uint8Array(offset + indexSize + end.length);
  let at = 0;
  for (const part of [...body, ...index, end]) {
    zip.set(part, at);
    at += part.length;
  }
  return zip;
}
