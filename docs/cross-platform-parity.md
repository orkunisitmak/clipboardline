# One product on macOS and Windows

ClipBoardLine is one product on two operating systems. A user-visible feature,
shortcut or behavior change applies to both platforms by default. Implement and
validate both sides in the same change. An operating-system API difference is an
implementation detail, not permission to omit the corresponding feature.

If a native limitation requires a different behavior, document the exact affected
platform, user impact and reason in the shared contract's `nativeExceptions` and
review it explicitly. Command/Option on macOS and Control/Alt on Windows are the
current documented modifier-name difference; the actions keep the same meaning.
Never silently remove one platform from `defaultPlatforms`.

## Global access

Fresh installations use Control+Option+T on Mac and Control+Alt+T on Windows
for the shelf toggle, and Control+Option/Alt+S for shared search. Existing saved
Windows Control+Alt+Space or other custom choices remain unchanged. Global
Library and copy-latest-image shortcuts are configurable and off by default on
both platforms. Windows also keeps its configurable screenshot shortcut.
Settings can record or switch off each global action. A rejected replacement
keeps any previously working registration; copy-latest preserves the external
application's focus and copies the rendered image without opening the shelves.

## Executable shelf contract

[`contracts/shelf-behavior.json`](../contracts/shelf-behavior.json) is the shared,
versioned behavioral specification. Its synthetic items use portable aliases and
are listed newest first. Every step contains an expected active row, focused
item, complete selection, visible rows and native search-editing state.

The current twenty-two scenarios (138 observations per platform) cover one selected image on opening, reopening,
hidden/empty/filtered image fallback, column-preserving vertical navigation and
clamping, hidden/empty row skipping, horizontal navigation, adding and hiding
rows, search caret keys, empty shelves, remapping, disabling and restoring defaults,
and Enter, S, P, Space and Ctrl/Command+C doing nothing on an empty active shelf
while other shelves hold items (`command` steps also observe their `effects`:
any copy, preview, pin or take down; the expected list is empty). M also opens markup for the focused shelf photo directly; empty and non-image shelves ignore it. Marker drag, saved marks and native text input guards are covered by the nearby annotation interaction tests on both platforms.
Mac preview mouse coverage sends down/drag/up events through the real nonactivating
panel and checks recorded vectors and composited pixels; a control view verifies
window-level delivery in the test process. The canvas accepts first mouse during
markup/crop so a non-key preview can draw. Windows uses its existing renderer
pointer handlers and has no AppKit first-mouse gate.
The
`tracking-parameter-links` scenario copies links through the real stores
(`LibraryStore.captureLink`, `Store.insert`); its `copyLink` steps report which stored
link (numbered by first appearance) the copy resolved to and that link's stored address.
A future user-visible change must add
or amend the relevant scenarios and both adapters in the same change. Extend the
contract's scope as the product grows; passing the current shelf scenarios is not
a claim that every feature has cross-platform coverage.

A scenario with `stacked: true` runs with the stacked layout on. `stacked-shelves` puts the visible
shelves on one rope: images on the left, then files, links and texts, each as its own
pile with the newest card on top. Left and Right browse a pile; Up, Down and Tab move between piles
and arrive at the card on top. It is off by default on both platforms.

An item set can hold `file` items, and a text with `ready: true` is a ready text.
`file-shelf-navigation-and-toggle` and `stacked-shelves-with-files` cover the Files shelf;
`ready-texts-lead-the-shelf-and-stay` checks that a ready text is first and that S leaves it.
`copied-files-shelf`, `ready-texts` and `qr-links` describe the rest. The Windows file list, thumbnails
and QR scan of a real screenshot need native Windows acceptance; the Node tests do not cover them.

