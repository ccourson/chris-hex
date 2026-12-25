# Chris Hex

A lightweight, privacy-focused browser binary editor from Chrisbot Labs, inspired by classic hex editors such as Frhed. Independently implemented; not affiliated with Frhed.

## Quick start

On a Chromebook with Linux enabled, unzip the release, then:

```bash
cd chris-hex
python3 -m http.server 8000
```

Open http://localhost:8000 in Chrome. No Node.js dependencies, build step, or backend required. The app starts with a 512-byte sample; the identical sample is also in `examples/sample.bin`.

## Features

- Open or drag and drop local binary files, create an empty file, and download the edited bytes.
- Synchronized 16-byte hex and ASCII views, with current byte/range highlighting.
- Click a byte or use the arrow keys. In hex mode, type two hexadecimal digits to overwrite one byte; in ASCII mode, type a printable ASCII character.
- Shift + click or Shift + arrow to select a range. Copy selected bytes as hex, or delete the range.
- Insert, append and paste hex bytes. Use an `APPEND:` prefix in either insertion or paste dialog to add bytes after the final byte. Plain paste overwrites existing bytes; it inserts into an empty file.
- Undo/redo with bounded history; byte changes highlighted relative to the most recent opened or downloaded version.
- Go to a decimal or hexadecimal offset (e.g. `128`, `0x80`, `80h`).
- Find exact hex patterns or case-sensitive UTF-8 text; repeat Next to cycle matches.
- Data inspector for binary bit toggling, signed/unsigned 8-, 16-, 32-bit integers, 32-/64-bit floating point and little-/big-endian byte orders.
- Light/dark themes; responsive layout with a horizontally scrollable editor on narrow windows.

## File handling and privacy

Everything happens locally in memory. There are no analytics, third-party dependencies, server uploads, cookies, or accounts. Only the theme preference is saved in local storage. Files are not autosaved; **Download** generates a new local copy and requests a browser download. It does not overwrite the source file on disk. The app considers the current revision downloaded when the download is requested; check your browser's downloads to confirm completion. Incomplete two-digit hex entry is discarded when changing selection or downloading.

The editor holds up to 64 MiB in memory. It displays 1 KiB per page rather than rendering all bytes at once. Insert/delete copy the buffer when changing length; changed-byte highlighting is positional (inserting bytes can therefore highlight shifted content). Undo tracks up to 1,000 operations, with a 16 MiB history-payload target; a single larger edit may be retained. Hex clipboard copying is limited to 1 MiB. Browser clipboard access may require localhost or HTTPS; the fallback displays selectable text. Search is exact, not wildcard or regex.

## Development

```bash
npm test
```

Tests use Node.js' built-in test runner (Node 20+); no npm install is needed. The app itself needs no Node.js. The GitHub Actions workflow runs these tests.

```text
index.html             App shell
css/style.css          Responsive interface and themes
js/app.js              UI and keyboard bindings
js/binary-buffer.js    Independent binary buffer and inspector logic
examples/sample.bin    512-byte demonstration file
tests/                 Node.js unit tests
```

## Deployment

Publish the repository root with GitHub Pages (Settings → Pages → Deploy from a branch → main / root). All assets use relative URLs.

## Roadmap

Potential later versions: configurable bytes per row and virtual scrolling, bookmarks and search/replace, file comparison, reusable binary structure templates, integration with Chris Forth, and an offline PWA.

MIT license.
