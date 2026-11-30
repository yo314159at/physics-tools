(function (FBD) {
  'use strict';

  const canvas = document.getElementById('fbd-canvas');
  const textInput = document.getElementById('fbd-text-input');
  const contextMenu = document.getElementById('fbd-context-menu');
  let drag = null, spaceDown = false, clip = null;
  let longPressTimer = 0, longPressStart = null;
  const screenPoint = (event) => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const worldPoint = (event) => {
    const p = screenPoint(event), view = FBD.state.view;
    return { x: (p.x - view.x) / view.z, y: (p.y - view.y) / view.z };
  };
  const snapPoint = (point, force) => {
    if (!FBD.state.snap && !force) return point;
    const step = FBD.state.grid;
    return { x: Math.round(point.x / step) * step, y: Math.round(point.y / step) * step };
  };
  const hit = (point) => {
    for (let i = FBD.state.items.length - 1; i >= 0; i--) {
      const item = FBD.state.items[i];
      if (FBD.hit(item, point, 9 / FBD.state.view.z)) return item;
    }
    return null;
  };
  const selectedGroup = (item) => item.g
    ? FBD.state.items.filter((row) => row.g === item.g && !FBD.isHidden(row))
    : [item];
  const finishTool = () => {
    FBD.state.tool = 'select';
    FBD.state.chevPreview = null;
  };
  const closeContextMenu = () => {
    contextMenu.hidden = true;
    contextMenu.replaceChildren();
  };
  const showContextMenu = (clientX, clientY, point) => {
    closeContextMenu();
    const target = hit(point);
    if (target) {
      if (!FBD.state.selection.includes(target)) FBD.select(selectedGroup(target));
    } else if (FBD.state.selection.length) FBD.select([]);
    const selection = FBD.state.selection;
    const addItem = (label, shortcut, action, disabled) => {
      const button = document.createElement('button');
      button.type = 'button'; button.setAttribute('role', 'menuitem'); button.disabled = !!disabled;
      button.textContent = label;
      if (shortcut) {
        const key = document.createElement('span');
        key.textContent = shortcut;
        button.append(key);
      }
      button.addEventListener('click', () => { closeContextMenu(); action(); });
      contextMenu.append(button);
    };
    const separator = () => contextMenu.append(document.createElement('hr'));
    const paste = () => { if (clip) FBD.pasteItems(clip, point); };
    if (selection.length) {
      addItem('Cut', 'Ctrl+X', () => { clip = FBD.copySelection(); FBD.runCommand('delete'); });
      addItem('Copy', 'Ctrl+C', () => { clip = FBD.copySelection(); });
    }
    addItem('Paste', 'Ctrl+V', paste, !clip);
    if (selection.length) {
      separator();
      addItem('Duplicate', 'Ctrl+D', () => FBD.runCommand('duplicate'));
      addItem('Delete', 'Delete', () => FBD.runCommand('delete'));
      separator();
      addItem('Bring forward', '', () => FBD.runCommand('raise'));
      addItem('Send backward', '', () => FBD.runCommand('lower'));
      addItem('Flip horizontal', 'Shift+H', () => FBD.runCommand('flip-horizontal'));
      addItem('Flip vertical', 'Shift+V', () => FBD.runCommand('flip-vertical'));
      separator();
      addItem('Group', 'Ctrl+G', () => FBD.runCommand('group'), selection.filter((item) => item.t !== 'comp').length < 2);
      addItem('Ungroup', 'Ctrl+Shift+G', () => FBD.runCommand('ungroup'), !selection.some((item) => item.g));
      const unlock = selection.every((item) => item.lock);
      addItem(unlock ? 'Unlock' : 'Lock', '', () => FBD.transact(unlock ? 'Unlock objects' : 'Lock objects', () => {
        selection.forEach((item) => { if (unlock) delete item.lock; else item.lock = true; });
      }));
      addItem('Hide', '', () => {
        FBD.transact('Hide objects', () => selection.forEach((item) => { item.hid = true; }));
        FBD.state.selection = [];
        FBD.render();
      });
    }
    contextMenu.hidden = false;
    const rect = contextMenu.getBoundingClientRect();
    contextMenu.style.left = Math.max(4, Math.min(clientX, window.innerWidth - rect.width - 4)) + 'px';
    contextMenu.style.top = Math.max(4, Math.min(clientY, window.innerHeight - rect.height - 4)) + 'px';
    const first = contextMenu.querySelector('button:not(:disabled)');
    if (first) first.focus();
  };
  const moveItem = (item, original, dx, dy) => {
    if (item.t === 'surface') {
      item.x1 = original.x1 + dx; item.x2 = original.x2 + dx;
      item.y1 = original.y1 + dy; item.y2 = original.y2 + dy;
    } else if (original.a && original.b) {
      item.a = FBD.clone(original.a); item.b = FBD.clone(original.b);
      if (!original.a.s) { item.a.x += dx; item.a.y += dy; }
      if (!original.b.s) { item.b.x += dx; item.b.y += dy; }
    } else if (item.t === 'fill' && original.p) {
      item.p = { x: original.p.x + dx, y: original.p.y + dy };
    } else if (Number.isFinite(original.x)) {
      item.x = original.x + dx; item.y = original.y + dy;
    }
  };
  const addAttachment = (point, target) => {
    const item = FBD.state.attachSnap && FBD.attachmentTarget(point, 14 / FBD.state.view.z, target);
    if (!item) return { x: point.x, y: point.y };
    return { s: item.id, x: point.x, y: point.y };
  };
  const snapDirection = (start, end) => {
    const dx = end.x - start.x, dy = end.y - start.y, length = Math.hypot(dx, dy);
    const step = Math.PI / 12, angle = Math.round(Math.atan2(dy, dx) / step) * step;
    return { x: start.x + Math.cos(angle) * length, y: start.y + Math.sin(angle) * length };
  };
  const finishLabel = (commit) => {
    const item = FBD.state.editingLabel;
    if (!item) return;
    const value = textInput.value.trim();
    textInput.hidden = true;
    FBD.state.editingLabel = null;
    if (!commit) {
      if (!item.label) FBD.state.items = FBD.state.items.filter((row) => row !== item);
      finishTool(); FBD.render(); return;
    }
    if (item.label !== value) {
      if (FBD.state.items.includes(item)) {
        FBD.transact('Edit label', () => { if (value) item.label = value; else delete item.label; });
      } else if (value) {
        FBD.transact('Add label', () => { item.label = value; FBD.state.items.push(item); FBD.state.selection = [item]; });
      }
    } else FBD.render();
    finishTool();
    FBD.render();
  };
  FBD.editLabel = function (item, point) {
    FBD.state.editingLabel = item;
    const screen = { x: point.x * FBD.state.view.z + FBD.state.view.x, y: point.y * FBD.state.view.z + FBD.state.view.y };
    const box = canvas.getBoundingClientRect();
    textInput.style.left = Math.max(box.left, Math.min(box.right - 210, box.left + screen.x)) + 'px';
    textInput.style.top = Math.max(box.top, Math.min(box.bottom - 34, box.top + screen.y)) + 'px';
    textInput.value = item.label || '';
    textInput.hidden = false;
    textInput.focus();
    textInput.select();
  };
  textInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); finishLabel(true); }
    if (event.key === 'Escape') { event.preventDefault(); finishLabel(false); }
    event.stopPropagation();
  });
  textInput.addEventListener('blur', () => finishLabel(true));

  const addAngle = (line) => {
    if (!FBD.state.angleFirst) {
      FBD.state.angleFirst = line;
      FBD.select([line]);
      FBD.setStatus('Now select a second line to measure the angle.');
      return;
    }
    const first = FBD.state.angleFirst;
    FBD.state.angleFirst = null;
    if (first === line) { FBD.setStatus('Choose a different second line.', true); return; }
    if (!FBD.intersection(first, line)) { FBD.setStatus('These lines do not intersect, so their angle cannot be measured.', true); return; }
    FBD.transact('Add angle', () => {
      const item = FBD.createItem('angle', 0, 0, { ra: first.id, rb: line.id, label: 'θ', val: true });
      FBD.state.items.push(item); FBD.state.selection = [item];
    });
    finishTool();
    FBD.render();
  };
  const createDraft = (tool, point) => {
    if (tool === 'surface') return FBD.createItem(tool, point.x, point.y, { x1: point.x, y1: point.y, x2: point.x, y2: point.y });
    if (tool === 'line' || tool === 'arrow' || tool === 'spring') {
      const item = FBD.createItem(tool, point.x, point.y);
      item.a = addAttachment(point, item); item.b = { x: point.x, y: point.y };
      return item;
    }
    if (tool === 'rect' || tool === 'ellipse') {
      const item = FBD.createItem(tool, point.x, point.y);
      item.w = 1; item.h = 1;
      return item;
    }
    return null;
  };
  const addOnClick = (tool, point, target) => {
    if (tool === 'point') {
      FBD.transact('Add point', () => { const item = FBD.createItem('point', point.x, point.y); FBD.state.items.push(item); FBD.state.selection = [item]; });
      finishTool(); FBD.render();
    } else if (tool === 'text') {
      const item = FBD.createItem('text', point.x, point.y, { label: '' });
      FBD.state.selection = [item]; FBD.editLabel(item, point);
    } else if (tool === 'fill') {
      const face = target && ['rect', 'ellipse'].includes(target.t) ? { src: [target.id] } : FBD.findFace(point);
      if (!face) { FBD.setStatus('Click inside a closed shape made from lines or surfaces.', true); return; }
      FBD.transact('Add fill', () => {
        const item = FBD.createItem('fill', point.x, point.y, { src: face.src, p: { x: point.x, y: point.y }, f: '--c1', opacity: .18 });
        const sourceIndices = face.src.map((id) => FBD.state.items.findIndex((row) => row.id === id)).filter((index) => index >= 0);
        const insertAt = sourceIndices.length ? Math.min(...sourceIndices) : FBD.state.items.length;
        FBD.state.items.splice(insertAt, 0, item);
        FBD.state.selection = [item];
      });
      finishTool(); FBD.render();
    } else if (tool === 'chev') {
      const nearest = FBD.chevTarget(point, 14 / FBD.state.view.z);
      if (!nearest) { FBD.setStatus('Click a line, vector, spring, surface or shape outline.', true); return; }
      FBD.transact('Add arrowhead', () => {
        const item = FBD.createItem('chev', 0, 0, { host: nearest.host.id, u: nearest.u, sz: 12 });
        FBD.state.items.push(item); FBD.state.selection = [item];
      });
      finishTool(); FBD.render();
    }
  };
  const itemEnd = (item, point, shift, anchor) => {
    const start = anchor || point;
    const end = shift ? snapDirection(start, point) : point;
    return addAttachment(end, item);
  };
  const completeDraft = (draft, start, end, shift, fromCorner) => {
    if (draft.t === 'rect' || draft.t === 'ellipse') {
      let dx = end.x - start.x, dy = end.y - start.y;
      if (shift) {
        const size = Math.max(Math.abs(dx), Math.abs(dy));
        dx = Math.sign(dx || 1) * size; dy = Math.sign(dy || 1) * size;
      }
      if (fromCorner) {
        draft.x = start.x + dx / 2; draft.y = start.y + dy / 2;
        draft.w = Math.max(4, Math.abs(dx) / 2); draft.h = Math.max(4, Math.abs(dy) / 2);
      } else {
        draft.x = start.x; draft.y = start.y;
        draft.w = Math.max(4, Math.abs(dx)); draft.h = Math.max(4, Math.abs(dy));
      }
    } else if (draft.t === 'surface') {
      const finish = shift ? snapDirection(start, end) : end;
      draft.x2 = finish.x; draft.y2 = finish.y;
    } else {
      draft.b = itemEnd(draft, end, shift, start);
    }
  };
  const pointerDown = (event) => {
    if (event.button !== 0 && event.button !== 1 && !spaceDown) return;
    canvas.setPointerCapture(event.pointerId);
    const screen = screenPoint(event), rawPoint = worldPoint(event), point = snapPoint(rawPoint, event.shiftKey), view = FBD.state.view;
    if (event.button === 1 || spaceDown) {
      drag = { mode: 'pan', screen, view: { ...view } }; event.preventDefault(); return;
    }
    const tool = FBD.state.tool, target = hit(rawPoint);
    if (tool === 'select') {
      const handle = event.target.closest('[data-handle]');
      if (handle) {
        const item = FBD.byId(handle.dataset.id);
        if (item) {
          FBD.select([item]);
          const original = FBD.clone(item);
          drag = {
            mode: handle.dataset.handle, item, original, before: FBD.snapshot(), point,
            end: handle.dataset.end, hx: Number(handle.dataset.hx), hy: Number(handle.dataset.hy),
            startAngle: Math.atan2(point.y - item.y, point.x - item.x)
          };
          event.preventDefault(); return;
        }
      }
      const label = event.target.closest('[data-label-for]');
      if (label) {
        const item = FBD.byId(label.getAttribute('data-label-for'));
        if (item) {
          FBD.select([item]);
          drag = { mode: 'label', item, original: FBD.clone(item), before: FBD.snapshot(), point };
          event.preventDefault(); return;
        }
      }
    }
    if (tool === 'angle') { if (target && ['line', 'arrow', 'surface'].includes(target.t)) addAngle(target); else FBD.setStatus('Select a line or surface.'); return; }
    if (tool === 'fill' || tool === 'chev') { addOnClick(tool, rawPoint, target); return; }
    if (tool === 'point' || tool === 'text') { addOnClick(tool, point, target); return; }
    if (tool === 'select') {
      if (target) {
        let selection = FBD.state.selection;
        if (event.shiftKey) selection = selection.includes(target) ? selection.filter((item) => item !== target) : [...selection, ...selectedGroup(target).filter((item) => !selection.includes(item))];
        else if (!selection.includes(target)) selection = selectedGroup(target);
        FBD.select(selection);
        const moving = FBD.state.selection.filter((item) => !item.lock && !FBD.isHidden(item));
        drag = target.t === 'chev' && !target.lock
          ? { mode: 'chev', item: target, before: FBD.snapshot() }
          : { mode: 'move', point, before: FBD.snapshot(), originals: new Map(moving.map((item) => [item.id, FBD.clone(item)])) };
      } else {
        if (!event.shiftKey) FBD.select([]);
        drag = { mode: 'marquee', point, end: point, base: FBD.state.selection.slice() };
        FBD.state.marquee = { x1: point.x, y1: point.y, x2: point.x, y2: point.y };
      }
      event.preventDefault(); return;
    }
    const draft = createDraft(tool, point);
    if (draft) { drag = { mode: 'draw', tool, point, start: point, draft, shift: event.shiftKey }; FBD.state.preview = draft; FBD.render(); }
  };
  const pointerMove = (event) => {
    const screen = screenPoint(event), rawPoint = worldPoint(event), point = snapPoint(rawPoint, event.shiftKey);
    if (!drag) {
      if (FBD.state.tool === 'chev') {
        const preview = FBD.chevTarget(rawPoint, 14 / FBD.state.view.z);
        const current = FBD.state.chevPreview;
        if ((preview && (!current || preview.host !== current.host || Math.abs(preview.u - current.u) > 1e-4)) || (!preview && current)) {
          FBD.state.chevPreview = preview;
          FBD.render();
        }
      }
      return;
    }
    if (drag.mode === 'pan') {
      FBD.state.view.x = drag.view.x + screen.x - drag.screen.x;
      FBD.state.view.y = drag.view.y + screen.y - drag.screen.y;
    } else if (drag.mode === 'move') {
      const dx = point.x - drag.point.x, dy = point.y - drag.point.y;
      drag.originals.forEach((original, id) => {
        const item = FBD.byId(id);
        if (item) moveItem(item, original, dx, dy);
      });
    } else if (drag.mode === 'chev') {
      const host = FBD.byId(drag.item.host), nearest = host && FBD.chevParameter(host, rawPoint);
      if (nearest) drag.item.u = nearest.u;
    } else if (drag.mode === 'endpoint') {
      if (drag.item.t === 'surface') {
        if (drag.end === 'a') { drag.item.x1 = point.x; drag.item.y1 = point.y; }
        else { drag.item.x2 = point.x; drag.item.y2 = point.y; }
      } else {
        const candidate = FBD.state.attachSnap && FBD.attachmentTarget(point, 14 / FBD.state.view.z, drag.item);
        const endpoint = candidate ? { s: candidate.id, x: point.x, y: point.y } : point;
        drag.item[drag.end] = { ...endpoint };
      }
    } else if (drag.mode === 'resize') {
      const item = drag.item, o = drag.original, rotation = o.rot || 0;
      const local = FBD.rotate(point, { x: o.x, y: o.y }, -rotation);
      let left = -o.w, right = o.w, top = -o.h, bottom = o.h;
      if (drag.hx < 0) left = Math.min(local.x - o.x, right - 8);
      if (drag.hx > 0) right = Math.max(local.x - o.x, left + 8);
      if (drag.hy < 0) top = Math.min(local.y - o.y, bottom - 8);
      if (drag.hy > 0) bottom = Math.max(local.y - o.y, top + 8);
      if (event.shiftKey && drag.hx !== 0 && drag.hy !== 0) {
        const size = Math.max(right - left, bottom - top);
        if (drag.hx < 0) left = right - size; else right = left + size;
        if (drag.hy < 0) top = bottom - size; else bottom = top + size;
      }
      const center = FBD.rotate({ x: o.x + (left + right) / 2, y: o.y + (top + bottom) / 2 }, { x: o.x, y: o.y }, rotation);
      item.x = center.x; item.y = center.y; item.w = (right - left) / 2; item.h = (bottom - top) / 2;
    } else if (drag.mode === 'rotate') {
      const current = Math.atan2(point.y - drag.original.y, point.x - drag.original.x);
      let angle = (drag.original.rot || 0) + (current - drag.startAngle) * 180 / Math.PI;
      if (event.shiftKey) angle = Math.round(angle / 15) * 15;
      drag.item.rot = angle;
    } else if (drag.mode === 'label') {
      const dx = point.x - drag.point.x, dy = point.y - drag.point.y, item = drag.item, original = drag.original;
      if (item.t === 'text') { item.x = original.x + dx; item.y = original.y + dy; }
      else item.lo = { x: (original.lo && original.lo.x || 0) + dx, y: (original.lo && original.lo.y || 0) + dy };
    } else if (drag.mode === 'draw') {
      completeDraft(drag.draft, drag.start, point, event.shiftKey, event.ctrlKey || event.metaKey);
    } else if (drag.mode === 'marquee') {
      drag.end = point;
      FBD.state.marquee = { x1: drag.point.x, y1: drag.point.y, x2: point.x, y2: point.y };
    }
    FBD.render();
  };
  const pointerUp = (event) => {
    if (!drag) return;
    const current = drag; drag = null;
    const point = snapPoint(worldPoint(event), event.shiftKey);
    FBD.state.marquee = null;
    if (['move', 'chev', 'endpoint', 'resize', 'rotate', 'label'].includes(current.mode)) {
      FBD.commitFrom(current.before, current.mode === 'move' ? 'Move objects' : current.mode === 'label' ? 'Move label' : current.mode === 'chev' ? 'Move arrowhead' : 'Edit object');
    }
    else if (current.mode === 'draw') {
      FBD.state.preview = null;
      if (Math.hypot(point.x - current.start.x, point.y - current.start.y) > 4) {
        completeDraft(current.draft, current.start, point, event.shiftKey, event.ctrlKey || event.metaKey);
        FBD.transact('Draw ' + current.tool, () => {
          FBD.addItem(current.draft); FBD.state.selection = [current.draft];
        });
        finishTool();
      } else FBD.render();
      FBD.state.chevPreview = null;
    } else if (current.mode === 'marquee') {
      const x1 = Math.min(current.point.x, current.end.x), x2 = Math.max(current.point.x, current.end.x);
      const y1 = Math.min(current.point.y, current.end.y), y2 = Math.max(current.point.y, current.end.y);
      const chosen = FBD.state.items.filter((item) => !FBD.isHidden(item) && !item.lock && (() => {
        const b = FBD.bounds(item); return b[0] <= x2 && b[2] >= x1 && b[1] <= y2 && b[3] >= y1;
      })());
      FBD.select([...current.base, ...chosen]);
    } else FBD.render();
    FBD.render();
  };

  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const point = worldPoint(event);
    showContextMenu(event.clientX, event.clientY, point);
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    clearTimeout(longPressTimer);
    longPressStart = { x: event.clientX, y: event.clientY, point: worldPoint(event) };
    const start = longPressStart;
    longPressTimer = window.setTimeout(() => {
      longPressTimer = 0;
      drag = null;
      FBD.state.marquee = null;
      FBD.state.preview = null;
      FBD.render();
      showContextMenu(start.x, start.y, start.point);
    }, 550);
  });
  const cancelLongPress = (event) => {
    if (!longPressTimer || !longPressStart) return;
    if (event && Math.hypot(event.clientX - longPressStart.x, event.clientY - longPressStart.y) < 8) return;
    clearTimeout(longPressTimer); longPressTimer = 0; longPressStart = null;
  };
  canvas.addEventListener('pointermove', cancelLongPress);
  canvas.addEventListener('pointerup', () => { clearTimeout(longPressTimer); longPressTimer = 0; longPressStart = null; });
  canvas.addEventListener('pointercancel', () => { clearTimeout(longPressTimer); longPressTimer = 0; longPressStart = null; });
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('#fbd-context-menu')) closeContextMenu();
  });
  window.addEventListener('resize', closeContextMenu);
  canvas.addEventListener('dblclick', (event) => {
    const element = event.target.closest('[data-id]'), item = element && FBD.byId(element.dataset.id);
    if (item) { FBD.select([item]); FBD.editLabel(item, FBD.center(item)); }
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const screen = screenPoint(event), view = FBD.state.view, before = { x: (screen.x - view.x) / view.z, y: (screen.y - view.y) / view.z };
    view.z = Math.max(.2, Math.min(5, view.z * Math.exp(-event.deltaY * .001)));
    view.x = screen.x - before.x * view.z; view.y = screen.y - before.y * view.z;
    FBD.render();
  }, { passive: false });
  FBD.fitView = function () {
    const box = canvas.getBoundingClientRect(), items = FBD.state.items.filter((item) => !FBD.isHidden(item));
    if (!items.length) { FBD.state.view = { x: box.width / 2, y: box.height / 2, z: 1 }; FBD.render(); return; }
    const bounds = items.map(FBD.bounds), all = bounds.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
    const pad = 50, z = Math.max(.2, Math.min(5, Math.min((box.width - pad * 2) / Math.max(1, all[2] - all[0]), (box.height - pad * 2) / Math.max(1, all[3] - all[1]))));
    FBD.state.view = { z, x: box.width / 2 - (all[0] + all[2]) / 2 * z, y: box.height / 2 - (all[1] + all[3]) / 2 * z };
    FBD.render();
  };
  window.addEventListener('keydown', (event) => {
    if (FBD.state.editingLabel) return;
    const target = event.target;
    if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;
    const key = event.key.toLowerCase(), mod = event.ctrlKey || event.metaKey;
    if (event.code === 'Space') { spaceDown = true; canvas.style.cursor = 'grab'; event.preventDefault(); return; }
    if (mod && key === 'z') { event.preventDefault(); event.shiftKey ? FBD.redo() : FBD.undo(); return; }
    if (mod && key === 'y') { event.preventDefault(); FBD.redo(); return; }
    if (mod && key === 'd') { event.preventDefault(); FBD.runCommand('duplicate'); return; }
    if (mod && key === 'g') { event.preventDefault(); FBD.runCommand(event.shiftKey ? 'ungroup' : 'group'); return; }
    if (mod && key === 'c') { clip = FBD.copySelection(); return; }
    if (mod && key === 'x') { clip = FBD.copySelection(); FBD.runCommand('delete'); return; }
    if (mod && key === 'v') {
      if (clip) FBD.pasteItems(clip, { x: (canvas.clientWidth / 2 - FBD.state.view.x) / FBD.state.view.z, y: (canvas.clientHeight / 2 - FBD.state.view.y) / FBD.state.view.z });
      return;
    }
    if (event.shiftKey && key === 'h') { FBD.runCommand('flip-horizontal'); return; }
    if (event.shiftKey && key === 'v') { FBD.runCommand('flip-vertical'); return; }
    if (key === 'delete' || key === 'backspace') { event.preventDefault(); FBD.runCommand('delete'); return; }
    if (key === 'escape') {
      closeContextMenu();
      FBD.state.preview = null; FBD.state.marquee = null; FBD.state.chevPreview = null;
      FBD.state.angleFirst = null; FBD.state.tool = 'select'; FBD.state.selection = []; FBD.render(); return;
    }
    const tool = Object.values(FBD.tools).find((candidate) => candidate.key.toLowerCase() === key);
    if (tool) { FBD.state.tool = tool.id; FBD.render(); }
  });
  window.addEventListener('keyup', (event) => { if (event.code === 'Space') { spaceDown = false; canvas.style.cursor = 'crosshair'; } });
  window.addEventListener('blur', () => { spaceDown = false; });
  window.addEventListener('resize', () => FBD.render());
  FBD.mountInteraction = function () { FBD.render(); };
})(window.FBD = window.FBD || {});