`policy.sharedBehaviors` records shared user-visible behavior outside shelf
navigation, with how macOS and Windows each implement it; the checker rejects an
entry missing either platform. `localized-notices` requires notices and the
shortcut-conflict message to follow the selected language, including refilled
templates such as `Exported %d · failed %d`. Its Windows evidence is the
renderer test that runs the shipped export through the Export shortcut.
`localized-selection-count` requires the Library footer and the multi-selection
details panel to show the count with the localized `%d selected` entry. The
Windows folder picker uses the same entry; the macOS folder picker keeps its own
`Pin %d items to a folder` heading.
`link-title-charset` requires a fetched page title to be decoded with the page's
declared character set (byte-order mark, `Content-Type`, XHTML declaration, early
`<meta charset>` outside comments, raw-text elements and quoted attributes),
falling back to windows-1252, so windows-1254 pages show their Turkish letters.
`link-preview-unclosed-blocks` requires a link preview to ignore comments and script, style and
textarea elements the way a browser parses them: an unclosed one hides the rest of the page, while a
custom element such as `<script-widget>`, a marker inside a meta attribute value or a marker inside
any tag's quoted attribute value starts nothing, and a quoted `>` inside a script, style or textarea
start tag does not end it.
`image-recopy-dedupe` requires copying the same image again to keep one Library item,
moved to the front with its pin, name, tags and folders.
`note-survives-matching-copy` requires a note made with New note to stay as it is when
the same text is copied: the copy becomes its own item and no note moves to the shelf
or to Trash.
`link-tracking-parameters` requires a link copied again with different `utm_*`,
`fbclid` or `gclid` parameters to be the same item, keeping its first stored address,
while any other query parameter or fragment makes a separate item; both adapters
run the `tracking-parameter-links` scenario.
`mixed-selection-pin` requires Pin on a
selection of pinned and unpinned items to pin all of them, and to unpin only
when every selected item is already pinned; the Library keyboard contract executes
this on both platforms with an image, a text and a link selected.
`search-sort` requires starting a Library search on Newest first to switch the
sort to Best match, and clearing it to switch back. Best match is the Mac order
on both platforms: literal matches newest first, then images matched by meaning
in the model's order; Windows no longer reorders text matches by a title score.
`subfolder-title` requires the Library title of a subfolder to list every
ancestor, outermost first (`Parent / Child`, `Parent / Middle / Child`), so
same-named subfolders of different parents can be told apart.
`folder-menu-path` requires the same full path wherever an item is added to,
moved to or listed in a folder: the Add to folder and Move to folder choices and
the Folders list of the details panel.
`name-and-pin-names-the-selection` requires Name and pin started from a menu on
an item inside a selection of more than one to name every selected item, like
the shortcut; an item outside the selection is named alone and the selection stays.
`link-title-format-characters` requires a fetched page title to keep the
zero-width joiner and non-joiner (emoji sequences, Persian words) while removing
the bidirectional marks, embeddings, overrides and isolates that can spoof a title,
whether written directly or as numeric references; numeric references to control
code points stay literal.
`trash-restore-selection` requires restoring items from Library Trash to move
focus and selection to the first item that remains in Trash and to clear the
details panel when none remain.
`trash-permanent-delete-and-empty` requires Delete permanently for the selected
Trash items and Empty Trash for all of them on both platforms: each asks with the
number of items it will erase and erases exactly those, so an item restored or
trashed while the confirmation is open stays, and the delete keys never erase
anything for good. macOS moves the app's own copies to the system Trash; Windows
removes its managed media files as its permanent deletion already did.
`trash-copy` requires the Copy action to stay enabled for an item in Library
Trash, as the copy shortcut already works there, while editing actions wait for
Restore.
`item-name-trimming` requires an item name to be used without surrounding
whitespace and a whitespace-only name to count as no name.
`folder-removal-view` requires removing a folder to return the Library to My
library only when the open view is that folder or one of its subfolders.
`inspector-title-length` requires a Library inspector title longer than 200 characters to be saved on both
platforms, up to 1 MiB of UTF-8 bytes.
`text-and-note-size-limit` requires a text or a note over 1 MiB of UTF-8 bytes to be refused on both
platforms, not 1 MiB of UTF-16 units on Windows.
`name-fold-keeps-script-marks` requires tag and folder names that differ only by a kana voiced mark or a
Devanagari or Thai vowel sign to stay distinct on both platforms.
`width-insensitive-search` also keeps a voiced kana and a Hangul syllable whole, so searching は or 하 does
not find ばら or 한국 on either platform.
`card-right-click` requires a right-click on a shelf or Library card to offer that card's actions
without a left-click first, and Pin and Copy to act on the whole selection when the card is one of
several selected cards. The reviewed `card-context-menu-form` exception records the form: a native
menu at the pointer on macOS, the searchable Actions palette on Windows, which reuses the palette's
commands, availability rules, shortcuts and translations and makes the right-clicked card the selection.
`item-display-title` requires an unnamed text to be titled by its first non-blank
line, trimmed and capped at 120 grapheme clusters (Untitled note when every line is
blank), and a link without a fetched title by its host name (Link when the stored URL
does not parse).
`item-name-validation` requires Name and pin to accept a trimmed name of 1-160
characters and at most 1024 UTF-8 bytes without control or line/paragraph
separators, and to reject anything else with `Enter a name (1–160 characters)`.
Its evidence is `LibraryStore.nameAndPin` on macOS and the Windows `model.test.cjs`
Name and pin case.
`unavailable-watched-folder` requires a watched folder that is unavailable, such as one on an
unmounted volume, to stay in the saved list while it is skipped, so adding or removing another
watched folder does not forget it.
`watched-folder-failures` records the shared failure notice for an image that
cannot be imported from a watched folder.

