// ZIP reader tests. The fixture (tests/fixture.zip) is a real ZIP built
// with Python's zipfile: stored + deflated entries, a UTF-8 Chinese file
// name, and a __MACOSX entry.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readZipEntries } = require('../docs/js/zip.js');

function fixture() {
  return new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixture.zip')));
}

test('reads stored and deflated entries with UTF-8 names', async () => {
  const entries = await readZipEntries(fixture());
  assert.deepEqual(
    entries.map((e) => e.name),
    [
      't90abc/t90.atk',
      't90abc/logo/alientek.bmp',
      't90abc/logo/中文.bmp',
      '__MACOSX/._t90.atk',
    ]
  );
  assert.equal(new TextDecoder().decode(entries[0].data), 'ATK-STORED-DATA');
  assert.equal(new TextDecoder().decode(entries[1].data), 'BMPDATA'.repeat(40));
  assert.equal(new TextDecoder().decode(entries[2].data), 'CHINESELOGO');
  assert.equal(entries[0].isSymlink, false);
});

test('rejects non-ZIP data and over-limit archives', async () => {
  await assert.rejects(readZipEntries(new TextEncoder().encode('not a zip')), (e) => {
    return e.key === 'err.badFile';
  });
  await assert.rejects(
    readZipEntries(fixture(), { maxUncompressed: 10 }),
    (e) => e.key === 'err.badFile'
  );
});

test('rejects a truncated archive', async () => {
  const full = fixture();
  await assert.rejects(readZipEntries(full.subarray(0, full.length - 30)), (e) => {
    return e.key === 'err.badFile';
  });
});
