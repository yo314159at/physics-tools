(function (FBD) {
  'use strict';

  const properties = document.getElementById('fbd-properties');
  const layers = document.getElementById('fbd-layers');
  const popover = document.getElementById('fbd-popover');
  let inputId = 0;
  let openPopoverAnchor = null;
  const closePopover = (restoreFocus) => {
    if (!openPopoverAnchor) return;
    openPopoverAnchor.setAttribute('aria-expanded', 'false');
    const anchor = openPopoverAnchor;
    openPopoverAnchor = null;
    popover.hidden = true;
    popover.replaceChildren();
    if (restoreFocus) anchor.focus();
  };
  const menuHeading = (title) => {
    const heading = document.createElement('h3');
    heading.id = 'fbd-popover-title';
    heading.textContent = title;
    popover.append(heading);
  };
  const menuSection = (title) => {
    const label = document.createElement('div');
    label.className = 'fbd-menu-section';
    label.textContent = title;
    popover.append(label);
  };
  const menuToggle = (labelText, value, onChange) => {
    const row = document.createElement('div'), label = document.createElement('span'), button = document.createElement('button');
    row.className = 'fbd-menu-row'; label.textContent = labelText;
    button.type = 'button'; button.className = 'fbd-toggle'; button.setAttribute('role', 'switch');
    button.setAttribute('aria-label', labelText);
    const update = (active) => {
      button.setAttribute('aria-checked', String(active));
      button.classList.toggle('on', active);
    };
    update(value);
    button.addEventListener('click', () => { onChange(!button.classList.contains('on')); update(!button.classList.contains('on')); });
    row.append(label, button);
    popover.append(row);
  };
  const menuSegments = (labelText, choices, selected, onChange) => {
    const row = document.createElement('div'), label = document.createElement('span'), options = document.createElement('div');
    row.className = 'fbd-menu-segment-row'; label.textContent = labelText;
    options.className = 'fbd-menu-segments'; options.setAttribute('role', 'group'); options.setAttribute('aria-label', labelText);
    choices.forEach(([value, text]) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'btn small';
      button.textContent = text; button.setAttribute('aria-pressed', String(value === selected));
      button.addEventListener('click', () => onChange(value));
      options.append(button);
    });
    row.append(label, options);
    popover.append(row);
  };
  const menuAction = (labelText, icon, action) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'btn small fbd-menu-action';
    if (icon) {
      const glyph = document.createElement('i'); glyph.className = 'ph ' + icon; glyph.setAttribute('aria-hidden', 'true');
      button.append(glyph);
    }
    button.append(document.createTextNode(labelText));
    button.addEventListener('click', () => { closePopover(); action(); });
    popover.append(button);
  };
  const openPopover = (anchor, title, build) => {
    if (openPopoverAnchor === anchor) { closePopover(false); return; }
    closePopover(false);
    openPopoverAnchor = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    popover.replaceChildren();
    popover.setAttribute('aria-labelledby', 'fbd-popover-title');
    menuHeading(title);
    build();
    popover.hidden = false;
    const rect = anchor.getBoundingClientRect(), box = popover.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - box.width - 8));
    const top = rect.bottom + box.height + 8 <= window.innerHeight
      ? rect.bottom + 5
      : Math.max(8, rect.top - box.height - 5);
    popover.style.left = left + 'px';
    popover.style.top = top + 'px';
  };
  const refreshPopover = () => {
    if (!openPopoverAnchor) return;
    const anchor = openPopoverAnchor;
    const menu = anchor.id;
    const title = menu === 'fbd-snap-menu' ? 'Snapping options'
      : menu === 'fbd-view-menu' ? 'View options'
        : menu === 'fbd-file-menu' ? 'Diagram file'
          : menu === 'fbd-export-menu' ? 'Export options' : 'Presets';
    openPopoverAnchor = null;
    openPopover(anchor, title, () => {
      if (menu === 'fbd-snap-menu') buildSnapMenu();
      else if (menu === 'fbd-view-menu') buildViewMenu();
      else if (menu === 'fbd-file-menu') buildFileMenu();
      else if (menu === 'fbd-export-menu') buildExportMenu();
      else buildPresetMenu();
    });
  };
  const setField = (item, key, value, title) => FBD.transact(title || 'Edit ' + key, () => {
    if (value === undefined || value === '' || value === false) delete item[key];
    else item[key] = value;
  });
  const field = (parent, title, type, value, onChange, opts) => {
    const row = document.createElement('div'), label = document.createElement('label'), input = document.createElement('input');
    row.className = 'fbd-property-row'; label.textContent = title;
    input.id = 'fbd-prop-' + (++inputId); label.htmlFor = input.id;
    input.type = type; input.value = value === undefined ? '' : String(value);
    if (opts && opts.min !== undefined) input.min = String(opts.min);
    if (opts && opts.max !== undefined) input.max = String(opts.max);
    if (opts && opts.step !== undefined) input.step = String(opts.step);
    if (type === 'checkbox') input.checked = !!value;
    input.addEventListener('change', () => onChange(type === 'checkbox' ? input.checked : (type === 'number' ? Number(input.value) : input.value)));
    row.append(label, input);
    parent.append(row);
  };
  const selectField = (parent, title, value, choices, onChange) => {
    const row = document.createElement('div'), label = document.createElement('label'), select = document.createElement('select');
    row.className = 'fbd-property-row'; label.textContent = title;
    select.id = 'fbd-prop-' + (++inputId); label.htmlFor = select.id;
    choices.forEach(([key, text]) => {
      const option = document.createElement('option');
      option.value = key; option.textContent = text; option.selected = key === value;
      select.append(option);
    });
    select.addEventListener('change', () => onChange(select.value));
    row.append(label, select); parent.append(row);
  };
  const section = (parent, title) => {
    const heading = document.createElement('h3');
    heading.textContent = title; heading.style.margin = '.45rem 0 .1rem'; heading.style.fontSize = '.74rem'; heading.style.color = 'var(--muted)';
    parent.append(heading);
  };
  const itemName = (item) => item.name || '';
  const singleInspector = (item) => {
    const box = document.createElement('div');
    box.className = 'fbd-property-group';
    field(box, 'Layer name', 'text', itemName(item), (value) => setField(item, 'name', value, 'Rename layer'));
    if (item.t !== 'text') {
      field(box, 'Label · LaTeX', 'text', item.label || '', (value) => setField(item, 'label', value, 'Edit label'));
      const hint = document.createElement('small');
      hint.className = 'fbd-muted';
      hint.textContent = 'Examples: m_1, \\vec{F}_N';
      box.append(hint);
    }
    selectField(box, 'Color', item.c || '--c1', [
      ['--c1', 'Violet'], ['--c2', 'Cyan'], ['--c3', 'Amber'], ['--c4', 'Pink'], ['--c5', 'Green'], ['--sim-ink', 'Ink'], ['--text', 'Text']
    ], (value) => setField(item, 'c', value, 'Change color'));
    if (!['point', 'text', 'fill'].includes(item.t)) {
      field(box, 'Line width', 'number', item.sw || 2.5, (value) => setField(item, 'sw', Math.max(.5, Math.min(16, value)), 'Change line width'), { min: .5, max: 16, step: .5 });
      if (['line', 'arrow', 'spring', 'surface'].includes(item.t)) {
        selectField(box, 'Line style', item.dash || 'solid', [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']], (value) => setField(item, 'dash', value === 'solid' ? undefined : value, 'Change line style'));
      }
    }
    if (item.t === 'rect' || item.t === 'ellipse') {
      section(box, 'Geometry');
      field(box, 'Width', 'number', item.w, (value) => setField(item, 'w', Math.max(4, value), 'Resize object'), { min: 4, max: 1000, step: 1 });
      field(box, 'Height', 'number', item.h, (value) => setField(item, 'h', Math.max(4, value), 'Resize object'), { min: 4, max: 1000, step: 1 });
      field(box, 'Rotation', 'number', item.rot || 0, (value) => setField(item, 'rot', value, 'Rotate object'), { min: -360, max: 360, step: 1 });
      selectField(box, 'Fill', item.f || 'none', [['none', 'None'], ['--c1', 'Violet'], ['--c2', 'Cyan'], ['--c3', 'Amber'], ['--c4', 'Pink'], ['--c5', 'Green'], ['--surface-2', 'Panel']], (value) => setField(item, 'f', value, 'Change fill'));
    }
    if (item.t === 'arrow') {
      section(box, 'Vector');
      selectField(box, 'Arrowhead', item.head || 'filled', [
        ['filled', 'Filled'], ['open', 'Open'], ['none', 'None'], ['both', 'Both ends']
      ], (value) => setField(item, 'head', value === 'filled' ? undefined : value, 'Change arrowhead'));
      const [a, b] = FBD.ends(item), dx = b.x - a.x, dy = b.y - a.y;
      field(box, 'Magnitude', 'number', (Math.hypot(dx, dy) / FBD.state.scale.px).toFixed(1), (value) => {
        const angle = Math.atan2(dy, dx), magnitude = Math.max(0, value) * FBD.state.scale.px;
        FBD.transact('Change vector magnitude', () => { item.b = { x: a.x + Math.cos(angle) * magnitude, y: a.y + Math.sin(angle) * magnitude }; });
      }, { min: 0, max: 10000, step: .1 });
      field(box, 'Direction', 'number', (Math.atan2(-dy, dx) * 180 / Math.PI).toFixed(1), (value) => {
        const length = Math.hypot(dx, dy), angle = -value * Math.PI / 180;
        FBD.transact('Rotate vector', () => { item.b = { x: a.x + Math.cos(angle) * length, y: a.y + Math.sin(angle) * length }; });
      }, { min: -360, max: 360, step: 1 });
      field(box, 'Show magnitude', 'checkbox', item.mag, (value) => setField(item, 'mag', value, 'Toggle magnitude label'));
      field(box, 'Start at centre', 'checkbox', item.ctr, (value) => setField(item, 'ctr', value, 'Change vector origin'));
      field(box, 'Show components', 'checkbox', item.cmp, (value) => setField(item, 'cmp', value ? { ang: item.cmp ? item.cmp.ang : 0 } : undefined, 'Toggle components'));
    }
    if (item.t === 'spring') {
      section(box, 'Spring');
      field(box, 'Coils', 'number', item.nc || 8, (value) => setField(item, 'nc', Math.max(2, Math.min(30, Math.round(value))), 'Change spring coils'), { min: 2, max: 30, step: 1 });
      field(box, 'Coil width', 'number', item.sa || 9, (value) => setField(item, 'sa', Math.max(2, Math.min(40, value)), 'Change coil width'), { min: 2, max: 40, step: 1 });
    }
    if (item.t === 'angle') {
      section(box, 'Angle');
      field(box, 'Arc radius', 'number', item.r || 34, (value) => setField(item, 'r', Math.max(12, Math.min(400, value)), 'Change arc radius'), { min: 12, max: 400, step: 1 });
      field(box, 'Show value', 'checkbox', item.val, (value) => setField(item, 'val', value, 'Toggle angle value'));
      field(box, 'Long angle', 'checkbox', item.rev, (value) => setField(item, 'rev', value, 'Change angle direction'));
      selectField(box, 'Units', item.du || 'rad', [['rad', 'Radians'], ['deg', 'Degrees']], (value) => setField(item, 'du', value === 'rad' ? undefined : value, 'Change angle units'));
    }
    if (item.t === 'surface') field(box, 'Flip hatching', 'checkbox', item.hf, (value) => setField(item, 'hf', value, 'Flip surface hatching'));
    if (item.t === 'fill') field(box, 'Opacity', 'number', item.opacity || .18, (value) => setField(item, 'opacity', Math.max(.05, Math.min(.9, value)), 'Change fill opacity'), { min: .05, max: .9, step: .05 });
    if (item.t === 'text') field(box, 'Text size', 'number', item.ls || 16, (value) => setField(item, 'ls', Math.max(8, Math.min(72, value)), 'Change text size'), { min: 8, max: 72, step: 1 });
    return box;
  };
  const renderInspector = () => {
    properties.replaceChildren();
    const selection = FBD.state.selection;
    if (!selection.length) {
      const empty = document.createElement('p'); empty.className = 'fbd-empty'; empty.textContent = 'Select an object to edit its properties.'; properties.append(empty);
      return;
    }
    if (selection.length === 1) properties.append(singleInspector(selection[0]));
    else {
      const summary = document.createElement('p'); summary.className = 'fbd-muted'; summary.textContent = selection.length + ' objects selected.';
      properties.append(summary);
      const row = document.createElement('div'), button = document.createElement('button');
      button.type = 'button'; button.className = 'btn small'; button.textContent = 'Align centers';
      button.addEventListener('click', () => FBD.runCommand('align-center'));
      row.append(button); properties.append(row);
    }
    const scale = document.createElement('div'); scale.className = 'fbd-property-group';
    section(scale, 'Diagram scale');
    field(scale, 'Pixels per unit', 'number', FBD.state.scale.px, (value) => FBD.transact('Change scale', () => { FBD.state.scale.px = Math.max(1, value); }), { min: 1, max: 1000, step: 1 });
    field(scale, 'Force unit', 'text', FBD.state.scale.unit, (value) => FBD.transact('Change unit', () => { FBD.state.scale.unit = value || 'N'; }));
    properties.append(scale);
  };
  const renderLayers = () => {
    layers.replaceChildren();
    const selection = new Set(FBD.state.selection);
    FBD.state.items.slice().reverse().forEach((item) => {
      const row = document.createElement('li'), name = document.createElement('span'), eye = document.createElement('button'), lock = document.createElement('button');
      row.className = 'fbd-layer'; row.dataset.id = String(item.id);
      row.setAttribute('aria-selected', String(selection.has(item)));
      row.setAttribute('aria-hidden', String(FBD.isHidden(item)));
      name.className = 'fbd-layer-name'; name.textContent = FBD.typeName(item);
      eye.type = lock.type = 'button';
      eye.title = FBD.isHidden(item) ? 'Show layer' : 'Hide layer'; eye.setAttribute('aria-label', eye.title); eye.innerHTML = '<i class="ph ' + (FBD.isHidden(item) ? 'ph-eye-slash' : 'ph-eye') + '"></i>';
      lock.title = item.lock ? 'Unlock layer' : 'Lock layer'; lock.setAttribute('aria-label', lock.title); lock.innerHTML = '<i class="ph ' + (item.lock ? 'ph-lock' : 'ph-lock-open') + '"></i>';
      eye.addEventListener('click', (event) => { event.stopPropagation(); FBD.runCommand('toggle-hidden', item); });
      lock.addEventListener('click', (event) => { event.stopPropagation(); FBD.runCommand('toggle-lock', item); });
      row.addEventListener('click', () => FBD.select([item]));
      row.append(name, eye, lock); layers.append(row);
    });
    if (!FBD.state.items.length) {
      const empty = document.createElement('li'); empty.className = 'fbd-empty'; empty.textContent = 'No layers yet'; layers.append(empty);
    }
  };
  const resizePanels = () => {
    const side = document.querySelector('.fbd-inspector');
    const sideGrip = document.getElementById('fbd-side-resize');
    const layerPanel = document.querySelector('.fbd-layer-panel');
    const layerGrip = document.getElementById('fbd-layer-resize');
    const size = (element, property, axis, min, max, initial) => {
      const read = () => (axis === 'x' ? element.getBoundingClientRect().width : element.getBoundingClientRect().height) || initial;
      const write = (value) => {
        const next = FBD.clamp(value, min, Math.min(max, axis === 'x' ? window.innerWidth * .42 : side.clientHeight * .72));
        element.style.setProperty(property, next + 'px');
        return next;
      };
      return { read, write };
    };
    const sideSize = size(side, '--fbd-panel-size', 'x', 220, 480, 320);
    const layerSize = size(layerPanel, '--fbd-layers-size', 'y', 112, 420, 240);
    const install = (grip, axis, sizes, initial) => {
      let pointer = null;
      const coordinate = (event) => axis === 'x' ? event.clientX : event.clientY;
      grip.addEventListener('pointerdown', (event) => {
        if (window.matchMedia('(max-width: 760px)').matches && axis === 'x') return;
        pointer = { id: event.pointerId, origin: coordinate(event), size: sizes.read() };
        grip.setPointerCapture(event.pointerId);
        grip.classList.add('active');
        grip.setAttribute('aria-valuenow', String(Math.round(pointer.size)));
        event.preventDefault();
      });
      grip.addEventListener('pointermove', (event) => {
        if (!pointer || pointer.id !== event.pointerId) return;
        const delta = coordinate(event) - pointer.origin;
        sizes.write(pointer.size - delta);
        grip.setAttribute('aria-valuenow', String(Math.round(sizes.read())));
        FBD.render();
      });
      const stop = (event) => {
        if (!pointer || pointer.id !== event.pointerId) return;
        pointer = null;
        grip.classList.remove('active');
      };
      grip.addEventListener('pointerup', stop);
      grip.addEventListener('pointercancel', stop);
      grip.addEventListener('dblclick', () => { sizes.write(initial); FBD.render(); });
      grip.addEventListener('keydown', (event) => {
        const decrease = axis === 'x' ? event.key === 'ArrowRight' : event.key === 'ArrowDown';
        const increase = axis === 'x' ? event.key === 'ArrowLeft' : event.key === 'ArrowUp';
        const direction = increase ? 1 : decrease ? -1 : 0;
        if (event.key === 'Home') { sizes.write(initial); FBD.render(); event.preventDefault(); return; }
        if (!direction) return;
        sizes.write(sizes.read() + direction * (event.shiftKey ? 48 : 16));
        FBD.render();
        event.preventDefault();
      });
    };
    install(sideGrip, 'x', sideSize, 320);
    install(layerGrip, 'y', layerSize, 240);
    sideGrip.setAttribute('aria-valuemin', '220'); sideGrip.setAttribute('aria-valuemax', '480');
    sideGrip.setAttribute('aria-valuenow', String(Math.round(sideSize.read())));
    layerGrip.setAttribute('aria-valuemin', '112'); layerGrip.setAttribute('aria-valuemax', '420');
    layerGrip.setAttribute('aria-valuenow', String(Math.round(layerSize.read())));
  };
  FBD.renderPanels = function () {
    renderInspector();
    renderLayers();
    document.getElementById('fbd-undo').disabled = FBD.state.undo.length === 0;
    document.getElementById('fbd-redo').disabled = FBD.state.redo.length === 0;
    document.getElementById('fbd-zoom').textContent = Math.round(FBD.state.view.z * 100) + '%';
    document.querySelectorAll('[data-tool]').forEach((button) => {
      const active = button.dataset.tool === FBD.state.tool;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('primary', active);
    });
    document.getElementById('fbd-snap-menu').setAttribute('aria-pressed', String(FBD.state.snap || FBD.state.attachSnap));
    document.getElementById('fbd-components').disabled = !(FBD.state.selection.length === 1 && FBD.state.selection[0].t === 'arrow');
    document.getElementById('fbd-group').disabled = FBD.state.selection.filter((item) => item.t !== 'comp').length < 2;
    document.getElementById('fbd-ungroup').disabled = !FBD.state.selection.some((item) => item.g);
    document.getElementById('fbd-flip-horizontal').disabled = !FBD.state.selection.length;
    document.getElementById('fbd-flip-vertical').disabled = !FBD.state.selection.length;
    const tool = FBD.tools[FBD.state.tool];
    const hint = document.getElementById('fbd-hint');
    if (tool && hint) hint.textContent = tool.hint;
  };
  const buildSnapMenu = () => {
    menuToggle('Snap to grid', FBD.state.snap, (value) => { FBD.state.snap = value; FBD.render(); });
    menuToggle('Attach to shapes', FBD.state.attachSnap, (value) => { FBD.state.attachSnap = value; FBD.render(); });
    const hint = document.createElement('p');
    hint.className = 'fbd-menu-hint'; hint.textContent = 'Shape attachments keep vector and line endpoints connected while objects move.';
    popover.append(hint);
  };
  const buildViewMenu = () => {
    menuSection('Grid spacing');
    menuSegments('Grid size', [[10, '10'], [20, '20'], [25, '25'], [40, '40']], FBD.state.grid, (value) => {
      FBD.state.grid = value; FBD.render(); refreshPopover();
    });
    menuToggle('Show grid', FBD.state.showGrid, (value) => { FBD.state.showGrid = value; FBD.render(); });
    menuToggle('Show axes', FBD.state.showAxes, (value) => { FBD.state.showAxes = value; FBD.render(); });
    menuSection('View');
    menuAction('Reset view', 'ph-frame-corners', () => { FBD.state.view = { x: 0, y: 0, z: 1 }; FBD.render(); });
    menuAction('Zoom to fit', 'ph-corners-out', FBD.fitView);
  };
  const buildFileMenu = () => {
    menuAction('Open diagram…', 'ph-folder-open', () => document.getElementById('fbd-file').click());
    menuAction('Save diagram as JSON…', 'ph-floppy-disk', FBD.saveFile);
    const hint = document.createElement('p');
    hint.className = 'fbd-menu-hint'; hint.textContent = 'Changes are also saved automatically in this browser.';
    popover.append(hint);
  };
  const buildExportMenu = () => {
    const options = FBD.state.exportOptions;
    menuSection('PNG scale');
    menuSegments('Scale', [[1, '1×'], [2, '2×'], [4, '4×'], [8, '8×']], options.scale, (value) => {
      options.scale = value; refreshPopover();
    });
    menuSection('Background');
    menuSegments('Background', [['white', 'White'], ['site', 'Theme'], ['transparent', 'None']], options.background, (value) => {
      options.background = value; refreshPopover();
    });
    menuToggle('Include grid', options.grid, (value) => { options.grid = value; });
    menuToggle('Include axes', options.axes, (value) => { options.axes = value; });
    const separator = document.createElement('hr');
    separator.className = 'fbd-menu-divider'; popover.append(separator);
    menuAction('Download SVG', 'ph-file-svg', FBD.exportSvgFile);
    menuAction('Download PNG', 'ph-file-png', FBD.exportPngFile);
  };
  const buildPresetMenu = () => {
    menuSection('Examples');
    ['Block on a surface', 'Block on an incline', 'Hanging mass'].forEach((name) => {
      menuAction(name, 'ph-shapes', () => FBD.insertPreset(name));
    });
    const saved = FBD.listPresets();
    if (saved.length) {
      menuSection('Saved presets');
      saved.forEach((name) => menuAction(name, 'ph-bookmark-simple', () => FBD.insertPreset(name)));
    }
    menuSection('Save selection');
    const save = document.createElement('button');
    save.type = 'button'; save.className = 'btn small fbd-menu-action';
    save.textContent = 'Save selection as preset…'; save.disabled = !FBD.state.selection.length;
    save.addEventListener('click', () => {
      const name = window.prompt('Name this preset');
      if (name && name.trim()) FBD.saveSelectionPreset(name.trim());
      closePopover();
    });
    popover.append(save);
  };
  const bindPopover = (id, title, build) => {
    const anchor = document.getElementById(id);
    anchor.addEventListener('click', () => openPopover(anchor, title, build));
  };
  const resetZoom = () => {
    const canvas = document.getElementById('fbd-canvas'), view = FBD.state.view;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const center = { x: (width / 2 - view.x) / view.z, y: (height / 2 - view.y) / view.z };
    FBD.state.view = { x: width / 2 - center.x, y: height / 2 - center.y, z: 1 };
    FBD.render();
  };
  FBD.mountPanels = function () {
    FBD.subscribe(() => FBD.render());
    resizePanels();
    document.querySelectorAll('[data-tool]').forEach((button) => button.addEventListener('click', () => {
      FBD.state.tool = button.dataset.tool; FBD.notify();
    }));
    document.getElementById('fbd-undo').addEventListener('click', FBD.undo);
    document.getElementById('fbd-redo').addEventListener('click', FBD.redo);
    document.getElementById('fbd-fit').addEventListener('click', FBD.fitView);
    document.getElementById('fbd-zoom').addEventListener('click', resetZoom);
    document.getElementById('fbd-new').addEventListener('click', () => {
      if (FBD.state.items.length && !window.confirm('Discard the current diagram? Undo will restore it.')) return;
      FBD.transact('New diagram', () => { FBD.state.items = []; FBD.state.selection = []; });
    });
    document.getElementById('fbd-file').addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0]; event.target.value = '';
      if (file) FBD.loadFile(file);
    });
    bindPopover('fbd-snap-menu', 'Snapping options', buildSnapMenu);
    bindPopover('fbd-view-menu', 'View options', buildViewMenu);
    bindPopover('fbd-file-menu', 'Diagram file', buildFileMenu);
    bindPopover('fbd-export-menu', 'Export options', buildExportMenu);
    document.getElementById('fbd-duplicate').addEventListener('click', () => FBD.runCommand('duplicate'));
    document.getElementById('fbd-delete').addEventListener('click', () => FBD.runCommand('delete'));
    document.getElementById('fbd-raise').addEventListener('click', () => FBD.runCommand('raise'));
    document.getElementById('fbd-lower').addEventListener('click', () => FBD.runCommand('lower'));
    document.getElementById('fbd-group').addEventListener('click', () => FBD.runCommand('group'));
    document.getElementById('fbd-ungroup').addEventListener('click', () => FBD.runCommand('ungroup'));
    document.getElementById('fbd-components').addEventListener('click', () => FBD.runCommand('components'));
    document.getElementById('fbd-flip-horizontal').addEventListener('click', () => FBD.runCommand('flip-horizontal'));
    document.getElementById('fbd-flip-vertical').addEventListener('click', () => FBD.runCommand('flip-vertical'));
    bindPopover('fbd-preset-menu', 'Presets', buildPresetMenu);
    document.addEventListener('pointerdown', (event) => {
      if (!openPopoverAnchor || popover.contains(event.target) || openPopoverAnchor.contains(event.target)) return;
      closePopover(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && openPopoverAnchor) { closePopover(true); event.stopPropagation(); }
    });
    window.addEventListener('resize', () => closePopover(false));
    window.addEventListener('scroll', () => closePopover(false), true);
  };
})(window.FBD = window.FBD || {});
