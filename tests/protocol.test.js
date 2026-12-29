// Protocol vectors ported from Sources/Protocol.swift.
// Run: node --test tests/
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../docs/js/protocol.js');
const { Proto } = P;

function u8(arr) {
  return new Uint8Array(arr);
}

function makeAtk(specs) {
  const out = [];
  for (const s of specs) {
    const data = s.data || [1, 2, 3];
    const hdr = new Uint8Array(13);
    const dt = s.devType == null ? 0x0208 : s.devType;
    hdr[0] = dt & 0xff;
    hdr[1] = (dt >> 8) & 0xff;
    hdr[4] = s.fileType == null ? 0xa0 : s.fileType;
    hdr[5] = s.chunk == null ? 32 : s.chunk;
    hdr[6] = data.length & 0xff;
    hdr[7] = (data.length >> 8) & 0xff;
    hdr[8] = (data.length >> 16) & 0xff;
    hdr[9] = (data.length >> 24) & 0xff;
    hdr[10] = 26;
    hdr[11] = 1;
    hdr[12] = 8;
    out.push(hdr, data);
  }
  const total = out.reduce((n, a) => n + a.length, 0);
  const buf = new Uint8Array(total);
  let off = 0;
  for (const a of out) {
    buf.set(a, off);
    off += a.length;
  }
  return buf;
}

test('frame + checksum match the Swift implementation', () => {
  // getDevInfo with no data: body AF 10 00 00, sum 0xBF, checksum 0x41.
  assert.deepEqual([...Proto.frame(0x10, 0, [])], [0xaf, 0x10, 0x00, 0x00, 0x41]);
  // AF 11 00 02 01 02 -> sum 0xC5 -> checksum 0x3B.
  assert.deepEqual(
    [...Proto.frame(0x11, 0, [1, 2])],
    [0xaf, 0x11, 0x00, 0x02, 0x01, 0x02, 0x3b]
  );
  assert.equal(Proto.checksum(u8([0xaf, 0x10])), 0x41);
});

test('parseReply accepts plain and report-ID-prefixed replies', () => {
  const reply = u8([0xdf, 0x10, 0, 3, 9, 8, 7, 0xee, 0, 0]);
  assert.deepEqual([...Proto.parseReply(reply)], [9, 8, 7]);
  // Leftover report-ID byte in front (as on macOS).
  const shifted = u8([0x00, 0xdf, 0x10, 0, 2, 5, 6, 0xee, 0, 0]);
  assert.deepEqual([...Proto.parseReply(shifted)], [5, 6]);
  // Not a reply from the iron.
  assert.equal(Proto.parseReply(u8([0xaf, 0x10, 0, 1, 0, 0])), null);
  assert.equal(Proto.parseReply(u8([0xdf, 0x10])), null);
  // Declared length beyond the buffer.
  assert.equal(Proto.parseReply(u8([0xdf, 0x10, 0, 9, 1, 2, 3])), null);
});

test('parseDevInfo decodes fields and derived flags', () => {
  const d = new Uint8Array(21);
  d[0] = 0x08;
  d[1] = 0x02; // devType 0x0208
  d[2] = 20; // hw 2.0
  d[3] = 16;
  d[5] = 0xb0; // bootloader
  for (let i = 0; i < 12; i++) d[6 + i] = i;
  d[18] = 26;
  d[19] = 1;
  d[20] = 8;
  const info = P.parseDevInfo(d);
  assert.equal(info.devType, 0x0208);
  assert.equal(info.hwKnown, true);
  assert.equal(info.inBootloader, true);
  assert.equal(info.dateKnown, true);
  assert.equal(info.date, '2026-01-08');
  assert.equal(info.sn, '000102030405060708090A0B');

  // Bootloader often reports 0xFF placeholders: unknown hw/date.
  const blank = new Uint8Array(21).fill(0xff);
  blank[5] = 0xb5;
  const info2 = P.parseDevInfo(blank);
  assert.equal(info2.hwKnown, false);
  assert.equal(info2.dateKnown, false);
  assert.equal(info2.inBootloader, true);

  assert.equal(P.parseDevInfo(u8([1, 2, 3])), null);
});

