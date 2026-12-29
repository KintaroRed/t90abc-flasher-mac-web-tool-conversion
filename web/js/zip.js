// Minimal read-only ZIP reader for the browser.
// The macOS app shells out to /usr/bin/ditto; the web has no equivalent, so
// this parses the central directory and inflates entries with the built-in
// DecompressionStream ('deflate-raw' — supported in Chrome and Edge).
// Entries are returned in memory only: nothing is written to disk, so path
// traversal entries ("../../x") are inert. Symlinks are flagged and skipped
// by the caller, mirroring Sources/App.swift's scan().
//
// Entry shape: { name, data: Uint8Array, isSymlink }
// All errors are FlashError-shaped ({key:'err.badFile'}) so the UI can show
// the same localized message as the Mac app.
(function (global) {
  'use strict';

  var Protocol =
    typeof module !== 'undefined' ? require('./protocol.js') : global.T90Protocol;
  var badFile = Protocol ? Protocol.FlashError : null;
  function fail() {
    if (badFile) throw badFile('err.badFile');
    throw new Error('err.badFile');
  }

  var SIG = {
    local: 0x04034b50,
    central: 0x02014b50,
    eocd: 0x06054b50,
    zip64Eocd: 0x06064b50,
    zip64Locator: 0x07064b50,
  };

  function decodeName(bytes, flags) {
    // Flag bit 11: the name is UTF-8. Older ALIENTEK packages often carry
    // CP437/GBK names; try strict UTF-8 first, then GBK (Chinese file names).
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
      /* fall through */
    }
    try {
      return new TextDecoder('gbk').decode(bytes);
    } catch (e) {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }

  /// Reads zip64 extra field values for fields stored as 0xFFFFFFFF, in the
  /// order they appear in the central directory spec.
  function zip64Values(extra, view, base, wanted) {
    var values = [];
    var p = base;
    while (p + 4 <= base + extra.length) {
      var tag = view.getUint16(p, true);
      var len = view.getUint16(p + 2, true);
      if (tag === 0x0001) {
        var q = p + 4;
        for (var i = 0; i < wanted.length && q + 8 <= p + 4 + len; i++) {
          if (wanted[i]) {
            var lo = view.getUint32(q, true);
            var hi = view.getUint32(q + 4, true);
            values.push(hi * 4294967296 + lo);
            q += 8;
          }
        }
        break;
      }
      p += 4 + len;
    }
    return values;
  }

  async function inflate(raw) {
    if (typeof DecompressionStream === 'undefined') fail();
    var ds = new DecompressionStream('deflate-raw');
    var writer = ds.writable.getWriter();
    var reader = ds.readable.getReader();
    var chunks = [];
    var total = 0;
    var reading = (async function () {
      for (;;) {
        var step = await reader.read();
        if (step.done) break;
        chunks.push(step.value);
        total += step.value.length;
      }
    })();
    await writer.write(raw);
    await writer.close();
    await reading;
    var out = new Uint8Array(total);
    var off = 0;
    chunks.forEach(function (c) {
      out.set(c, off);
      off += c.length;
    });
    return out;
  }

  /// archive: ArrayBuffer or Uint8Array of the whole ZIP.
  /// opts.maxUncompressed: reject archives whose total uncompressed size
  /// exceeds this (the Mac app uses 300 MB as ZIP-bomb protection).
  async function readZipEntries(archive, opts) {
    opts = opts || {};
    var maxUncompressed = opts.maxUncompressed || 300 * 1024 * 1024;
    var bytes = archive instanceof Uint8Array ? archive : new Uint8Array(archive);
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 22) fail();

    // Locate the End Of Central Directory record (scan the tail).
    var eocd = -1;
    var scanFrom = Math.max(0, bytes.length - (65535 + 22));
    for (var i = bytes.length - 22; i >= scanFrom; i--) {
      if (view.getUint32(i, true) === SIG.eocd) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) fail();

    var entryCount = view.getUint16(eocd + 10, true);
    var cdSize = view.getUint32(eocd + 12, true);
    var cdOffset = view.getUint32(eocd + 16, true);

    // ZIP64: values live in the zip64 EOCD pointed to by the locator record.
    if (entryCount === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      var loc = eocd - 20;
      if (loc < 0 || view.getUint32(loc, true) !== SIG.zip64Locator) fail();
      var z64 = view.getUint32(loc + 8, true) + view.getUint32(loc + 12, true) * 4294967296;
      if (z64 + 56 > bytes.length || view.getUint32(z64, true) !== SIG.zip64Eocd) fail();
      entryCount = view.getUint32(z64 + 32, true) + view.getUint32(z64 + 36, true) * 4294967296;
      cdSize = view.getUint32(z64 + 40, true) + view.getUint32(z64 + 44, true) * 4294967296;
      cdOffset = view.getUint32(z64 + 48, true) + view.getUint32(z64 + 52, true) * 4294967296;
    }

    if (cdOffset + cdSize > bytes.length) fail();

    // First pass: read the central directory and check the total size,
    // so a ZIP bomb is refused before anything is inflated.
    var metas = [];
    var totalUncompressed = 0;
    var p = cdOffset;
    for (var n = 0; n < entryCount; n++) {
      if (p + 46 > bytes.length || view.getUint32(p, true) !== SIG.central) fail();
      var flags = view.getUint16(p + 8, true);
      var method = view.getUint16(p + 10, true);
      var compSize = view.getUint32(p + 20, true);
      var uncompSize = view.getUint32(p + 24, true);
      var nameLen = view.getUint16(p + 28, true);
      var extraLen = view.getUint16(p + 30, true);
      var commentLen = view.getUint16(p + 32, true);
      var externalAttrs = view.getUint32(p + 38, true);
      var localOffset = view.getUint32(p + 42, true);
      var extraStart = p + 46 + nameLen;

      var wanted = [
        uncompSize === 0xffffffff,
        compSize === 0xffffffff,
        localOffset === 0xffffffff,
        false,
      ];
      if (wanted.some(Boolean)) {
        var vals = zip64Values(bytes.subarray(extraStart, extraStart + extraLen), view, extraStart, wanted);
        var vi = 0;
        if (wanted[0]) uncompSize = vals[vi++];
        if (wanted[1]) compSize = vals[vi++];
        if (wanted[2]) localOffset = vals[vi++];
      }

      var name = decodeName(bytes.subarray(p + 46, p + 46 + nameLen), flags);
      totalUncompressed += uncompSize;
      if (totalUncompressed > maxUncompressed) fail();

      metas.push({
        name: name,
        flags: flags,
        method: method,
        compSize: compSize,
        uncompSize: uncompSize,
        localOffset: localOffset,
        isSymlink: ((externalAttrs >>> 16) & 0xf000) === 0xa000,
        isDirectory: name.endsWith('/'),
      });
      p = extraStart + extraLen + commentLen;
    }

    var entries = [];
    for (var m = 0; m < metas.length; m++) {
      var meta = metas[m];
      if (meta.isDirectory) continue;
      if (meta.flags & 0x0001) fail(); // encrypted entries are not supported

      var lo = meta.localOffset;
      if (lo + 30 > bytes.length || view.getUint32(lo, true) !== SIG.local) fail();
      var lNameLen = view.getUint16(lo + 26, true);
      var lExtraLen = view.getUint16(lo + 28, true);
      var dataStart = lo + 30 + lNameLen + lExtraLen;
      if (dataStart + meta.compSize > bytes.length) fail();
      var raw = bytes.subarray(dataStart, dataStart + meta.compSize);

      var data;
      if (meta.method === 0) {
        data = raw.slice();
      } else if (meta.method === 8) {
        data = await inflate(raw);
      } else {
        fail();
      }
      if (data.length !== meta.uncompSize) fail();

      entries.push({ name: meta.name, data: data, isSymlink: meta.isSymlink } );
    }
    return entries;
  }

  var api = { readZipEntries: readZipEntries, inflate: inflate };
  global.T90Zip = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
