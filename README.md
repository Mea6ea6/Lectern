<div align="center">

<img src="icons/icon-192.png" width="96" alt="Lectern icon">

# Lectern

**A calm, offline file viewer for the classroom.**<br>
Open presentations, PDFs, documents, spreadsheets, photos, video and more straight from a flash drive, or install it as an app. Nothing to set up. Your files stay on your computer: the only things that can ever be sent are an anonymous error report and a file you choose to send, and only after you say yes.

<br>

<a href="https://github.com/Mea6ea6/Lectern/raw/main/downloads/Lectern-v1.0.0.zip"><img src="https://img.shields.io/badge/%E2%AC%87%20Download%20for%20flash%20drive-Lectern%20v1.0.0%20(zip)-1c1c1c?style=for-the-badge" alt="Download Lectern v1.0.0 for a flash drive"></a>
&nbsp;
<a href="https://lectern-wheat.vercel.app"><img src="https://img.shields.io/badge/Open%20in%20the%20browser-lectern--wheat.vercel.app-ffffff?style=for-the-badge&labelColor=ffffff&color=ffffff&logoColor=1c1c1c" alt="Open Lectern in the browser"></a>

<sub>Unzip, copy the <code>Lectern</code> folder to a flash drive, double-click <code>Lectern.html</code>. The zip also has <code>HOW-TO-USE.txt</code>.</sub>

<br><br>

<img src="docs/start-dark.png" width="49%" alt="Start screen, dark theme"> <img src="docs/library-light.png" width="49%" alt="File library, light theme">

<img src="docs/draw-dark.png" width="49%" alt="Pen and marker over a page"> <img src="docs/queue-dark.png" width="49%" alt="Queue">

</div>

<br>

## Why Lectern

A lecture hall computer is a locked-down machine with whatever office software happens to be installed. Lectern is one HTML file and a folder. It works on any modern browser, with no installation, no account and no internet.

- **Plug in, double-click, present.** Run `Lectern.html` from a flash drive.
- **One viewer for everything.** Presentations, PDF, documents, spreadsheets, photos (including iPhone HEIC), video, audio, books, archives, text.
- **Read-only by design.** You can't accidentally change a student's file.
- **Private.** Files are read locally in the browser and never uploaded anywhere. Two things are optional and off until you agree: anonymous error statistics, and sending a file that would not open (a button on its error page, one file at a time).
- **Built for touch boards.** Large targets, swipe, an immersive full-screen mode, pen and marker.

## Features

