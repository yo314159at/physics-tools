(function (FBD) {
  'use strict';

  const AUTO_KEY = 'fbd-auto';
  const PRESET_KEY = 'fbd-presets';
  let saveTimer = 0;
  const storage = {
    get(key) {
      try { return window.localStorage.getItem(key); }
      catch (error) { FBD.setStatus('Browser storage is unavailable: ' + error.message, true); return null; }
    },
    set(key, value) {
      try { window.localStorage.setItem(key, value); return true; }
      catch (error) { FBD.setStatus('Could not save in this browser: ' + error.message, true); return false; }
    }
  };
  FBD.saveAutosave = function () {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => storage.set(AUTO_KEY, JSON.stringify(FBD.data())), 350);
  };
  FBD.restoreAutosave = function () {
    const saved = storage.get(AUTO_KEY);
    if (!saved) return false;
    try {
      const data = JSON.parse(saved);
      if (data.version !== 1 || !Array.isArray(data.items)) return false;
      FBD.replaceData(data);
      return true;
    } catch (error) {
      FBD.setStatus('The saved browser session could not be restored: ' + error.message, true);
      return false;
    }
  };
  const download = (name, blob) => {
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const viewportCenter = () => {
    const box = document.getElementById('fbd-canvas').getBoundingClientRect(), view = FBD.state.view;
    return { x: (box.width / 2 - view.x) / view.z, y: (box.height / 2 - view.y) / view.z };
  };
  FBD.saveFile = async function () {
    const data = JSON.stringify(FBD.data(), null, 2);
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: 'free-body-diagram.json',
          types: [{ description: 'Free-body diagram', accept: { 'application/json': ['.json'] } }]
        });
        const writable = await handle.createWritable();
        await writable.write(data);
        await writable.close();
        FBD.setStatus('Saved ' + handle.name);
      } catch (error) {
        if (error.name === 'AbortError') { FBD.setStatus('Save cancelled'); return; }
        FBD.setStatus('Could not save the diagram: ' + error.message, true);
      }
      return;
    }
    download('free-body-diagram.json', new Blob([data], { type: 'application/json' }));
    FBD.setStatus('Downloaded free-body-diagram.json');
  };
  FBD.loadFile = async function (file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      FBD.replaceData(data);
      FBD.setStatus('Loaded ' + file.name);
    } catch (error) {
      FBD.setStatus(error.message || 'Could not read the selected diagram file.', true);
    }
  };
  FBD.exportSvgFile = function () {
    const source = FBD.exportSvg();
    download('free-body-diagram.svg', new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
    FBD.setStatus('Downloaded free-body-diagram.svg');
  };
  FBD.exportPngFile = function () {
    const source = FBD.exportSvg(), image = new Image();
    image.onerror = () => FBD.setStatus('PNG export failed while rendering the SVG. Try exporting as SVG instead.', true);
    image.onload = () => {
      const box = document.createElement('canvas'), svgNode = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
      const width = Number(svgNode.getAttribute('width')), height = Number(svgNode.getAttribute('height'));
      const scale = Math.max(1, Number(FBD.state.exportOptions.scale) || 2);
      box.width = Math.ceil(width * scale); box.height = Math.ceil(height * scale);
      const context = box.getContext('2d');
      if (!context) { FBD.setStatus('PNG export is unavailable in this browser.', true); return; }
      context.scale(scale, scale); context.drawImage(image, 0, 0, width, height);
      box.toBlob((blob) => {
        if (!blob) { FBD.setStatus('The browser could not create the PNG image.', true); return; }
        download('free-body-diagram.png', blob);
        FBD.setStatus('Downloaded free-body-diagram.png');
      }, 'image/png');
    };
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source);
  };
  FBD.presets = {
    'Block on a surface'() {
      const s = FBD.state, { x: cx, y: cy } = viewportCenter();
      const surface = FBD.createItem('surface', cx - 180, cy + 40);
      surface.x2 = cx + 180; surface.y2 = cy + 40; surface.label = '';
      const block = FBD.createItem('rect', cx, cy + 5, { w: 42, h: 30, f: '--surface-2', label: 'm' });
      const weight = FBD.createItem('arrow', cx, cy + 5, { a: { x: cx, y: cy + 5 }, b: { x: cx, y: cy + 115 }, label: 'mg', c: '--c3' });
      const normal = FBD.createItem('arrow', cx, cy + 5, { a: { x: cx, y: cy + 5 }, b: { x: cx, y: cy - 105 }, label: 'N', c: '--c2' });
      [surface, block, weight, normal].forEach((item) => { item.g = 1; });
      FBD.transact('Insert surface preset', () => { s.items.push(surface, block, weight, normal); s.selection = [block, weight, normal]; });
    },
    'Block on an incline'() {
      const s = FBD.state, { x: cx, y: cy } = viewportCenter();
      const surface = FBD.createItem('surface', cx - 170, cy + 80);
      surface.x2 = cx + 170; surface.y2 = cy - 80;
      const axis = FBD.createItem('line', cx - 180, cy, { a: { x: cx - 180, y: cy }, b: { x: cx + 180, y: cy }, c: '--muted', dash: 'dashed' });
      const block = FBD.createItem('rect', cx, cy - 4, { w: 42, h: 29, f: '--surface-2', rot: -27, label: 'm' });
      const normal = FBD.createItem('arrow', cx, cy - 4, { a: { x: cx, y: cy - 4 }, b: { x: cx + 52, y: cy - 105 }, label: 'N', c: '--c2' });
      const weight = FBD.createItem('arrow', cx, cy - 4, { a: { x: cx, y: cy - 4 }, b: { x: cx, y: cy + 120 }, label: 'mg', c: '--c3' });
      const angle = FBD.createItem('angle', cx, cy, { ra: surface.id, rb: axis.id, label: 'θ', val: true });
      FBD.transact('Insert incline preset', () => { s.items.push(surface, axis, angle, block, normal, weight); s.selection = [block, normal, weight]; });
    },
    'Hanging mass'() {
      const s = FBD.state, { x: cx, y: cy } = viewportCenter(), pivot = FBD.createItem('point', cx, cy - 125);
      const cord = FBD.createItem('line', cx, cy - 125, { a: { x: cx, y: cy - 125 }, b: { x: cx, y: cy - 5 }, label: '' });
      const mass = FBD.createItem('rect', cx, cy + 28, { w: 35, h: 32, f: '--surface-2', label: 'm' });
      const tension = FBD.createItem('arrow', cx, cy + 28, { a: { x: cx, y: cy + 28 }, b: { x: cx, y: cy - 75 }, label: 'T', c: '--c2' });
      const weight = FBD.createItem('arrow', cx, cy + 28, { a: { x: cx, y: cy + 28 }, b: { x: cx, y: cy + 125 }, label: 'mg', c: '--c3' });
      cord.a.s = pivot.id;
      FBD.transact('Insert hanging preset', () => { s.items.push(pivot, cord, mass, tension, weight); s.selection = [mass, tension, weight]; });
    }
  };
  FBD.insertPreset = function (name) {
    const preset = FBD.presets[name];
    if (preset) preset();
    else {
      const list = JSON.parse(storage.get(PRESET_KEY) || '[]');
      const entry = list.find((item) => item.name === name);
      if (!entry) { FBD.setStatus('That saved preset is no longer available.', true); return; }
      try { const data = JSON.parse(entry.data); FBD.transact('Insert saved preset', () => data.forEach((item) => FBD.addItem(Object.assign(item, { id: FBD.state.nextId++ })))); }
      catch (error) { FBD.setStatus('Could not insert preset: ' + error.message, true); }
    }
  };
  FBD.saveSelectionPreset = function (name) {
    const selection = FBD.state.selection;
    if (!selection.length) return;
    const list = JSON.parse(storage.get(PRESET_KEY) || '[]').filter((item) => item.name !== name);
    list.push({ name, data: JSON.stringify(selection) });
    storage.set(PRESET_KEY, JSON.stringify(list));
    FBD.setStatus('Saved preset "' + name + '"');
  };
  FBD.listPresets = function () {
    try { return JSON.parse(storage.get(PRESET_KEY) || '[]').map((item) => item.name); }
    catch (error) { FBD.setStatus('Saved presets could not be read: ' + error.message, true); return []; }
  };
})(window.FBD = window.FBD || {});
