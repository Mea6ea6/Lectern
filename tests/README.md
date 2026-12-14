# Tests

`node tests/run.js` serves the app, opens `Lectern.html#selftest` in headless Chromium and fails if any format does not open or a script error appears (`--shots DIR` saves a screenshot). It needs `npm i playwright`.

- `presenter.js` — runs two real windows (presentation + companion) and walks document → video → song → document, a cross on a file, checking that the panel keeps its order, preview and buttons. `run.js` starts it at the end (`--no-presenter` skips it); `node tests/presenter.js` runs it alone.
- `phone.js` — (also: the own server is dead → screen and phone both use the second one, a late "Allow" still connects)   "From phone" end to end: the screen and a phone page in one browser, a local PeerJS server instead of PeerJS Cloud; a code, Allow, a 25 MB file byte for byte, a refused type, a second phone, Close. Needs `npm i peer`; without it the test says so and stops: `node tests/phone.js`.
- `big.js` — heavy files: a Word paragraph of 300 000 characters, a PowerPoint without slides, a CSV with 300 000 rows (opens fast, small in memory, "Load 50,000 more rows"). `node tests/big.js`.
- `units.js` — small parts on their own: the lesson timer (digits, step button), the RTF reader (bold, colour, centring), the text viewer's zoom keeping the reading place, double-tap zoom, quick page turns (no stray copy of an old page) and the service worker list (no `tests/` in the first download). `node tests/units.js`.
- `log.js` — the problem log: a damaged file, a script error, a rejected promise and a script that does not load are provoked, "Save problem log" is used, and the saved text must list them and must not contain the file name or folder paths. `node tests/log.js`.
- `send-parity.js` — the phone page must look like the site: its colours, shadows and radii are compared with `app/style.css` (light and dark). No browser needed: `node tests/send-parity.js`.
- `edge.js` — awkward files one by one (Cyrillic names with spaces, a password PDF, cut-off ZIP/PPTX/DOCX/XLSX/PDF, a 60 000-row XLSX, a PowerPoint with a video, files Lectern does not know). The files are made on the spot by `build-edge-cases.py` (needs qpdf, python-pptx, openpyxl). Not part of `run.js`, because it takes about a minute: `node tests/edge.js`.
- `build-pptx-fixtures.py` — rebuilds `fixtures/hard-objects.pptx`, `repair-ns0.pptx` and `repair-dangling.pptx` (the sources are in `pptx-fixtures/`).
- `fixtures/` — one small sample per format (including a damaged and an empty file that must be refused politely).
- `build-selftest-data.py` — packs the fixtures into `app/modules/selftest-data.js` so the same check works from a flash drive. Run it after changing a fixture.
- The checks themselves are listed at the top of `app/modules/selftest.js` (what must open and what text or element must appear).
