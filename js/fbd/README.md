# Free-body diagram editor

The editor is plain JavaScript with JSDoc types. Each file is a small classic
script that extends `window.FBD`; `tools/free-body-diagram.html` lists them in
dependency order. The editor is linked from the home page as a tool, separate
from the interactive demo catalog. This keeps the page static, works from
`file://`, and needs no bundler, server, or runtime package. `types.js`
documents the shared v1 document and item fields.

Vector and line endpoints attach to nearby rectangles, ellipses, and points.
Attachments track the target object, so moving or resizing the shape keeps the
endpoint connected; this snapping is independent of the grid-snap toggle.

The page keeps the reference editor's tool rail, action bar, canvas/status strip,
and resizable properties/layers panels, styled with the shared site tokens and
buttons. The tool rail remains visible without scrolling. Snapping, view, file,
and export controls open anchored option popovers. Drag on empty canvas to show
a marquee selection; right-click (or
long-press on touch) for object actions. Inspector controls apply to the
diagram: arrowhead styles, line dashes, and surface hatching direction are all
editable. Labels accept raw TeX or `$…$` / `$$…$$`-delimited math and render
through the site's pinned KaTeX loader; if its CDN is unavailable or the TeX is
invalid, the source text remains visible and editable.

## Modules

1. `types.js` — shared JSDoc data shapes.
2. `model.js` — document state, history, item/command registration helpers.
3. `geometry.js` — attachment, hit testing, bounds, angles and fills.
4. `render.js` — SVG item renderers and SVG export.
5. `commands.js` — registered editing actions.
6. `io.js` — v1 JSON, autosave, presets and PNG/SVG file handling.
7. `panels.js` — toolbar actions, property inspector and layers UI.
8. `tools.js` — tool registry and keyboard hints.
9. `interaction.js` — pointer gestures, snapping, pan/zoom and shortcuts.
10. `main.js` — page startup.

## Extending it

- **Add an item type:** register its renderer with `FBD.registerItem(type, { render })` in `render.js`, then add its geometry and default behavior in `model.js` / `geometry.js`. Preserve existing v1 fields when loading or saving.
- **Add a tool:** register its id, name, shortcut and hint in `tools.js`; add its button in the editor page and pointer behavior in `interaction.js`.
- **Add a command:** register its enabled predicate and transaction in `commands.js`; connect it to a control in `panels.js`.
- **Add an inspector property:** add a typed field in the matching item branch in `panels.js`. Mutations should go through `FBD.transact()` to support undo and autosave.

Run the focused, dependency-free core tests with `node --test tests/fbd-core.test.js`. The browser does not compile or import modules at runtime.
