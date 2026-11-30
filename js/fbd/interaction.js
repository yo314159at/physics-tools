(function (FBD) {
  'use strict';

  const canvas = document.getElementById('fbd-canvas');
  const textInput = document.getElementById('fbd-text-input');
  let drag = null, spaceDown = false, clip = null;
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
  const hitExcept = (point, excluded) => {
    for (let i = FBD.state.items.length - 1; i >= 0; i--) {
      const item = FBD.state.items[i];
      if (item !== excluded && FBD.hit(item, point, 9 / FBD.state.view.z)) return item;
    }
    return null;
  };
  const selectedGroup = (item) => item.g
    ? FBD.state.items.filter((row) => row.g === item.g && !FBD.isHidden(row))
    : [item];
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
    const item = hit(point);
    if (!item || !['rect', 'ellipse', 'point'].includes(item.t) || item === target) return { x: point.x, y: point.y };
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
    if (!commit) { if (!item.label) FBD.state.items = FBD.state.items.filter((row) => row !== item); FBD.render(); return; }
    if (item.label !== value) {
      if (FBD.state.items.includes(item)) {
        FBD.transact('Edit label', () => { if (value) item.label = value; else delete item.label; });
      } else if (value) {
        FBD.transact('Add label', () => { item.label = value; FBD.state.items.push(item); FBD.state.selection = [item]; });
      }
    } else FBD.render();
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
    } else if (tool === 'chev') {
      if (!target || !['line', 'arrow', 'spring', 'surface', 'rect', 'ellipse'].includes(target.t)) { FBD.setStatus('Select a line, vector, spring, surface or shape outline.', true); return; }
      const b = FBD.bounds(target), u = target.t === 'rect' || target.t === 'ellipse' ? Math.PI * 1.5 : .72;
      FBD.transact('Add arrowhead', () => {
        const item = FBD.createItem('chev', 0, 0, { host: target.id, u, sz: 12 });
        FBD.state.items.push(item); FBD.state.selection = [item];
      });
      void b;
    }
  };
  const itemEnd = (item, point, shift) => {
    const start = item.a && item.a.x !== undefined ? item.a : point;
    const end = shift ? snapDirection(start, point) : point;
    return addAttachment(end, item);
  };
  const completeDraft = (draft, start, end, shift) => {
    if (draft.t === 'rect' || draft.t === 'ellipse') {
      draft.x = (start.x + end.x) / 2; draft.y = (start.y + end.y) / 2;
      draft.w = Math.max(4, Math.abs(end.x - start.x) / 2); draft.h = Math.max(4, Math.abs(end.y - start.y) / 2);
    } else if (draft.t === 'surface') {
      draft.x2 = end.x; draft.y2 = end.y;
    } else {
      draft.b = itemEnd(draft, end, shift);
    }
  };
  const pointerDown = (event) => {
    if (event.button !== 0 && event.button !== 1 && !spaceDown) return;
    canvas.setPointerCapture(event.pointerId);
    const screen = screenPoint(event), point = snapPoint(worldPoint(event), event.shiftKey), view = FBD.state.view;
    if (event.button === 1 || spaceDown) {
      drag = { mode: 'pan', screen, view: { ...view } }; event.preventDefault(); return;
    }
    const tool = FBD.state.tool, target = hit(point);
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
    if (tool === 'fill' || tool === 'chev') { addOnClick(tool, point, target); return; }
    if (tool === 'point' || tool === 'text') { addOnClick(tool, point, target); return; }
    if (tool === 'select') {
      if (target) {
        let selection = FBD.state.selection;
        if (event.shiftKey) selection = selection.includes(target) ? selection.filter((item) => item !== target) : [...selection, ...selectedGroup(target).filter((item) => !selection.includes(item))];
        else if (!selection.includes(target)) selection = selectedGroup(target);
        FBD.select(selection);
        const moving = FBD.state.selection.filter((item) => !item.lock && !FBD.isHidden(item));
        drag = {
          mode: 'move', point, before: FBD.snapshot(), originals: new Map(moving.map((item) => [item.id, FBD.clone(item)]))
        };
      } else {
        if (!event.shiftKey) FBD.select([]);
        drag = { mode: 'marquee', point, end: point, base: FBD.state.selection.slice() };
      }
      event.preventDefault(); return;
    }
    const draft = createDraft(tool, point);
    if (draft) { drag = { mode: 'draw', tool, point, start: point, draft, shift: event.shiftKey }; FBD.state.preview = draft; FBD.render(); }
  };
  const pointerMove = (event) => {
    if (!drag) return;
    const screen = screenPoint(event), point = snapPoint(worldPoint(event), event.shiftKey);
    if (drag.mode === 'pan') {
      FBD.state.view.x = drag.view.x + screen.x - drag.screen.x;
      FBD.state.view.y = drag.view.y + screen.y - drag.screen.y;
    } else if (drag.mode === 'move') {
      const dx = point.x - drag.point.x, dy = point.y - drag.point.y;
      drag.originals.forEach((original, id) => {
        const item = FBD.byId(id);
        if (item) moveItem(item, original, dx, dy);
      });
    } else if (drag.mode === 'endpoint') {
      if (drag.item.t === 'surface') {
        if (drag.end === 'a') { drag.item.x1 = point.x; drag.item.y1 = point.y; }
        else { drag.item.x2 = point.x; drag.item.y2 = point.y; }
      } else {
        const candidate = hitExcept(point, drag.item);
        const endpoint = candidate && ['rect', 'ellipse', 'point'].includes(candidate.t) ? { s: candidate.id, x: point.x, y: point.y } : point;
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
      completeDraft(drag.draft, drag.start, point, drag.shift);
    } else if (drag.mode === 'marquee') {
      drag.end = point;
    }
    FBD.render();
  };
  const pointerUp = (event) => {
    if (!drag) return;
    const current = drag; drag = null;
    const point = snapPoint(worldPoint(event), event.shiftKey);
    if (['move', 'endpoint', 'resize', 'rotate', 'label'].includes(current.mode)) FBD.commitFrom(current.before, current.mode === 'move' ? 'Move objects' : current.mode === 'label' ? 'Move label' : 'Edit object');
    else if (current.mode === 'draw') {
      FBD.state.preview = null;
      if (Math.hypot(point.x - current.start.x, point.y - current.start.y) > 4) {
        completeDraft(current.draft, current.start, point, current.shift || event.shiftKey);
        FBD.transact('Draw ' + current.tool, () => {
          FBD.addItem(current.draft); FBD.state.selection = [current.draft];
        });
      } else FBD.render();
    } else if (current.mode === 'marquee') {
      const x1 = Math.min(current.point.x, current.end.x), x2 = Math.max(current.point.x, current.end.x);
      const y1 = Math.min(current.point.y, current.end.y), y2 = Math.max(current.point.y, current.end.y);
      const chosen = FBD.state.items.filter((item) => !FBD.isHidden(item) && !item.lock && (() => {
        const b = FBD.bounds(item); return b[0] <= x2 && b[2] >= x1 && b[1] <= y2 && b[3] >= y1;
      })());
      FBD.select([...current.base, ...chosen]);
    } else FBD.render();
  };

  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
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
    if (mod && key === 'c') { clip = JSON.stringify(FBD.state.selection); return; }
    if (mod && key === 'v' && clip) {
      const copies = JSON.parse(clip);
      FBD.transact('Paste objects', () => {
        const created = copies.map((item) => Object.assign(FBD.clone(item), { id: FBD.state.nextId++, x: (item.x || 0) + 24, y: (item.y || 0) + 24 }));
        FBD.state.items.push(...created); FBD.state.selection = created;
      }); return;
    }
    if (key === 'delete' || key === 'backspace') { event.preventDefault(); FBD.runCommand('delete'); return; }
    if (key === 'escape') {
      FBD.state.preview = null; FBD.state.angleFirst = null; FBD.state.tool = 'select'; FBD.state.selection = []; FBD.render(); return;
    }
    const tool = Object.values(FBD.tools).find((candidate) => candidate.key.toLowerCase() === key);
    if (tool) { FBD.state.tool = tool.id; FBD.render(); }
  });
  window.addEventListener('keyup', (event) => { if (event.code === 'Space') { spaceDown = false; canvas.style.cursor = 'crosshair'; } });
  window.addEventListener('blur', () => { spaceDown = false; });
  window.addEventListener('resize', () => FBD.render());
  FBD.mountInteraction = function () { FBD.render(); };
})(window.FBD = window.FBD || {});
