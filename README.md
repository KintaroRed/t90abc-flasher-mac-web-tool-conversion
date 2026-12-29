# T90ABC Flasher for macOS — plus a web version for Chrome

**Update the firmware and change the boot logo of ALIENTEK T90A / T90B / T90C soldering irons on a Mac — or right in Chrome. No Windows needed.**

![T90ABC Flasher](docs/screenshot.png)

The official ALIENTEK updater (`ATK_T90.exe`) runs only on Windows. The original project is a small native Mac app that speaks the same USB protocol, so you can update your iron straight from macOS. **This repository is a conversion of that Mac app into a web app as well** (see the note below) — the macOS app (`Sources/`, `build.sh`) is still here unchanged, and the web version lives in [`docs/`](docs/).

- Updates the firmware from the official ALIENTEK package (ZIP, folder or `.atk` file)
- Changes the boot logo: English, Chinese or your own image
- Shows the version of each firmware in the package (for example 1.1.7)
- Tells you when a new version of the app is available (Mac app)
- Runs on Apple Silicon (M1 and newer) and Intel Macs with macOS 13 Ventura or later
- Web version for Chrome/Edge on macOS, Windows and Linux — nothing to install
- Interface in English, Russian, Ukrainian, Spanish, Portuguese, German and Chinese

> Unofficial tool, not affiliated with or endorsed by ALIENTEK. Use at your own risk.

## About this repository — a vibe-coded web conversion

