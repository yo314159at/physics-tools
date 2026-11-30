# Legacy modular prototype

The active editor is the self-contained reference implementation in
`/free-body-diagram.html`. This directory is retained only for its earlier
modular model, geometry, and command prototype; the page does not load it.
Avoid adding features here unless modularization is requested again.

The prototype has no build step. Its dependency-free model tests remain
available with `node --test tests/fbd-core.test.js`.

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
