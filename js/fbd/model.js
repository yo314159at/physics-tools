/* Browser-native editor model. Add feature modules to the shared FBD namespace. */
(function (FBD) {
  'use strict';

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const makeDefault = (type, x, y, id) => {
    const base = { id, t: type, x, y, c: '--c1', label: '' };
    if (type === 'point') return { ...base, c: '--sim-ink' };
    if (type === 'rect') return { ...base, w: 42, h: 28, f: 'none', rot: 0 };
    if (type === 'ellipse') return { ...base, w: 32, h: 32, f: 'none', rot: 0 };
    if (type === 'surface') return { id, t: type, x1: x, y1: y, x2: x + 120, y2: y, c: '--sim-ink' };
    if (type === 'line' || type === 'arrow' || type === 'spring') {
      return { id, t: type, a: { x, y }, b: { x: x + 80, y }, c: type === 'arrow' ? '--c1' : '--sim-ink', label: type === 'arrow' ? 'F' : '', head: type === 'arrow' ? 'filled' : 'none' };
    }
    if (type === 'angle') return { ...base, r: 34, c: '--c3' };
    if (type === 'text') return { ...base, c: '--text', label: 'Label' };
    if (type === 'fill') return { ...base, f: '--c1', opacity: 0.18 };
    return base;
  };

  FBD.state = {
    items: [],
    selection: [],
    tool: 'select',
    marquee: null,
    chevPreview: null,
    preview: null,
    editingLabel: null,
    angleFirst: null,
    view: { x: 0, y: 0, z: 1 },
    grid: 20,
    snap: true,
    attachSnap: true,
    showGrid: true,
    showAxes: false,
    exportOptions: { scale: 2, background: 'white', grid: false, axes: false },
    scale: { px: 10, unit: 'N' },
    nextId: 1,
    undo: [],
    redo: [],
    listeners: [],
    statusTimer: 0
  };
  FBD.clone = clone;
  FBD.cssColor = function (color) {
    if (typeof color === 'string' && /^--[a-z0-9-]+$/.test(color)) return 'var(' + color + ')';
    if (typeof color === 'string' && /^#[\da-f]{6}$/i.test(color)) return color;
    return 'var(--sim-ink)';
  };
  FBD.isHidden = (item) => !!(item.hidden || item.hid);
  FBD.itemDefaults = makeDefault;
  FBD.registerItem = function (type, definition) {
    FBD.itemTypes = FBD.itemTypes || {};
    FBD.itemTypes[type] = definition;
  };
  FBD.subscribe = function (listener) {
    FBD.state.listeners.push(listener);
    return function () {
      FBD.state.listeners = FBD.state.listeners.filter((fn) => fn !== listener);
    };
  };
  FBD.notify = function () {
    FBD.state.listeners.forEach((listener) => listener());
  };
  FBD.snapshot = function () {
    return JSON.stringify({ items: FBD.state.items, scale: FBD.state.scale });
  };
  FBD.transact = function (label, action) {
    const before = FBD.snapshot();
    action();
    return FBD.commitFrom(before, label);
  };
  FBD.commitFrom = function (before, label) {
    const after = FBD.snapshot();
    if (before === after) { FBD.notify(); return false; }
    FBD.state.undo.push({ label, data: before });
    if (FBD.state.undo.length > 100) FBD.state.undo.shift();
    FBD.state.redo = [];
    FBD.state.nextId = Math.max(FBD.state.nextId, ...FBD.state.items.map((item) => item.id + 1), 1);
    FBD.notify();
    if (FBD.saveAutosave) FBD.saveAutosave();
    return true;
  };
  FBD.restoreSnapshot = function (json) {
    const value = JSON.parse(json);
    FBD.state.items = value.items;
    FBD.state.scale = value.scale || { px: 10, unit: 'N' };
    FBD.state.selection = [];
    FBD.state.marquee = null;
    FBD.state.preview = null;
    FBD.state.chevPreview = null;
    FBD.state.nextId = Math.max(1, ...FBD.state.items.map((item) => Number(item.id) + 1));
    FBD.notify();
  };
  FBD.undo = function () {
    const entry = FBD.state.undo.pop();
    if (!entry) return;
    FBD.state.redo.push({ label: entry.label, data: FBD.snapshot() });
    FBD.restoreSnapshot(entry.data);
  };
  FBD.redo = function () {
    const entry = FBD.state.redo.pop();
    if (!entry) return;
    FBD.state.undo.push({ label: entry.label, data: FBD.snapshot() });
    FBD.restoreSnapshot(entry.data);
  };
  FBD.createItem = function (type, x, y, extras) {
    const item = Object.assign(makeDefault(type, x, y, FBD.state.nextId++), extras || {});
    return item;
  };
  FBD.addItem = function (item) {
    if (!item.id) item.id = FBD.state.nextId++;
    FBD.state.items.push(item);
    return item;
  };
  FBD.byId = function (id) {
    return FBD.state.items.find((item) => item.id === Number(id));
  };
  FBD.select = function (items) {
    FBD.state.selection = [...new Set(items)].filter((item) => FBD.state.items.includes(item));
    FBD.notify();
  };
  FBD.setStatus = function (message, error) {
    const node = document.getElementById('fbd-status');
    if (!node) return;
    node.textContent = message;
    node.dataset.error = error ? 'true' : 'false';
    window.clearTimeout(FBD.state.statusTimer);
    if (message) FBD.state.statusTimer = window.setTimeout(() => { node.textContent = ''; }, error ? 7000 : 3500);
  };
  FBD.typeName = function (item) {
    const names = { point: 'Point', rect: 'Rectangle', ellipse: 'Ellipse', surface: 'Surface', line: 'Line', arrow: 'Force vector', spring: 'Spring', angle: 'Angle', text: 'Label', fill: 'Fill', comp: 'Component', chev: 'Arrowhead' };
    return (item.name || names[item.t] || 'Object') + (item.label ? ' · ' + item.label : '');
  };
  FBD.data = function () {
    return { version: 1, items: clone(FBD.state.items), SC: clone(FBD.state.scale) };
  };
  FBD.replaceData = function (data) {
    if (!data || data.version !== 1 || !Array.isArray(data.items)) throw new Error('Unsupported or invalid diagram file. Expected version 1 JSON with an items list.');
    const ids = new Set();
    for (const item of data.items) {
      if (!item || !Number.isInteger(item.id) || !item.t || ids.has(item.id)) throw new Error('The diagram has an invalid or duplicate item id.');
      if (!FBD.itemTypes[item.t]) throw new Error('This diagram uses an unsupported item type: ' + item.t);
      ids.add(item.id);
    }
    FBD.state.items = clone(data.items);
    FBD.state.scale = data.SC && Number.isFinite(data.SC.px) && data.SC.px > 0
      ? { px: data.SC.px, unit: String(data.SC.unit || 'N') }
      : { px: 10, unit: 'N' };
    FBD.state.nextId = Math.max(1, ...FBD.state.items.map((item) => item.id + 1));
    FBD.state.selection = [];
    FBD.state.marquee = null;
    FBD.state.preview = null;
    FBD.state.chevPreview = null;
    FBD.state.undo = [];
    FBD.state.redo = [];
    FBD.notify();
    if (FBD.saveAutosave) FBD.saveAutosave();
  };
})(window.FBD = window.FBD || {});