This started as a fork of the original macOS project, [**flashbench/t90abc-flasher-mac**](https://github.com/flashbench/t90abc-flasher-mac). In December 2026 the owner of this repository had an AI coding agent ("vibe coding") convert it from a Mac-only Swift/IOKit app into a web app too:

- **Original:** native macOS app in Swift (`Sources/App.swift`, `Sources/Protocol.swift`), talking to the iron via IOKit. All the hard work — finding the ALIENTEK USB protocol (`VID 0x19F5`, `PID 0x3245`), the frame format, the `.atk` layout, the logo encoding — is the original author's.
- **This conversion, vibe-coded with AI:** the web version in [`docs/`](docs/) is a from-scratch port to HTML/CSS/JavaScript using Chrome's [WebHID API](https://developer.mozilla.org/en-US/docs/Web/API/WebHID_API) in place of IOKit. The protocol code ([`docs/js/protocol.js`](docs/js/protocol.js)) is a byte-for-byte port of `Sources/Protocol.swift`, the UI follows the Mac app, and all seven language translations were carried over. The browser replaces IOKit/`ditto` with built-in APIs (WebHID, `DecompressionStream` for ZIPs, Canvas for the logo, Wake Lock).
- **How it was tested:** automated tests run the protocol, ZIP reader and the whole flashing sequence against a simulated iron (`node --test tests/*.test.js`), and the web version was then exercised on a real T90A/B/C iron — which caught and fixed real-hardware issues (error reporting, report selection, mid-flash retries) documented in the commit/PR history here.

Because the web code was vibe-coded with AI, treat it like any newly written tool: everything is open source and testable in this repo, but give your first flash a watch. It is a community conversion — **not affiliated with or endorsed by ALIENTEK, and not written by the original macOS author.**

Licensing: the original Mac app is MIT-licensed ([LICENSE](LICENSE)); the web conversion in this repository is released under the same MIT license.

## Web version (Chrome)

**Try it live: [kintarored.github.io/t90abc-flasher-mac-web-tool-conversion](https://kintarored.github.io/t90abc-flasher-mac-web-tool-conversion/)** — the same flasher also runs as a static web app from [`docs/`](docs/) — no install, works on macOS, Windows and Linux from the browser. It talks to the iron through [WebHID](https://developer.mozilla.org/en-US/docs/Web/API/WebHID_API): the page asks Chrome for access to the T90 (VID `0x19F5`, PID `0x3245`) and then speaks the identical USB protocol as the Mac app ([`docs/js/protocol.js`](docs/js/protocol.js) is a port of [`Sources/Protocol.swift`](Sources/Protocol.swift)).

- **Browser:** Chrome or Edge (desktop). Firefox and Safari have no WebHID and show a notice instead — the rest of the page (choosing a package, logo preview) still works there.
- **Secure origin required:** WebHID is only available over HTTPS or on `localhost`. The page itself makes no other network requests; your firmware files never leave the browser.
- **How to use:** open the deployed page → click **Connect soldering iron…** and pick the device → turn the iron off, hold **B** and plug in the USB-C data cable → choose the firmware package (ZIP, folder or `.atk`; drag & drop works too) → **Update firmware** / **Install logo only**. Chrome remembers the permission, so later visits reconnect automatically. Keep the tab open while flashing — the page asks the browser to keep the screen awake and warns before the tab closes.

**Run or publish it**

```bash
python3 -m http.server 8000 --directory docs   # then open http://localhost:8000
```

To publish, enable GitHub Pages for this repository with source = the **`/docs`** folder (Settings → Pages → Deploy from a branch → `main` → `/docs` — GitHub's branch deploy only offers `/ (root)` and `/docs`, and the web app lives in `/docs` alongside the screenshot images), or copy the contents of `docs/` to any static host. Tests (protocol vectors, ZIP reader, and the flashing sequence against a simulated iron) run with `node --test tests/*.test.js`, no hardware needed.

## Download

**[Download T90ABC-Flasher-macOS.zip](https://github.com/flashbench/t90abc-flasher-mac/releases/latest/download/T90ABC-Flasher-macOS.zip)** (latest version)

Unzip it and move **T90ABC Flasher** to your *Applications* folder.

### First launch

The app is free and not yet signed with a paid Apple Developer certificate, so macOS blocks it the first time you open it. You only need to allow it once.

**macOS 15 Sequoia and later**

1. Double-click **T90ABC Flasher**. macOS says it could not verify the app. Click **Done**. Do not click *Move to Trash*.
2. Open **System Settings → Privacy & Security** and scroll down to the **Security** section.
3. Next to *“T90ABC Flasher” was blocked*, click **Open Anyway** and confirm with your password or Touch ID.
4. Open the app again and click **Open Anyway** in the dialog.

**macOS 13 Ventura and 14 Sonoma**

Right-click (or Control-click) **T90ABC Flasher**, choose **Open**, then click **Open** in the dialog.

**If there is no Open Anyway button**, run this once in Terminal (adjust the path if the app is not in Applications):

```bash
xattr -dr com.apple.quarantine "/Applications/T90ABC Flasher.app"
```

After this the app opens normally. Each new version needs to be allowed once again.

## How to use

1. Download the official firmware package from the [ALIENTEK download page](https://en.alientek.com/download/p-0-10.html). Look for **T90ABC Smart Soldering Iron**: one package covers the T90A, T90B and T90C.
2. Open T90ABC Flasher and click **Choose…**, or drag the downloaded ZIP into the window.
3. Turn the iron **off**. Press and hold **button B** (the one closest to the screen) and, **while holding it**, connect the iron to your Mac with a USB-C **data** cable. Release the button when the app shows **Ready to update** (green dot).
4. Click **Update firmware**, or **Install logo only** to change just the boot picture.
5. Wait for **Done**, unplug the cable and turn the iron on.

Do not unplug the cable or close the app while an update is running. The app keeps your Mac awake until it finishes.

### Custom boot logo

Select **Custom image** and pick any picture. The best size is **160 × 40 pixels**; other sizes are scaled down to fit on a black background. The preview shows exactly what will appear on the iron.

## Troubleshooting

| Problem | Solution |
|---|---|
| *Soldering iron not connected* | Use a USB-C **data** cable (some cables only charge). Hold button B *before* plugging in. |
| *The iron is not in update mode* | Unplug the cable, hold button B and plug it in again. |
| *WebHID is not available* (web version) | Use Chrome or Edge over HTTPS (or `localhost`). Firefox/Safari cannot talk to USB devices from a page. |
| *The iron is missing from the device picker* (web version) | Plug the iron in (holding B) *before* opening the picker, use a USB-C **data** cable, then click **Connect soldering iron…** again. |
| Auto-rotation behaves incorrectly after an update | Select the *auto-rotation fix* in the firmware list, install it once, then install the latest firmware again. |
| *error: qc* on the iron's screen after an update | Press both buttons together briefly, then flash only the *auto-rotation fix* (with **Also install the logo…** unchecked), then the latest firmware again (also without the logo), and install the logo last on its own with **Install logo only**. Flashing firmware and logo together in one run can trigger this; the iron is not bricked and still enters update mode normally. |
| The boot logo is Chinese again after a firmware update | Keep **Also install the logo selected below** checked when updating. |
| macOS says the app is damaged or cannot be opened | Follow [First launch](#first-launch). |

## Security and privacy

- **Open source.** All code is in this repository. There are no third-party libraries. (The web conversion was vibe-coded with AI assistance — see [About this repository](#about-this-repository--a-vibe-coded-web-conversion); its protocol, ZIP reader and flashing sequence are covered by automated tests in [`tests/`](tests/), and its safety checks mirror the Mac app's.)
- **No data collection.** The app contacts only `api.github.com`, to check for a newer version. Nothing about you or your Mac is sent. The web version makes no requests at all beyond fetching the page itself: firmware packages and images are read locally in the browser and never uploaded.
- **Firmware comes only from ALIENTEK.** No firmware files are included in this repository or in the app.
- **Built-in safety checks.** The app writes only to an ALIENTEK T90 in update mode, accepts only firmware made for this device type, refuses blocks that could overwrite the iron's bootloader, and rejects damaged or oversized files.

To report a security problem, see [SECURITY.md](SECURITY.md).

## Support

T90ABC Flasher is free. If it saved you from hunting for a Windows PC, you can support further development (more soldering irons and devices) with a small donation in **USDT**. Starring ⭐ the repository and sharing it with other T90 owners helps too.

| USDT · Tron (TRC20) — lowest fees | USDT · Ethereum (ERC20) |
|:---:|:---:|
| <img src="docs/usdt-trc20.png" width="220" alt="USDT TRC20 QR code"> | <img src="docs/usdt-erc20.png" width="220" alt="USDT ERC20 QR code"> |
| `TFwXNcoyRPULjHUsK6NL9wmJGAYZmWV2kY` | `0x1d1db5913f6406dbedf0b2c9c5f0f7a7f2bc06cf` |

> **Send only USDT, and only on the network shown above the address.** Other coins, or USDT sent over a different network, cannot be recovered.

Thank you! ❤️

## Build from source

Requires the Xcode Command Line Tools (`xcode-select --install`).

```bash
./build.sh
```

The app and the ZIP appear in `dist/`. Project links and the version number are set at the top of `build.sh`.

**Publishing an update:** raise `VERSION` in `build.sh`, run `./build.sh`, then create a GitHub release tagged `v<VERSION>` with `dist/T90ABC-Flasher-macOS.zip` attached. Installed copies offer the update on their next launch.

## How it works

In update mode the iron is a USB HID device (VID `0x19F5`, PID `0x3245`). Frames look like `[0xAF][cmd][seq][len][data…][checksum]`; replies start with `0xDF`.

| Command | Meaning |
|---|---|
| `0x10` | Read device info |
| `0x11` | Send block header |
| `0x12` | Start transfer |
| `0x13` | Data chunk (32 bytes for firmware, 40 for the logo) |
| `0x14` | End of block |
| `0x15` | Finish and restart |

Firmware data from `.atk` files is sent unchanged; the iron decrypts it itself. The logo block is `"ATKLOGO\0"`, width, height and RGB565 pixels, with every byte inverted. See [`Sources/Protocol.swift`](Sources/Protocol.swift) for the original implementation and [`docs/js/protocol.js`](docs/js/protocol.js) for the web port, which sends the identical frames over WebHID (`docs/js/hid.js`).

## License

[MIT](LICENSE). ALIENTEK and T90 are trademarks of their respective owner.