| | |
|---|---|
| **Library** | Thumbnails, search, type filter (the Filter button: tick several types at once, e.g. PDF and DOCX), sorting, details on <kbd>Space</kbd> |
| **Presentations** | Slide viewer, keyboard and touch navigation, overview, full screen |
| **PDF and documents** | Zoom (buttons, two-finger pinch, double tap, trackpad pinch), drag a zoomed page, fit to page or width, rotate, overview |
| **Pen and marker** | Draw over any page or slide: pen, see-through marker, eraser, a thickness slider (a circle around the pointer shows the real line width), colours, an eraser that rubs out only the part you touch, undo / redo, save as picture; the bar can be dragged and the page gets the whole screen. The file is never changed |
| **Continue where you stopped** | Every file remembers its slide / page; opening it again offers to continue from there (20 seconds to decide) |
| **Video & audio** | Volume (↑/↓, M), speed 0.25–2× (< >), time and hover time on the bar, frame step (, .), repeat, click = play/pause, double click = fullscreen |
| **Subtitles** | A .srt / .vtt with the same name next to the video is picked up automatically (C to toggle, or choose a file in More) |
| **Audio tags & cover** | Title, artist and cover art from mp3 / FLAC / M4A, on the cards and in the player |
| **Next file** | When a file ends, the next one of the same folder starts at once (video too). The queue goes first. Repeat: Off / All / One; Shuffle for music; "Play from" a folder, its subfolders or everything. The **Queue** window (next to More) lists the files and lets you drag them to change the order. <kbd>[</kbd> <kbd>]</kbd> or the arrow buttons switch files |
| **More video tools** | <kbd>J</kbd> / <kbd>L</kbd> jump 10 seconds, audio track choice (where the browser shows several). The More menu shows only what fits the file: music gets no zoom, laser or black screen |
| **Pen on video** | Pause and draw on the frame (More → Draw, or D) |
| **Queue** | Pick the files for a lesson (documents, slides, films, songs in any mix), put them in order, flip through them one after another. The number in the top bar ("2 / 5") opens the list: click a file, drag to reorder, the cross (on hover) takes a file out. A queue of different kinds is a plain list, with no playlist, shuffle or repeat. Cleared when the page reloads or another folder is opened |
| **Bookmarks** | Mark pages (<kbd>M</kbd>), see them on the progress bar and in the overview, jump with <kbd>,</kbd> <kbd>.</kbd> |
| **Laser pointer** | A red dot that follows the mouse or a finger (<kbd>L</kbd>). Hold the button or the finger and the dot leaves a line that stays until you let go, then fades; nothing is drawn on the page |
| **Timer** | Silent timer (<kbd>T</kbd>): countdown, or count up to a set time. The readout sits quietly in the top bar and in the file list header, and turns red when the time is reached |
| **Speaker notes** | PPTX and ODP notes in a side panel (<kbd>N</kbd>) |
| **Presenter view** | Two windows: slides on the projector, a companion window on your laptop with your speech (any file) plus a panel with the current and next slide, the notes and a shared timer (<kbd>P</kbd>). Slides turn from either window. The panel always has the same order, whatever the file: its name, a preview of the slide (or the picture of the film or song), the buttons (page buttons, or the player: time, state, a bar, previous file, ±5 s, play / pause, next file), one row with the slides of the file and the other files of the queue, and the notes (only when the file has some). Scroll the row sideways, click a slide to show it or a file to open it in the presentation window, point at a file and press the cross to take it out of the queue (More → Stop presenter view ends it). The companion window opens with a short note on what it is for (it can be switched off, and More → About this window brings it back); pen, laser and black screen stay in the presentation window. Works offline, for PDF, PowerPoint, video and audio |
| **Page animation** | Pages slide in a few pixels when you turn them (More → Page animation switches it off); cards slide in after a folder is chosen; respects the system's reduced-motion setting |
| **Fullscreen window** | More (top right) → Fullscreen window hides the browser's bars on any screen (Esc leaves) |
| **Hints** | Small designed tooltips with key hints appear when you pause over a button |
| **Video and audio** | A deliberately tiny player: play / pause and 5 seconds back / forward |
| **Themes** | Light and dark with a frosted-glass look |
| **Swiss style** | Black and white only, Inter typeface, shadows instead of outlines |
| **Installable PWA** | Works offline after the first load, opens files from the OS |
| **Drag and drop** | Drop files or whole folders into the window |

## Quick start

### From a flash drive