System screenshots reach the Images shelf by default on both platforms. macOS follows the
screenshot location set in the system and has no switch for it. Windows watches the Screenshots
known folder used by PrtSc, Win+Shift+S and Win+PrtSc, including a relocated or OneDrive-redirected
one, and adds Settings > General > Import Windows screenshots (`watchSystemScreenshots`, on by
default). The switch exists only on Windows: this is the reviewed `system-screenshots-setting`
exception in the shared contract. User impact: a Windows user can turn system screenshot import
off, a Mac user cannot; folders added under Watch image folders stay watched either way. The
Windows evidence is `windows/tests/watch-folders.test.cjs` (the folder is added while the setting
is on, never twice, and dropped when it is off) and the `model.test.cjs` setting case.

Captured-image peek reveal, non-activating focus preservation, 2.5 s auto-retract, hover/drag hold,
and the "When something new hangs" (`openAfterScreenshot`) setting are governed by
`captured-image-peek` in `contracts/shelf-behavior.json`, verified by
`ShelfPresentationTests.testCapturedImagePeekRespectsSettingKeepsNonActivatingPanelRetractsAfterDelayAndStaysOpenDuringDrag`
on macOS and `windows/tests/peek-acceptance.cjs` inside `windows/tests/electron-smoke.cjs` (source,
packaged, and installed builds) alongside `windows/tests/peek-controller.test.cjs` and
`windows/tests/renderer-ui.test.cjs`.

Shortcut recorder focus return is described in the shared `contracts/shortcut-recording.json` exception.
On Windows the recorder lives in the Settings DOM and must refocus a newly rendered
Record button by stable identity, not an already detached element. On macOS the
recorder is a separate nonactivating NSPanel: closing it ends native key-window
capture and lets AppKit choose the returning window and first responder. Mac
focus may return to the containing native window instead of the exact Settings
button; both platforms restore their owned global shortcut registrations.

The adapters execute application behavior:

- macOS: `CrossPlatformBehaviorContractTests` creates the actual `LibraryStore`,
  `Line` and `LineKeyboard` with isolated synthetic files and preferences. It
  emits observations while running XCTest. It does not display windows, read
  application fields, post keys or touch the system clipboard.
- Windows: `renderer-ui.test.cjs` executes the shipped `renderer.js` handlers in
  its DOM/IPC fixture and records the rendered selection and active row. CI runs
  this adapter on Windows. Running it on a Mac is useful development feedback,
  but is explicitly rejected as Windows acceptance by the release checker.

These tests compare executed states to a common contract. They do not grep
source code or maintain a duplicate navigation implementation as the oracle.
The separate native Windows source, packaged and installed acceptance suites
still validate keyboard input, real text/image paste, focus, Library, rendering
and updates. Native Mac paste and focus acceptance remains a separate check.
Neither synthetic adapter proves that a particular third-party editor accepts
an OS paste command.

## CI evidence and publication

The existing read-only workflows emit exact-source reports:

| Workflow | Artifact | Report inside artifact |
| --- | --- | --- |
| `macos.yml` (`macOS source`) | `clipboardline-macos-parity-<source SHA>` | `macos.json` |
| `windows.yml` (`Windows application`) | `clipboardline-windows-<source SHA>` | `validation/parity/windows.json` |

Windows CI also runs when Mac sources, shared tests, the contract or parity guard
changes. Both native-host workflows must succeed for the same public commit.
Reports bind the complete source revision, exact contract SHA-256, platform,
host and adapter mode to every observed step. Missing, duplicate, unknown or
failing observations, a changed contract, execution errors, a stale revision or
a Windows report generated on another OS stop verification.

