// Flash-sequence tests against a simulated T90 bootloader (mock WebHID
// device). No hardware needed: the mock answers devInfo and per-chunk
// status replies exactly like the real iron does.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../docs/js/protocol.js');
const { HIDLink } = require('../docs/js/hid.js');
const { Proto } = P;

class MockDevice {
  constructor(opts) {
    opts = opts || {};
    this.vendorId = Proto.vid;
    this.productId = Proto.pid;
    this.listeners = {};
    this.sent = [];
    this.runFlag = opts.runFlag == null ? 0xb0 : opts.runFlag;
    this.devType = opts.devType == null ? 0x0208 : opts.devType;
    this.failNextData = opts.failNextData || 0;
    this.silent = !!opts.silent;
    this.collections = opts.collections || [];
    this.throwForReportIds = opts.throwForReportIds || [];
    this.failDataSendTimes = opts.failDataSendTimes || 0;
  }
  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }
  async open() {
    this.openCount = (this.openCount || 0) + 1;
  }
  async close() {
    this.closed = true;
  }
  reply(cmd, seq, payload) {
    const frame = new Uint8Array(64);
    frame[0] = 0xdf;
    frame[1] = cmd;
    frame[2] = seq;
    frame[3] = payload.length;
    frame.set(payload, 4);
    const ev = {
      data: new DataView(frame.buffer, frame.byteOffset, frame.byteLength),
      reportId: 0,
    };
    (this.listeners['inputreport'] || []).forEach((fn) => fn(ev));
  }
  async sendReport(reportId, data) {
    this.sent.push({ reportId, data: Uint8Array.from(data) });
    if (this.throwForReportIds.indexOf(reportId) >= 0) {
      const e = new Error('no such output report');
      e.name = 'InvalidAccessError';
      throw e;
    }
    if (this.silent) return;
    const cmd = data[1];
    const seq = data[2];
    if (cmd === Proto.sendData && this.failDataSendTimes > 0) {
      this.failDataSendTimes--;
      const e = new Error('transient endpoint refusal');
      e.name = 'UnknownError';
      throw e;
    }
    if (cmd === Proto.getDevInfo) {
      const d = new Uint8Array(21);
      d[0] = this.devType & 0xff;
      d[1] = (this.devType >> 8) & 0xff;
      d[2] = 20;
      d[5] = this.runFlag;
      d[18] = 26;
      d[19] = 1;
      d[20] = 8;
      this.reply(cmd, seq, d);
    } else {
      let payload = [0];
      if (cmd === Proto.sendData && this.failNextData > 0) {
        this.failNextData--;
        payload = [1]; // rejected once: the link must retry the same chunk
      }
      this.reply(cmd, seq, payload);
    }
  }
  commands() {
    return this.sent.map((s) => s.data[1]);
  }
}

async function linkedMock(opts) {
  const link = new HIDLink();
  const device = new MockDevice(opts);
  await link._attach(device);
  return { link, device };
}