1. Download **[Lectern-v1.0.0.zip](https://github.com/Mea6ea6/Lectern/raw/main/downloads/Lectern-v1.0.0.zip)** and unzip it.
2. Copy the `Lectern` folder to the drive. Your files can be in any folder.
3. Double-click **`Lectern.html`** and press **Choose folder**.

More detail (browsers, Firefox's "upload" question, all shortcuts) is in `HOW-TO-USE.txt` inside the zip.

### In the browser or as an installed app

Open **<https://lectern-wheat.vercel.app>**. In Chrome or Edge use **Install** in the top bar: after that Lectern starts offline and can be chosen in *Open with…* for supported files.

## Keyboard shortcuts

| Key | Action |
|---|---|
| <kbd>/</kbd> | Search |
| <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> | Select a file, turn pages |
| <kbd>Enter</kbd> | Open the selected file |
| <kbd>Space</kbd> | Show file details |
| <kbd>Q</kbd> | Add the selected file to the queue |
| <kbd>Esc</kbd> | Close or go back |

### In the viewer

| Key | Action |
|---|---|
| <kbd>→</kbd> <kbd>Space</kbd> / <kbd>←</kbd> | Next / previous page (video and audio: 5 seconds; <kbd>Space</kbd> plays or pauses) |
| <kbd>D</kbd> | Pen and marker on / off (<kbd>1</kbd> pen, <kbd>2</kbd> marker, <kbd>3</kbd> eraser, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo, <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> redo) |
| <kbd>[</kbd> <kbd>]</kbd> | Previous / next file of the queue |
| <kbd>M</kbd> / <kbd>,</kbd> <kbd>.</kbd> | Bookmark this page / previous, next bookmark |
| <kbd>N</kbd> | Speaker notes (PPTX, ODP) |
| <kbd>P</kbd> | Presenter view: opens the companion window (in the companion: <kbd>↑</kbd> <kbd>↓</kbd> or <kbd>Page Up</kbd> <kbd>Page Down</kbd> turn the slides, <kbd>←</kbd> <kbd>→</kbd> turn this window's own file) |
| <kbd>L</kbd> | Laser pointer on / off |
| <kbd>T</kbd> | Timer |
| <kbd>G</kbd> / <kbd>F</kbd> | Overview / full screen |
| <kbd>B</kbd> <kbd>W</kbd> | Black / white screen |

## Supported formats

| Type | Extensions |
|---|---|
| Presentations | `pptx`, `ppsx`, `pptm`, `ppsm`, `potx`, `odp` |
| PDF | `pdf` |
| Documents | `docx`, `odt`, `rtf` |
| Spreadsheets | `xlsx`, `xls`, `csv`, `tsv`, `ods` |
| Images | `png`, `jpg`, `gif`, `webp`, `bmp`, `svg`, `avif`, `apng`, `ico`, `tiff`, `heic` |
| Video | `mp4`, `m4v`, `webm`, `mov`, `ogv`, `mkv` (if the browser knows its codec) |
| Audio | `mp3`, `wav`, `ogg`, `m4a`, `aac`, `flac`, `opus` |
| Books | `epub` |
| Text | `txt`, `md`, `log` |
| Code and data | `json`, `html` (shown as text, never run) |
| Archives | `zip` (lists the contents, nothing is unpacked) |

Video and audio play what the browser can play (MP4/H.264 and WebM are fine in Chrome, Edge and Safari). Old `.doc` and `.ppt` / `.pps` open as plain text (paragraphs, simple tables, slide titles and bodies — no pictures or layout; re-save as `.docx` / `.pptx` for the full look); old `.xls` opens like `.xlsx`. A file saved under the wrong extension (an RTF called `.doc`, a `.doc` called `.docx`) still opens correctly. Word and Excel files also show their charts (bar, line, area, pie, doughnut, scatter), shapes, text boxes, SmartArt and pictures; Excel keeps cell colours and column widths. Radar, bubble, doughnut, scatter, stock and surface charts work too, as do Excel formulas without a saved result (with their number formats), colour scales, data bars, icon sets and "cell is" rules; charts inside ODT/ODP files are drawn. Big sheets show 2000 rows at a time with a "Show more rows" button. 3D charts are drawn flat. ODF, RTF and EPUB are drawn by Lectern's own compact readers: text, lists, tables and pictures are shown; charts, animations and exotic layouts are not.

## Browser support

Chrome and Edge give the best experience: they can remember a chosen folder between sessions and install the app. Firefox works too; it asks to "upload" a folder, which only means *read locally*. Lectern explains this before the prompt. Dragging a folder into the window skips the question.

A web page can't see the full path of a chosen folder, so Lectern shows the folder name and file count.

## Tech stack

Plain HTML, CSS and JavaScript with no framework; a service worker and web manifest make it installable as an offline app. Documents are opened by libraries that load on demand (PDF.js, SheetJS, JSZip and others, listed under "Third-party software"), plus Lectern's own compact readers for ODF, RTF and EPUB. Python scripts (`make-sw.py`, `make-flash.py`) build the service worker and the flash-drive zip; `node tests/run.js` runs the self-check in headless Chromium.

## Project structure

```
Lectern.html            entry point
app/
  core.js … start.js  application logic (plain scripts, loaded in order: list, queue, thumbs, viewers, viewer-ui, viewer-queue, …)
  style.css             themes, glass system, layout
  fonts/  fonts.css     Inter, bundled locally
  lib/                  PDF, DOCX, PPTX, XLSX, HEIC libraries (loaded on demand)
  modules/              fmt-*.js (spreadsheets, ODF, RTF, zip, epub, media, pictures), legacy.js (old .doc/.ppt), office.js (charts, shapes, formulas), ink.js (pen), selftest.js — all loaded on demand
app/log.js               the problem log (see "Problem log" below)
send/                   the phone's page for "From phone" (the only part that is opened on the phone)
icons/                  app icons
docs/                   screenshots
downloads/              the flash-drive zip offered on the front page
HOW-TO-USE.txt          the instruction that goes into the zip
manifest.webmanifest    PWA manifest and file handlers
sw.template.js          service worker source
sw.js                   generated by make-sw.py
make-sw.py              regenerates sw.js with a fresh cache version
tests/                  `node tests/run.js` runs the self-check page in headless Chromium; sample files are in tests/fixtures
make-flash.py           builds the flash-drive zip (python3 make-flash.py 1.0.0 --howto)
vercel.json             hosting configuration
```

After changing any file, run `python3 make-sw.py` so installed copies pick up the update. For a release run `python3 make-flash.py X.Y --howto` and put the zip into `downloads/`.

## Fullscreen controls

With a mouse, the bars stay hidden in fullscreen: move the pointer to the top or bottom edge and both bars appear, they stay while the pointer is on them and go away shortly after it leaves; moving the mouse in the middle does nothing. The pointer itself hides after a moment without moving. With a finger, a tap in the middle of the page shows or hides the bars (the edges turn pages). Lectern follows whichever you used last, so a touch screen with a mouse works too.

## Touch boards

Swipes and pinches are handled by Lectern itself. A swipe that lands as two contacts (finger plus knuckle or palm) is a swipe, not a zoom: the page is zoomed only when the fingers really move apart or together. Inside the page everything inherits `touch-action: pan-y`, so the browser does not take swipes over or zoom the whole page.

## Folders and views

Files keep the folder they were in. With **Show folders** on (the folder button next to the view switch) the home screen shows one folder at a time, folders first, with a path bar above (Backspace or Alt+← goes one folder up). Turn it off for one flat list of everything. Searching always looks through all folders; the file's full path from the chosen folder is shown in its Details. Two views, remembered between launches:

- **Icons** — cards with a preview;
- **List** — one row per file: type, name, date, size;

The header (title, the search in the middle, and under it the buttons in groups with small titles: View, Arrange, Lists for the open folder on the left, and Open (Choose folder, Add files) apart on the right) stays on top, slides away while you scroll down and comes back at the first scroll up. Controls that cannot work in the current situation (for example "Keep place on the drive" without a chosen folder, or "Presenter view" for a picture) are not shown.

## Recent files

The **Recent** button (left of Queue) opens a list of the last files you opened from the folder, with the place you stopped at ("Slide 20 of 55") and when. Click a file to open it again; the cross removes it, "Clear the list" forgets them all. The list travels with the drive when "Keep place on the drive" is on.

## Keep place on the drive

By default Lectern remembers things in the browser of that computer: the page you stopped at, bookmarks, and the zoom / fit / rotation of each file. **More → Keep place on the drive** also writes them next to your files, so they travel with the flash drive:

- `Lectern-memory.json` — place in each file, bookmarks, zoom / fit / rotation, recent files, and the settings (theme, Large interface, Show tips, page-turn animation);
- `Lectern-drawings.json` — pen and marker drawings, per file and page (without the switch, drawings last only until the file is closed).

Both files are hidden from the file list. When a folder is opened, the newer entry wins. It needs Chrome or Edge and a folder chosen with **Choose folder** (the browser asks once for permission to write; after a restart it asks again when you press Reopen). Without that permission, or in Firefox/Safari, nothing breaks: everything stays on this computer. Files are written a moment after a change, so closing the tab at once may lose the last step. The drawings file keeps the last 60 drawn files. While the switch is on, a grey line under it in the menu shows the state (saved at …, needs permission with an Allow link, choose a folder first, could not write); if nothing can be written, one quiet message appears per session.

## Large interface

For a big room: **More → Large interface** makes the buttons, bars and dialogs 25% bigger (the open document itself is not touched). It is remembered between launches.

## From phone: also from a computer, cancel, reconnect

The phone page (`/send/`) also works on a computer: files can be dropped on the page. Every file in the list has a ✕ (a waiting file leaves the line, a file on its way is stopped on the screen too). If the connection drops while sending, the page reconnects by itself, the screen does not ask "Allow" again (same phone, recognised by a random id of that page visit), and the file that was on its way is sent again from the start (three tries). The phone page keeps its own small log (`Save problem log` on that page, no file names inside; nothing is sent automatically).

## Problem reports and privacy

Lectern collects problems quietly while it is used (the last 300 events, kept in the browser): script errors, files that failed to load, files that could not be opened or opened slowly, From-phone connection problems, and a count of files opened / failed per type. File names and folder paths are never written (only the type, e.g. `docx`, and the size). `tests/log.js` checks this.

Nothing leaves the computer unless the person says yes. Two optional things exist, both need internet and both are off by default:

- **Anonymous statistics.** On the first launch Lectern asks once (*Send statistics* / *No thanks*); it can be changed any time in **More ▸ Anonymous statistics**. If yes, when the page is closed one small report is sent with a fixed problem code (see the dictionary `TEL_CODES` in `app/telemetry.js`), the file type (e.g. `pdf`), how many times, up to 30 short log lines with names and paths already cut out, the app version, the browser and system name. Never file names, contents or folders. The core works fully offline either way.
- **Send this file.** When a file does not open, its error page offers *Send this file to the developer*. It asks once more (*No thanks* / *Send file*) and uploads that one file (up to 4 MB), without its name, only after the press.

The receivers are `api/stat.js` (writes valid reports to the Vercel log; it checks the format and a rate limit) and `api/report.js` (stores a file in a private Vercel Blob store; a daily limit applies). To run them yourself, deploy to Vercel, connect a **private** Blob store (it adds `BLOB_READ_WRITE_TOKEN`) and set the addresses at the top of `app/telemetry.js` (an empty `url` switches the whole feature off). `logDownload()` in the browser console still saves the whole local log as a text file.

## From phone

**From phone** (in the "Open" group, and on the empty start screen) lets a student or teacher send files from a phone to the classroom screen, with no cable, no account and nothing to install.

1. Press **From phone**. The screen shows a QR code and a 6-digit number.
2. On the phone, scan the QR code (or open `lectern-wheat.vercel.app/send/` and type the number).
3. The screen asks **Allow**. Press it only for your own phone.
4. On the phone choose *Photos and videos*, *Files* or *Take a photo*. The files appear in the list at once.

How it works: the phone page (`send/index.html`) and the screen talk directly (WebRTC); files never go through a server. Only the first handshake (a few hundred bytes) passes through the free public [PeerJS Cloud](https://peerjs.com/) service. The number lives only while the window is open, one phone connects at a time, nothing is accepted before **Allow**, only file types Lectern can open are taken, 500 MB per file. Received files are kept in memory until the page is reloaded. Needs internet on both devices; on a school network that isolates devices the phone may need mobile data. To use another handshake service, change `phoneConfig()` in `app/modules/phone.js`. Test: `node tests/phone.js` (needs `npm i peer`).

## Self-check

Open `Lectern.html#selftest` (on the flash drive, on a classroom board, in any browser). Lectern opens a small sample file of every format with the real viewers and shows what works on that device, with a "Copy report" button. The same page runs from the command line: `npm i playwright`, then `node tests/run.js`. After changing a sample file in `tests/fixtures/`, run `python3 tests/build-selftest-data.py`.

## Deploying to Vercel

Lectern is static: no build step.

1. Push this repository to GitHub.
2. In Vercel choose **Add New → Project** and import the repository.
3. Set **Framework Preset** to *Other*. Leave the build command empty and the output directory at the root.
4. Deploy. `vercel.json` serves `Lectern.html` at `/`.

## Taking the drive out

When files are chosen from a drive, Lectern copies them into memory one after another (small ones first) and says *All files are loaded. You can remove the drive.* Files above 600 MB, or beyond the memory Lectern may use, are still read from the drive: the notice says so.

## Admin phone

When a phone is allowed, a box asks: *Keep this phone connected*. Ticked, the phone stays when the window is closed and can keep sending files while someone presents (a mark in the header shows it). Not ticked, access is one-time and ends when the window is closed. The screen shows the name typed on the phone and its model.

## Helper server for "From phone"

"From phone" tries Lectern's own small server first (`server/`, see `server/README.md`: PeerJS mailbox + https + a TURN relay for Wi-Fi that blocks direct lines) and falls back to the free public PeerJS Cloud. The addresses live in one file, `app/modules/net.js`. The server is optional: without it everything still works through PeerJS Cloud.

## Third-party software

| Library | License |
|---|---|
| [PDF.js](https://github.com/mozilla/pdf.js) | Apache-2.0 |
| [docx-preview](https://github.com/VolodymyrBaydalka/docxjs) | Apache-2.0 (modified: theme fonts, pictures behind text; section breaks, theme fonts, pictures behind text; changes are noted in the file header) |
| [pptx-preview](https://github.com/meshesha/PPTXjs) | ISC |
| [SheetJS (@e965/xlsx)](https://www.npmjs.com/package/@e965/xlsx) | Apache-2.0 |
| [JSZip](https://stuk.github.io/jszip/) | MIT (dual MIT / GPLv3, used under MIT) |
| [UTIF.js](https://github.com/photopea/UTIF.js) + [pako](https://github.com/nodeca/pako) | MIT (TIFF pictures) |
| [emf-converter](https://www.npmjs.com/package/emf-converter) | Apache-2.0 (EMF / WMF pictures inside PowerPoint files) |
| [heic2any](https://github.com/alexcorvi/heic2any) | MIT. The bundle contains [libheif](https://github.com/strukturag/libheif) and libde265, which are LGPL-3.0 (commercial use allowed; the library is a separate, replaceable file `app/lib/heic2any.min.js`) |
| [PeerJS](https://peerjs.com/) | MIT ("From phone": the WebRTC connection) |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | MIT (the QR code) |
| [Inter](https://rsms.me/inter/) | SIL OFL 1.1 |

## License

Lectern is free for personal, teaching and study use, and may not be sold: [PolyForm Noncommercial 1.0.0](LICENSE). © 2026 Igor ([@Mea6ea6](https://github.com/Mea6ea6)).

The libraries listed above keep their own licences; they allow this use and their notices are kept in `app/lib/`.

## Thanks

Lectern is a free, one-person project. If it made a lesson easier, a star on GitHub or a short message to the author is the nicest thanks. More ▸ About Lectern shows the same.
