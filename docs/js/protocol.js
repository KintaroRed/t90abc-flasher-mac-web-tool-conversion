// USB HID update protocol of the ALIENTEK T90 bootloader.
// Byte-for-byte port of Sources/Protocol.swift (the same protocol the
// official Windows updater ATK_T90.exe uses).
//
// Frame:    [address][command][sequence][length][data…][checksum]
// Address:  0xAF from the computer, 0xDF in replies from the iron.
// Checksum: (256 - sum of all frame bytes % 256) & 0xFF.
// .atk file: blocks of "13-byte header + data". The data is already encrypted;
// the iron decrypts it itself, so it is sent unchanged.
//
// Pure logic only — no browser APIs — so it also runs under Node for tests.
(function (global) {
  'use strict';

  var Proto = {
    vid: 0x19f5,
    pid: 0x3245,
    devType: 0x0208,
    addrHost: 0xaf,
    addrDev: 0xdf,
    reportSize: 64,

    getDevInfo: 0x10,
    setFwInfo: 0x11,
    startSend: 0x12,
    sendData: 0x13,
    sendEnd: 0x14,
    finish: 0x15, // with byte 0xA0: finish and start the new firmware

    // Block types the official updater treats as application data (firmware 0xA0,
    // logo 0xA1). Anything else could target the bootloader itself, so it is
    // never sent.
    allowedFileTypesMin: 0xa0,
    allowedFileTypesMax: 0xaf,
    isAllowedFileType: function (t) {
      return t >= Proto.allowedFileTypesMin && t <= Proto.allowedFileTypesMax;
    },

    checksum: function (bytes) {
      var sum = 0;
      for (var i = 0; i < bytes.length; i++) sum += bytes[i];
      return (256 - (sum % 256)) & 0xff;
    },

    frame: function (cmd, seq, data) {
      data = data || [];
      var body = new Uint8Array(5 + data.length);
      body[0] = Proto.addrHost;
      body[1] = cmd & 0xff;
      body[2] = seq & 0xff;
      body[3] = data.length & 0xff;
      body.set(data, 4);
      body[body.length - 1] = Proto.checksum(body.subarray(0, body.length - 1));
      return body;
    },

    /// Reply payload, or null if this is not a valid reply from the iron.
    /// WebHID delivers the report without a report-ID byte, but keep the
    /// macOS logic: tolerate one report-ID byte left in front of the frame.
    parseReply: function (buf) {
      var b = buf;
      if (b.length > 1 && b[0] !== Proto.addrDev && b[1] === Proto.addrDev) {
        b = b.subarray(1);
      }
      if (b.length < 6 || b[0] !== Proto.addrDev) return null;
      var n = b[3];
      if (b.length < n + 6) return null;
      // The reply checksum is not verified, exactly like the official updater:
      // its format in replies is not confirmed, and checking it could reject
      // valid replies.
      return b.slice(4, 4 + n);
    },
  };

  /// Error carrying a translation key (see Sources/Strings.swift).
  function FlashError(key, args) {
    var err = new Error(key);
    err.name = 'FlashError';
    err.key = key;
    err.args = args || [];
    return err;
  }

  function parseDevInfo(d) {
    if (!d || d.length < 21) return null;
    var dateKnown =
      d[18] >= 20 && d[18] <= 99 && d[19] >= 1 && d[19] <= 12 && d[20] >= 1 && d[20] <= 31;
    var sn = '';
    for (var i = 6; i < 18; i++) {
      sn += ('0' + d[i].toString(16)).slice(-2).toUpperCase();
    }
    return {
      devType: d[0] | (d[1] << 8),
      hwVer: d[2],
      appVer: d[3],
      runFlag: d[5],
      sn: sn,
      dateKnown: dateKnown,
      date: '20' + pad2(d[18]) + '-' + pad2(d[19]) + '-' + pad2(d[20]),
      // In update mode the bootloader often reports empty fields (0xFF), so the
      // installed version is unknown. Only real calendar dates count.
      get hwKnown() {
        return this.hwVer !== 0xff && this.hwVer !== 0;
      },
      get inBootloader() {
        return this.runFlag >= 0xb0;
      },
    };
  }

  function pad2(n) {
    return ('0' + n).slice(-2);
  }

  function FwBlock(header, data) {
    this.header = header; // 13 bytes
    this.data = data;
  }
  Object.defineProperties(FwBlock.prototype, {
    devType: {
      get: function () {
        return this.header[0] | (this.header[1] << 8);
      },
    },
    fileType: {
      get: function () {
        return this.header[4];
      },
    },
    chunk: {
      get: function () {
        return this.header[5];
      },
    },
    isLogo: {
      get: function () {
        return this.fileType === 0xa1;
      },
    },
    date: {
      get: function () {
        return '20' + pad2(this.header[10]) + '-' + pad2(this.header[11]) + '-' + pad2(this.header[12]);
      },
    },
  });

  /// Largest .atk file accepted (official files are about 100 KB).
  var MAX_ATK_SIZE = 4 * 1024 * 1024;

  function parseATK(raw) {
    if (raw.length > MAX_ATK_SIZE) throw FlashError('err.badFile');
    var blocks = [];
    var pos = 0;
    while (pos < raw.length) {
      if (pos + 13 > raw.length || blocks.length >= 8) throw FlashError('err.badFile');
      var hdr = raw.slice(pos, pos + 13);
      var size = hdr[6] | (hdr[7] << 8) | (hdr[8] << 16) | (hdr[9] << 24);
      pos += 13;
      // Chunk must fit one 64-byte HID report together with the 5 framing bytes.
      var ok =
        hdr[5] > 0 &&
        hdr[5] <= Proto.reportSize - 6 &&
        Proto.isAllowedFileType(hdr[4]) &&
        size > 0 &&
        size <= raw.length - pos;
      if (!ok) throw FlashError('err.badFile');
      blocks.push(new FwBlock(hdr, raw.slice(pos, pos + size)));
      pos += size;
    }
    if (blocks.length === 0) throw FlashError('err.badFile');
    return blocks;
  }

  /// Firmware versions by build date (from the ALIENTEK change log),
  /// written the way the iron shows them in its menu (V:1.1.6).
  var KNOWN_VERSIONS = {
    '2026-11-30': '1.1.7',
    '2026-08-17': '1.1.6',
    '2026-05-12': '1.1.5',
    '2026-03-04': '1.1.4',
    '2026-01-08': '1.1.3',
    '2025-12-05': '1.1.1',
    '2025-11-28': '1.1.0',
    '2025-11-19': '1.0.9',
    '2025-10-17': '1.0.8',
    '2025-09-04': '1.0.7',
    '2025-08-21': '1.0.6',
    '2025-08-08': '1.0.5',
    '2025-07-18': '1.0.3',
    '2025-07-14': '1.0.0',
  };

  function prettyDate(iso) {
    var p = String(iso).split('-');
    return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : iso;
  }

  var Logo = {
    w: 160,
    h: 40,

    /// RGBA pixels -> RGB565 little-endian bytes (the on-iron format).
    rgb565LE: function (rgba, width, height) {
      var bytes = new Uint8Array(width * height * 2);
      for (var i = 0; i < width * height; i++) {
        var r = rgba[i * 4],
          g = rgba[i * 4 + 1],
          b = rgba[i * 4 + 2];
        var v = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
        bytes[i * 2] = v & 0xff;
        bytes[i * 2 + 1] = (v >> 8) & 0xff;
      }
      return bytes;
    },

    block: function (pixels, w, h) {
      w = w || Logo.w;
      h = h || Logo.h;
      var payload = [];
      var magic = 'ATKLOGO';
      for (var i = 0; i < magic.length; i++) payload.push(magic.charCodeAt(i));
      payload.push(0);
      payload.push(w & 0xff, (w >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff);
      for (var j = 0; j < pixels.length; j++) payload.push(pixels[j]);
      var size = payload.length;
      var hdr = new Uint8Array([
        Proto.devType & 0xff,
        (Proto.devType >> 8) & 0xff,
        0,
        0,
        0xa1,
        40,
        size & 0xff,
        (size >> 8) & 0xff,
        (size >> 16) & 0xff,
        (size >> 24) & 0xff,
        0,
        0,
        0,
      ]);
      // The ATK cipher with an all-zero key reduces to inverting every byte
      // (the firmware data in .atk files is encoded the same way).
      var data = new Uint8Array(size);
      for (var k = 0; k < size; k++) data[k] = (~payload[k]) & 0xff;
      return new FwBlock(hdr, data);
    },
  };

  var api = {
    Proto: Proto,
    FlashError: FlashError,
    parseDevInfo: parseDevInfo,
    FwBlock: FwBlock,
    MAX_ATK_SIZE: MAX_ATK_SIZE,
    parseATK: parseATK,
    KNOWN_VERSIONS: KNOWN_VERSIONS,
    prettyDate: prettyDate,
    Logo: Logo,
  };

  global.T90Protocol = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
