# Changelog

Every release of ZDraft, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [0.6.4] — 2026-12-13

Names can now run over several lines, on nodes and on subgraphs, and Mermaid
subgraphs are found and drawn where they belong.

### Fixed

- **Clicking a subgraph whose name has a line break shows its line** ([#12]).
  ZDraft read Mermaid one line at a time, so `subgraph one["first` and
  `second"]` on the next line was not recognised and the click went nowhere.
- **Nodes can have a name on several lines** ([#12]). A label with a line break
  in it was drawn as just the node's id, with a warning about nodes that did not
  render. It now shows every line, for edge labels too, and `\n` inside a label
  is read as a line break the way Mermaid reads it.
- A subgraph with a title but no id, like `subgraph My Title`, is now connected
  to what is inside it. Clicking it finds its line, dragging it moves its nodes
  and its colour is passed on to them. The same goes for `end;` and other lines
  that end in a semicolon.
- Subgraphs with their own `direction` were drawn on top of each other. They now
  sit where Mermaid puts them.
- A flowchart with a `click a "https://…"` link was not drawn at all.
- Labels with an apostrophe, like `a[don't]`, showed the id instead of the text.
- Changing a label or a shape in a Mermaid state, class or ER diagram wrote
  flowchart brackets into the file and broke it. Labels are now written the way
  each of those diagrams expects. Shapes and grouping are offered only in
  flowcharts.
- Renaming a node no longer changes the same word in an edge label or a
  subgraph title.
- A subgraph placed inside another one by its name, which is what `Ctrl+G` on a
  subgraph writes, now moves along with the outer one.
- Windows with a text field, like the one for `Ctrl+G`, put the keyboard on
  their close button. You can type right away now.
- Choosing **trapezoid** drew a parallelogram.
- Editing the label of a D2 block (`|md … |`) broke the block.
- PlantUML names and link labels with `\n` in them, and text between `[` and `]`
  on lines of its own, show as separate lines.

### Added

- **Shift+Enter starts a new line** when you edit a label in the bar at the
  bottom, or name a new group. Enter applies it, Escape cancels.
- **add label** in the same bar, for a node that only has its id so far.
- State diagrams draw the box around a composite state, with transitions that
  end on the box, and show a state's description. Class diagrams know which
  namespace a class is in, and ER diagrams show an entity's alias.
- Mermaid's `@{ shape: …, label: … }` is read for its label and shape.

## [0.6.3] — 2026-12-11

Clicking an edge on the canvas now shows its line in the source, the same way
clicking a node does.

### Fixed

- **Clicking an edge highlights its source line** ([#12]). Clicking a node
  jumped the editor to its line, but clicking an edge, its label or a message
  in a sequence diagram only selected it on the canvas. Now the editor jumps to
  the edge's line and flashes it, in Mermaid, Graphviz, D2 and PlantUML.
- It works the other way too: put the cursor on an edge's line, away from the
  node names, and that edge is selected on the canvas.
- In a Markdown file, clicking a node in a Mermaid block did not find its line
  in the editor. Nodes and edges in diagram blocks inside Markdown now jump to
  the right place.

### Changed

- Edges show a pointer and a soft highlight when the mouse is over them, so
  it's clear they can be clicked.

## [0.6.2] — 2026-12-05

Mermaid edges now draw the way Mermaid reads them, and saving cleans up the
ends of lines.

### Fixed

- **Dotted and thick lines keep their style** ([#10]). A space between the
  arrow and its label, as in `a -.-> |"c"| b`, or no spaces at all, as in
  `a-.->b`, made ZDraft lose track of the edge, so the canvas drew a plain line
  with one arrow. `-->`, `<-->`, `-.->`, `<-.->`, `==>`, `<==>`, `---`, `===`
  and `-.-` now draw the same with or without spaces and with or without a
  `|label|`.
- A label written inside the link, like `a -- yes --> b` or `a -. yes .-> b`,
  now gets its arrowhead, and the dotted one keeps its dots.
- `--x` and `--o` draw a cross and a circle at the end instead of adding nodes
  called `x` and `o`.
- `a --> b & c` connects `a` to both, `a:::hot --> b` no longer reads `hot` as
  a node, and an id with a dash in it, like `my-node-->b`, stays one id.
- Renaming a node also finds it where it sits right against a link, as in
  `a-->b`.
- **Edges to and from a subgraph** ([#9]). In `one --> b`, where `one` is a
  subgraph, the edge was matched to the wrong node and not drawn. It now runs
  from the subgraph's box, keeps its line style, follows the box when you drag
  or resize it, and appears in presentation mode once the subgraph is on
  stage. The subgraph is no longer counted as a declared node that did not
  render.

### Added

- **Trim trailing spaces on save** ([#11]), under Settings → Editor and on by
  default. `Ctrl+S` and **Save as…** remove spaces and tabs from the ends of
  lines, and the cursor stays where it was. Markdown files are left alone,
  because two spaces at the end of a line are a line break there.

## [0.6.1] — 2026-12-01

A small release: exports now start next to the diagram.

### Changed

- **Export opens in the diagram's folder** ([#8]). The file dialog behind
  **Save SVG**, **Save PNG** and **Save PDF** used to open wherever your system
  last left it. It now opens in the folder the diagram is in, with the name
  filled in, so `flow.mmd` suggests `flow.svg` right beside it. A diagram that
  was never saved starts in the folder open in the file list.

## [0.6.0] — 2026-11-26

### Added

- **Save as** ([#7]). `Ctrl+Shift+S`, the command palette, or **Save as…** in a
  file's right-click menu writes the diagram and its layout file under a new
  name, and ZDraft carries on in the copy. The original is left exactly as it
  was last saved.
- From the open file, the copy takes what is on screen, unsaved edits and
  layout changes included. From any other file in the list, it copies both
  files exactly as they are on disk.
- Comments you wrote in the layout file come along with the copy.
- The new name keeps the original's ending, which is how ZDraft knows the
  engine: leave it off and it is added for you; change it and ZDraft says why
  it will not.

## [0.5.0] — 2026-11-18

### Added

- **Resizable subgraphs** ([#6]). Select a subgraph and drag the handle on its
  bottom-right corner to give it the size you want. From then on it keeps that
  size and place: moving a node inside it, or out of it, no longer makes the
  box grow or shrink around it. Dragging the subgraph itself, or nudging it
  with the arrow keys, moves the box along with everything inside.
- The size is a pin like any other, stored in the layout file as
  `[pins.<subgraph>]` with `x`, `y` and a new `size = [w, h]`, never in your
  source. It shows in the Pins list, is undone with `Ctrl+Z`, and is released
  by **Release all pins** like the rest.
- The bottom bar shows a selected subgraph's size and whether it is fixed or
  automatic. The arrow beside it, or a double-click on the corner handle, lets
  the subgraph size itself around its contents again.
- A subgraph around a resized one still grows to hold it, and the fixed size
  appears in every export and in the command-line renderer.

## [0.4.0] — 2026-11-11

### Added

- **Colours for edges** ([#5]). Select an edge and the bar at the bottom shows
  its line colour next to the route; click the swatch to pick one and the arrow
  beside it to go back to the theme's. The colour covers the line and its
  arrowheads, is stored in the layout file under `[styles."from->to"]` with
  `outline`, like a node's, and is undone with `Ctrl+Z`.
- Edge colours appear in every export, in the comparison with the last commit
  and in the command-line renderer, and follow a node through a rename.

### Changed

- A selected or highlighted edge with its own colour keeps that colour and is
  marked by a halo in the accent colour instead of being repainted in it. This
  also applies to edges coloured in the source.

## [0.3.0] — 2026-11-02

### Added

- **Colours for nodes and subgraphs** ([#4]). Select one, or several, and the
  bar at the bottom shows its fill and outline; click a swatch to pick a colour
  and the arrow beside it to go back to the theme's. The colours are stored in
  the layout file under a new `[styles.<id>]` table with `fill` and `outline`,
  never in your source, and are undone with `Ctrl+Z` like any other layout
  change.
- A subgraph's colours carry down to everything inside it, nearest container
  first, and a node's own colour wins over its container's.
- Text on a coloured fill switches to dark or light by itself when the theme's
  text would be hard to read on it. This also helps fills the source sets.
- Colours follow a node through a rename, show in the comparison with the last
  commit, and appear in every export and in the command-line renderer.

### Fixed

- A one-word label in a narrow shape — `Redis` in a cylinder — was split
  across two lines mid-word. It now shrinks to fit first and only breaks a word
  that cannot fit even small.
- A cylinder's label no longer sits on the rim of its top; it is centred in the
  body below it.
- A test that looks for PlantUML in the user's folder set the Linux variable on
  Windows too. It now sets `LOCALAPPDATA` there, where ZDraft actually looks.

### Changed

- The installer workflow no longer builds an AppImage. One built on a hosted
  runner did not start on current desktops; the `.deb` and `.rpm` are built as
  before.
- The README explains what a pin's `auto` and `fingerprint` fields are for.

## [0.2.0] — 2026-10-29

### Fixed

- **Unsaved edits are no longer lost when you switch files** ([#1]). Opening
  another file, creating one (new, template or import) or closing the window
  with unsaved changes now asks **Save**, **Don't save** or **Cancel**. This
  covers the titlebar's close button and the system's own (`Alt+F4`). Clicking
  the file that is already open no longer reloads it from disk over your edits.
- **"Release all pins" no longer wipes the layout file in one click** ([#2]).
  It asks first, says what will be written, and leaves a toast with **Undo**;
  `Ctrl+Z` brings the pins back too.
- **Edge labels show their line breaks** ([#3]). `<br/>` in a Mermaid edge label
  — piped (`-->|a<br/>b|`) or inline (`-- a<br/>b -->`) — now draws one line per
  row, as node labels already did. The same applies to Graphviz `\n`, to
  subgraph titles and to sequence-diagram messages, on the canvas and in SVG,
  PNG, PDF and CLI exports.
- An inline Mermaid edge label containing `<br/>` was read as a run of extra
  nodes, which raised a "declared nodes did not render" warning. It is now read
  as the label it is.
- A subgraph whose title runs over two lines grows to fit the title instead of
  letting it overlap the first node inside.
- Dropping a dragged node no longer moves the selection to whichever node the
  editor's cursor last sat in.
- The file tree's pin badge now appears and disappears as soon as a layout file
  is created or removed, rather than on the next refresh.
- **Back to auto-layout** in the file tree's menu asks before it deletes the
  layout file, and no longer throws away unsaved source edits when used on the
  open file.
- A layout change made in the last moment before switching files or closing is
  written instead of dropped.
- A failed `Ctrl+S` now says so in a toast instead of failing silently.

### Added

- **Save layout as you go**, under Settings → Canvas. On by default, which keeps
  the behaviour you are used to. Turned off, drags and pins wait for `Ctrl+S`
  like the source does, the title bar shows `•` until they are saved, and
  switching files asks first.

### Changed

- Fit-to-view stops at 160 % rather than 260 %, so a three-node diagram no
  longer opens at poster size.
- Dialogs, menus and toasts are a little more opaque, so the canvas behind them
  stays out of the way on Linux, where WebKitGTK does not always blur it.
- The command-line renderer's bundle is rebuilt from the current source.
- The installer workflow builds the Linux packages alongside the Windows
  installer, runs the test suite first, checks the Linux binary
  needs no newer glibc than Ubuntu 22.04's, and runs on its own when a `v*` tag
  is pushed.

## [0.1.0] — 2026-09-08

First public release.

[#1]: https://github.com/TheHolyOneZ/ZDraft/issues/1
[#2]: https://github.com/TheHolyOneZ/ZDraft/issues/2
[#3]: https://github.com/TheHolyOneZ/ZDraft/issues/3
[#4]: https://github.com/TheHolyOneZ/ZDraft/issues/4
[#5]: https://github.com/TheHolyOneZ/ZDraft/issues/5
[#6]: https://github.com/TheHolyOneZ/ZDraft/issues/6
[#7]: https://github.com/TheHolyOneZ/ZDraft/issues/7
[#8]: https://github.com/TheHolyOneZ/ZDraft/issues/8
[#9]: https://github.com/TheHolyOneZ/ZDraft/issues/9
[#10]: https://github.com/TheHolyOneZ/ZDraft/issues/10
[#11]: https://github.com/TheHolyOneZ/ZDraft/issues/11
[#12]: https://github.com/TheHolyOneZ/ZDraft/issues/12
[0.6.4]: https://github.com/TheHolyOneZ/ZDraft/compare/v0.6.3...v0.6.4
[0.6.3]: https://github.com/TheHolyOneZ/ZDraft/compare/v0.6.2...v0.6.3
[0.6.2]: https://github.com/TheHolyOneZ/ZDraft/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/TheHolyOneZ/ZDraft/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/TheHolyOneZ/ZDraft/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/TheHolyOneZ/ZDraft/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/TheHolyOneZ/ZDraft/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/TheHolyOneZ/ZDraft/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/TheHolyOneZ/ZDraft/compare/b514f26...v0.2.0
[0.1.0]: https://github.com/TheHolyOneZ/ZDraft/commit/b514f26