Release tooling authenticates the successful workflow runs, repository,
revision, artifact digests and report paths, then invokes:

```sh
python3 scripts/check-cross-platform-parity.py \
  --source-revision <full-public-source-SHA> \
  --macos-report <downloaded-macos-report.json> \
  --windows-report <downloaded-windows-report.json> \
  --report <local-validation-summary.json>
```

JSON alone is not an authenticated CI result. This checker never substitutes for
trusted artifact provenance, both platform version checks, native acceptance,
package signatures or the verified counterpart feed/package required for a
unified Latest release. Mac and Windows use the shared product version while
keeping independent monotonically increasing build counters. Unchanged Mac
application source does not require a new Mac binary merely because Windows
implementation, tests, documentation or CI changed.

Local development commands:

```sh
python3 scripts/test-cross-platform-parity.py
CLIPBOARDLINE_PARITY_REPORT=local/validation/parity/macos.json \
  swift test --filter CrossPlatformBehaviorContractTests
cd windows
CLIPBOARDLINE_PARITY_REPORT=validation/parity/windows.json npm test
```

On Windows PowerShell, set `$env:CLIPBOARDLINE_PARITY_REPORT` before `npm test`.
Commit no generated evidence, real clipboard content, local preferences,
credentials or signing material.


## 1.7.6: restored shelf slide

Mac build75 and Windows build69 retain the prepared shelf contents and fixed
native window bounds while restoring the downward reveal/upward dismissal.
The retained layer tree moves for 420ms opening and 220ms closing, using matching
curves on both platforms. Rapid reversal continues from the current presentation
position; generation guards reject stale hide completions. Pointer input waits
for the moving content to settle; keyboard navigation remains available. Reduce
Motion uses immediate endpoints.

Native validation must observe real compositor movement and fixed window bounds,
not infer animation from the target transform. Keep the existing performance,
focus, selection, retained-card and hidden-edit acceptance checks. The genuine
Windows upgrade baseline is 1.7.5/build68: 545769250 bytes, SHA256
`d37f86b5e355a58e3303899aa6917efb495a7f1d2a02732fd7e843cc1ef442e7`,
source `0d71154257aef8042a53ee6ff169079eddbb42bd`.
Stage `clipboardline-1.7.6-build75`, then publish `windows-1.7.6-build69`
with that exact counterpart; both feeds must say 1.7.6 before Latest promotion.

## 1.7.8: keyboard-complete Library

Mac build78 and Windows build71 implement the same Library keyboard workflow.
See [the bilingual guide](library-keyboard.md). The additive
`contracts/library-keyboard.json` specifies 11 scenarios / 92 observations through the
shipping Mac Model/Store and Windows renderer/Store. This contract proves state,
not physical focus; native Mac focus/workflow tests, Cua acceptance and Windows
source/packaged/installed keyboard journeys separately verify controls, panes,
search, dialogs, mixed previews, recoverable Trash and undo.

The existing Mac `macos.json` workflow artifact embeds an independently hashed
`libraryKeyboard` report; Windows adds `validation/parity/library-windows.json`
inside its existing validation artifact. Explicit separate-file Mac reporting is
also supported. The publisher reads both from the same authenticated archives as
the shelf reports and runs the strict Library checker. No broader workflow or
credential permission is required.
Windows publication requires all seven real Library acceptance checks in all
three runtime modes. Native text/IME undo stays owned by its editor; image
Command/Control-Z keeps markup priority. Control+Tab uses Control on both systems
because macOS Command+Tab switches applications. No global OS keyboard preference
is changed. Trash undo is a bounded, in-process journal; persistent Trash remains
restorable after restarting. Windows has one application-owned Store and does not
watch foreign direct JSON edits while running.

The genuine Windows upgrade baseline is 1.7.7/build70: 545777945 bytes, SHA256
`89b9d3d3ddc91d1ddddfb6b07ee73930686d9d2cbbc80a4785746befc9ad9768`,
source `1c93c163e7e45d102d13c1077dd8baa969eab8ba`. Stage
`clipboardline-1.7.8-build78`, then publish `windows-1.7.8-build71` with that
verified counterpart. Latest must contain both signed 1.7.8 feeds and packages.
