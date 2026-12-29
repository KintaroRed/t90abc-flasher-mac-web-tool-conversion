// WebHID transport, replacing the IOKit HIDLink in Sources/Protocol.swift.
//
// Chrome/Edge expose USB HID devices to web pages through WebHID
// (navigator.hid) on secure origins (HTTPS or localhost):
//   - requestDevice({filters:[{vendorId, productId}]}) opens the system
//     device picker; the user grants access once, after that getDevices()
//     returns the iron again and we can reconnect silently.
//   - device.sendReport(0, frame) sends one 64-byte output report, exactly
//     like IOHIDDeviceSetReport(..., kIOHIDReportTypeOutput, 0, ...) —
//     frames are padded with zeros to the report size.
//   - 'inputreport' events deliver replies. WebHID hands us the report
//     payload without a report-ID byte (event.reportId is separate), which
//     Proto.parseReply already tolerates either way.
//
// The flashing sequence below mirrors HIDLink.flash() step for step,
// including the safety checks and the 4-attempt per-chunk retry.
(function (global) {
  'use strict';

  var P =
    typeof module !== 'undefined' ? require('./protocol.js') : global.T90Protocol;
  var Proto = P.Proto;
  var FlashError = P.FlashError;

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function HIDLink() {
    this.device = null;
    this.opened = false;
    this.reports = [];
    this.waiters = new Set();
    this.onChange = null; // (connected: boolean) => void
    this._inputHandler = this._onInputReport.bind(this);
    this._listening = false;
  }

  HIDLink.isSupported = function () {
    return (
      typeof navigator !== 'undefined' &&
      'hid' in navigator &&
      typeof window !== 'undefined' &&
      window.isSecureContext !== false
    );
  };

  HIDLink.prototype._notifyWaiters = function () {
    var waiters = Array.from(this.waiters);
    waiters.forEach(function (w) {
      w.resolve();
    });
  };

  HIDLink.prototype._rejectWaiters = function (err) {
    var waiters = Array.from(this.waiters);
    waiters.forEach(function (w) {
      w.reject(err);
    });
  };

  /// Attach the global connect/disconnect listeners once and silently
  /// reconnect a previously granted device, if any.
  HIDLink.prototype.init = async function () {
    if (!HIDLink.isSupported()) return;
    if (!this._listening) {
      this._listening = true;
      navigator.hid.addEventListener('connect', (e) => {
        if (this._matches(e.target)) this._attach(e.target).catch(() => {});
      });
      navigator.hid.addEventListener('disconnect', (e) => {
        if (this.device === e.target) this._detach();
      });
    }
    try {
      var devices = await navigator.hid.getDevices();
      for (var i = 0; i < devices.length; i++) {
        if (this._matches(devices[i])) {
          await this._attach(devices[i]);
          break;
        }
      }
    } catch (e) {
      /* not granted yet, or the browser refused — the Connect button retries */
    }
  };

  HIDLink.prototype._matches = function (device) {
    return !!device && device.vendorId === Proto.vid && device.productId === Proto.pid;
  };

  /// Ask the user to pick the iron (must be called from a user gesture).
  /// Returns the device, or null if the picker was cancelled.
  HIDLink.prototype.requestUserDevice = async function () {
    if (!HIDLink.isSupported()) throw FlashError('err.disconnected');
    var devices = await navigator.hid.requestDevice({
      filters: [{ vendorId: Proto.vid, productId: Proto.pid }],
    });
    if (!devices || devices.length === 0) return null;
    await this._attach(devices[0]);
    return devices[0];
  };

  HIDLink.prototype._attach = async function (device) {
    if (this.device && this.device !== device && this.opened) {
      try {
        await this.device.close();
      } catch (e) {
        /* ignore */
      }
      this.opened = false;
    }
    this.device = device;
    device.addEventListener('inputreport', this._inputHandler);
    if (!this.opened) {
      await device.open();
      this.opened = true;
    }
    if (this.onChange) this.onChange(true);
  };

  HIDLink.prototype._detach = function () {
    this.device = null;
    this.opened = false;
    this.reports.length = 0;
    this._rejectWaiters(FlashError('err.disconnected'));
    if (this.onChange) this.onChange(false);
  };

  HIDLink.prototype._onInputReport = function (event) {
    var data = event.data;
    var bytes;
    if (data instanceof Uint8Array) {
      bytes = data.slice();
    } else {
      // DataView (real WebHID) — copy exactly the reported bytes.
      bytes = new Uint8Array(data.byteLength);
      bytes.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    }
    this.reports.push(bytes);
    if (this.reports.length > 64) this.reports.shift(); // never grow without bound
    this._notifyWaiters();
  };

  HIDLink.prototype._waitForReport = function (timeoutMs) {
    var self = this;
    return new Promise(function (resolve, reject) {
      var waiter = {
        resolve: function () {
          clearTimeout(waiter.timer);
          self.waiters.delete(waiter);
          resolve();
        },
        reject: function (err) {
          clearTimeout(waiter.timer);
          self.waiters.delete(waiter);
          reject(err);
        },
        timer: setTimeout(function () {
          self.waiters.delete(waiter);
          resolve(); // timeout: the caller re-checks its deadline
        }, timeoutMs),
      };
      self.waiters.add(waiter);
    });
  };

  HIDLink.prototype._write = async function (frameBytes) {
    if (!this.device || !this.opened) throw FlashError('err.disconnected');
    if (frameBytes.length > Proto.reportSize) throw FlashError('err.badFile');
    var rep = new Uint8Array(Proto.reportSize);
    rep.set(frameBytes);
    try {
      await this.device.sendReport(0, rep);
    } catch (e) {
      throw FlashError('err.usb', [(e && e.message) || String(e)]);
    }
  };

  HIDLink.prototype.send = async function (cmd, seq, data) {
    seq = seq || 0;
    data = data || new Uint8Array(0);
    this.reports.length = 0; // drop stale replies, like the Swift link does
    await this._write(Proto.frame(cmd, seq, data));
  };

  /// Sends a command and waits for the reply. null means timeout.
  HIDLink.prototype.request = async function (cmd, seq, data, timeoutMs) {
    seq = seq || 0;
    data = data || new Uint8Array(0);
    timeoutMs = timeoutMs == null ? 1000 : timeoutMs;
    await this.send(cmd, seq, data);
    var deadline = Date.now() + timeoutMs;
    for (;;) {
      while (this.reports.length > 0) {
        var parsed = Proto.parseReply(this.reports.shift());
        if (parsed) return parsed;
      }
      var remaining = deadline - Date.now();
      if (remaining <= 0) return null;
      await this._waitForReport(remaining);
    }
  };

  HIDLink.prototype.statusOK = async function (cmd, seq, data, timeoutMs) {
    var r = await this.request(cmd, seq, data, timeoutMs);
    return !!r && r[0] === 0;
  };

  HIDLink.prototype.devInfo = async function () {
    var r = await this.request(Proto.getDevInfo);
    return r ? P.parseDevInfo(r) : null;
  };

  /// Writes all blocks. callbacks: {progress(0..1), stage(key), log(line)}.
  HIDLink.prototype.flash = async function (blocks, callbacks) {
    callbacks = callbacks || {};
    var progress = callbacks.progress || function () {};
    var stage = callbacks.stage || function () {};
    var log = callbacks.log || function () {};

    if (!blocks || blocks.length === 0) throw FlashError('err.noFw');
    var info = await this.devInfo();
    if (!info) throw FlashError('err.noResponse');
    log(
      'Device 0x' +
        ('0000' + info.devType.toString(16).toUpperCase()).slice(-4) +
        ', firmware ' +
        info.date +
        ', mode 0x' +
        ('0' + info.runFlag.toString(16).toUpperCase()).slice(-2)
    );
    if (!info.inBootloader) throw FlashError('err.notBoot');
    // Every block must be meant for this device and be application data,
    // never a bootloader image.
    var fits = blocks.every(function (b) {
      return b.devType === info.devType && Proto.isAllowedFileType(b.fileType);
    });
    if (!fits) throw FlashError('err.wrongDevice');

    var total = blocks.reduce(function (s, b) {
      return s + b.data.length;
    }, 0);
    var done = 0;

    for (var bi = 0; bi < blocks.length; bi++) {
      var b = blocks[bi];
      stage(b.isLogo ? 'progress.writingLogo' : 'progress.writingFw');
      log('Block 0x' + ('0' + b.fileType.toString(16).toUpperCase()).slice(-2) + ', ' + b.data.length + ' bytes');
      if (!(await this.statusOK(Proto.setFwInfo, 0, b.header))) {
        throw FlashError('err.rejected');
      }
      if (!(await this.statusOK(Proto.startSend, 0, new Uint8Array(0), 5000))) {
        throw FlashError('err.noStart');
      }
      var seq = 0;
      var off = 0;
      while (off < b.data.length) {
        var chunk = b.data.subarray(off, Math.min(off + b.chunk, b.data.length));
        var ok = false;
        for (var attempt = 0; attempt < 4 && !ok; attempt++) {
          ok = await this.statusOK(Proto.sendData, seq, chunk);
        }
        if (!ok) throw FlashError('err.packet', [seq]);
        seq = (seq + 1) & 0xff;
        off += chunk.length;
        done += chunk.length;
        if (seq % 8 === 0 || off === b.data.length) {
          progress(total ? done / total : 1);
        }
      }
      await this.send(Proto.sendEnd);
      log('Block written');
    }

    await sleep(100);
    var okFinish = false;
    try {
      okFinish = await this.statusOK(Proto.finish, 0, new Uint8Array([0xa0]), 3000);
    } catch (e) {
      okFinish = false;
    }
    log(okFinish ? 'Finish: OK' : 'Finish: no reply (the iron is restarting)');
  };

  var api = { HIDLink: HIDLink, sleep: sleep };
  global.T90HIDLink = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