function fwBlock() {
  const header = new Uint8Array([
    0x08, 0x02, 0, 0, 0xa0, 4, 10, 0, 0, 0, 26, 1, 8,
  ]);
  return new P.FwBlock(header, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
}

test('flash writes firmware then logo, with chunk retry', async () => {
  const { link, device } = await linkedMock({ failNextData: 1 });
  const logo = P.Logo.block(new Uint8Array([0x00, 0xf8]));
  const progress = [];
  const stages = [];
  const logs = [];
  await link.flash([fwBlock(), logo], {
    progress: (p) => progress.push(p),
    stage: (k) => stages.push(k),
    log: (s) => logs.push(s),
  });

  assert.deepEqual(device.commands(), [
    0x10, // devInfo
    0x11, 0x12, // setFwInfo, startSend
    0x13, 0x13, 0x13, 0x13, // 3 chunks of 4+4+2, first one retried
    0x14, // sendEnd
    0x11, 0x12, 0x13, 0x14, // logo block (1 chunk)
    0x15, // finish
  ]);
  // Every report is padded to 64 bytes, report ID 0.
  for (const s of device.sent) {
    assert.equal(s.reportId, 0);
    assert.equal(s.data.length, 64);
  }
  // Chunk sequence numbers: retry reuses seq 0; the rest increment.
  const dataSeqs = device.sent
    .filter((s) => s.data[1] === 0x13)
    .map((s) => s.data[2]);
  assert.deepEqual(dataSeqs, [0, 0, 1, 2, 0]);
  // First chunk payload and the setFwInfo header went out intact.
  assert.deepEqual([...device.sent[3].data.subarray(4, 8)], [1, 2, 3, 4]);
  assert.deepEqual([...device.sent[1].data.subarray(4, 17)], [...fwBlock().header]);
  // Finish carries [0xA0].
  const finish = device.sent[device.sent.length - 1];
  assert.equal(finish.data[3], 1);
  assert.equal(finish.data[4], 0xa0);

  assert.deepEqual(stages, ['progress.writingFw', 'progress.writingLogo']);
  assert.equal(progress[progress.length - 1], 1);
  assert.ok(logs.some((l) => l.indexOf('Device 0x0208') === 0));
  assert.ok(logs.includes('Finish: OK'));
});

test('refuses firmware for a different device type', async () => {
  const { link, device } = await linkedMock({ devType: 0x0209 });
  await assert.rejects(link.flash([fwBlock()], {}), (e) => e.key === 'err.wrongDevice');
  // Nothing but the devInfo probe was sent.
  assert.deepEqual(device.commands(), [0x10]);
});

test('refuses when the iron is not in update mode', async () => {
  const { link, device } = await linkedMock({ runFlag: 0x10 });
  await assert.rejects(link.flash([fwBlock()], {}), (e) => e.key === 'err.notBoot');
  assert.deepEqual(device.commands(), [0x10]);
});

test('switching devices closes the old one and opens the new one', async () => {
  const { link, device } = await linkedMock({});
  const other = new MockDevice({});
  await link._attach(other);
  assert.equal(device.closed, true);
  assert.equal(other.openCount, 1);
  assert.equal(link.device, other);
  const info = await link.devInfo();
  assert.equal(info.inBootloader, true);
});

test('uses the output report declared in the HID descriptor', async () => {
  // Numbered report: id 2, 63 data bytes (504 bits) — +1 id byte on the
  // wire = the 64-byte frame the iron expects.
  const collections = [
    {
      outputReports: [
        { reportId: 2, items: [{ reportSize: 504, reportCount: 1 }] },
      ],
    },
  ];
  const { link, device } = await linkedMock({ collections });
  await link._write(new Uint8Array([0xaf, 0x10, 0, 0, 0x41]));
  assert.equal(device.sent[0].reportId, 2);
  assert.equal(device.sent[0].data.length, 63);
  assert.deepEqual([...device.sent[0].data.subarray(0, 5)], [0xaf, 0x10, 0, 0, 0x41]);
});

test('falls back when sendReport rejects the declared report', async () => {
  const collections = [
    {
      outputReports: [
        { reportId: 7, items: [{ reportSize: 512, reportCount: 1 }] },
      ],
    },
  ];
  const { link, device } = await linkedMock({
    collections,
    throwForReportIds: [7],
  });
  await link._write(new Uint8Array([0xaf, 0x10, 0, 0, 0x41]));
  // First attempt (report 7) rejected, fallback (report 0, 64 B) worked.
  assert.deepEqual(
    device.sent.map((s) => s.reportId),
    [7, 0]
  );
  assert.equal(device.sent[1].data.length, 64);
  // The working config is remembered: no more failing attempts.
  await link._write(new Uint8Array([0xaf, 0x10, 0, 0, 0x41]));
  assert.deepEqual(
    device.sent.map((s) => s.reportId),
    [7, 0, 0]
  );
});

test('USB errors carry the browser error text, not NaN', async () => {
  const { link } = await linkedMock({
    throwForReportIds: [0],
    collections: [
      {
        outputReports: [
          { reportId: 0, items: [{ reportSize: 512, reportCount: 1 }] },
        ],
      },
    ],
  });
  await assert.rejects(link._write(new Uint8Array([1, 2, 3])), (e) => {
    return (
      e.key === 'err.usb' &&
      e.detail.indexOf('InvalidAccessError') >= 0 &&
      e.detail.indexOf('no such output report') >= 0 &&
      e.args[0].indexOf('NaN') < 0
    );
  });
});

test('transient sendReport failures during a chunk are retried, not fatal', async () => {
  // sendReport refuses 3 times in a row on data chunks (seen on real
  // hardware when the logo block started after the firmware block).
  // _write's two rounds absorb 2; the chunk retry must absorb the rest.
  const { link, device } = await linkedMock({ failDataSendTimes: 3 });
  const logs = [];
  await link.flash([fwBlock()], { log: (s) => logs.push(s) });
  assert.ok(logs.includes('Finish: OK'));
  const seq0 = device.sent.filter((s) => s.data[1] === 0x13 && s.data[2] === 0);
  assert.equal(seq0.length, 4); // 3 refusals + 1 accepted, same seq
});

test('times out when the iron does not respond', async () => {
  const { link } = await linkedMock({ silent: true });
  await assert.rejects(link.flash([fwBlock()], {}), (e) => e.key === 'err.noResponse');
});