test('parseATK parses valid blocks and firmware data unchanged', () => {
  const raw = makeAtk([
    { fileType: 0xa0, data: [0xde, 0xad, 0xbe, 0xef] },
    { fileType: 0xa1, chunk: 40, data: [9, 9] },
  ]);
  const blocks = P.parseATK(raw);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].devType, 0x0208);
  assert.equal(blocks[0].fileType, 0xa0);
  assert.equal(blocks[0].chunk, 32);
  assert.equal(blocks[0].date, '2026-01-08');
  assert.equal(blocks[0].isLogo, false);
  assert.deepEqual([...blocks[0].data], [0xde, 0xad, 0xbe, 0xef]);
  assert.equal(blocks[1].isLogo, true);
});

test('parseATK rejects damaged and unsafe files', () => {
  const bad = (raw) =>
    assert.throws(
      () => P.parseATK(raw),
      (e) => e.key === 'err.badFile'
    );
  bad(new Uint8Array(0)); // empty
  bad(makeAtk([{ chunk: 0 }])); // chunk size 0
  bad(makeAtk([{ chunk: 59 }])); // chunk cannot fit a 64-byte report
  bad(makeAtk([{ fileType: 0x9f }])); // below application range
  bad(makeAtk([{ fileType: 0xb0 }])); // bootloader range: never sent
  bad(makeAtk([{ fileType: 0xa0 }]).subarray(0, 14)); // truncated data
  bad(makeAtk(Array.from({ length: 9 }, () => ({ data: [1] })))); // > 8 blocks
  bad(new Uint8Array(P.MAX_ATK_SIZE + 1)); // oversized
  // Boundary: chunk 58 is the largest that fits.
  assert.equal(P.parseATK(makeAtk([{ chunk: 58 }])).length, 1);
  // Boundary: file type 0xAF is still application data.
  assert.equal(P.parseATK(makeAtk([{ fileType: 0xaf }])).length, 1);
});

test('logo block layout and byte inversion match the Swift version', () => {
  const pixels = u8([0x00, 0xf8, 0xe0, 0x07]); // two RGB565 pixels
  const block = P.Logo.block(pixels);
  assert.equal(block.fileType, 0xa1);
  assert.equal(block.devType, 0x0208);
  assert.equal(block.chunk, 40);
  assert.equal(block.isLogo, true);
  // Header: devType LE, 0, 0, type, chunk, size LE, date 0,0,0.
  assert.deepEqual(
    [...block.header],
    [0x08, 0x02, 0, 0, 0xa1, 40, 16, 0, 0, 0, 0, 0, 0]
  );
  const payload = [
    ...[...'ATKLOGO'].map((c) => c.charCodeAt(0)),
    0,
    160 & 0xff,
    160 >> 8,
    40 & 0xff,
    40 >> 8,
    ...pixels,
  ];
  assert.deepEqual(
    [...block.data],
    payload.map((b) => (~b) & 0xff)
  );
});

test('rgb565LE conversion', () => {
  const rgba = u8([
    255, 0, 0, 255, // red   -> 0xF800
    0, 255, 0, 255, // green -> 0x07E0
    0, 0, 255, 255, // blue  -> 0x001F
    255, 255, 255, 255, // white -> 0xFFFF
  ]);
  assert.deepEqual(
    [...P.Logo.rgb565LE(rgba, 4, 1)],
    [0x00, 0xf8, 0xe0, 0x07, 0x1f, 0x00, 0xff, 0xff]
  );
});

test('known versions and prettyDate', () => {
  assert.equal(P.KNOWN_VERSIONS['2026-11-30'], '1.1.7'); // confirmed on-device (Ver Info)
  assert.equal(P.KNOWN_VERSIONS['2026-08-17'], '1.1.6');
  assert.equal(P.KNOWN_VERSIONS['2025-07-14'], '1.0.0');
  assert.equal(P.prettyDate('2026-08-17'), '17.08.2026');
  assert.equal(P.prettyDate('bogus'), 'bogus');
});
