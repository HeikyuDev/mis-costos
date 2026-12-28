import { crc32 } from 'node:zlib';
import { expect, it } from 'vitest';
import { createZip } from './zip';

it('writes entries that can be read back', () => {
  const files = [{ name: 'miscostos.db', data: new Uint8Array([1, 2, 3, 255]) }, { name: 'photos/ñ.jpg', data: new Uint8Array(0) }];
  const zip = Buffer.from(createZip(files));
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  expect(zip.readUInt16LE(end + 10)).toBe(2);
  let central = zip.readUInt32LE(end + 16);
  for (const file of files) {
    expect(zip.readUInt32LE(central)).toBe(0x02014b50);
    expect(zip.readUInt32LE(central + 16)).toBe(crc32(file.data));
    const nameLength = zip.readUInt16LE(central + 28);
    expect(zip.toString('utf8', central + 46, central + 46 + nameLength)).toBe(file.name);
    const local = zip.readUInt32LE(central + 42);
    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    const start = local + 30 + zip.readUInt16LE(local + 26);
    expect(zip.subarray(start, start + zip.readUInt32LE(local + 18))).toEqual(Buffer.from(file.data));
    central += 46 + nameLength;
  }
  expect(central).toBe(end);
});
