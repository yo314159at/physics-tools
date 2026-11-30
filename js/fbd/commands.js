(function (FBD) {
  'use strict';

  FBD.commands = {};
  FBD.registerCommand = function (id, command) { FBD.commands[id] = command; };
  FBD.runCommand = function (id, ...args) {
    const command = FBD.commands[id];
    if (!command || (command.enabled && !command.enabled())) return false;
    command.run(...args);
    return true;
  };

  const selected = () => FBD.state.selection.filter((item) => FBD.state.items.includes(item));
  const dropItems = (targets) => {
    const removed = new Set(targets);
    let changed = true;
    while (changed) {
      changed = false;
      FBD.state.items.forEach((item) => {
        if ((item.t === 'comp' && removed.has(FBD.byId(item.par))) || (item.t === 'chev' && removed.has(FBD.byId(item.host))) ||
          (item.t === 'fill' && (Array.isArray(item.src) ? item.src : [item.src]).some((id) => removed.has(FBD.byId(id)))) ||
          (item.t === 'angle' && (removed.has(FBD.byId(item.ra)) || removed.has(FBD.byId(item.rb))))) {
          if (!removed.has(item)) { removed.add(item); changed = true; }
        }
      });
    }
    FBD.state.items = FBD.state.items.filter((item) => !removed.has(item));
    FBD.state.selection = [];
  };
  const descendants = (items) => {
    const result = [...items], ids = new Set(result.map((item) => item.id));
    let changed = true;
    while (changed) {
      changed = false;
      FBD.state.items.forEach((item) => {
        if (!ids.has(item.id) && ((item.par && ids.has(item.par)) || (item.host && ids.has(item.host)) || (item.nrm && ids.has(item.nrm)) ||
          (item.sum && item.sum.some((id) => ids.has(id))))) {
          result.push(item); ids.add(item.id); changed = true;
        }
      });
    }
    return result;
  };
  const duplicate = () => {
    const source = descendants(selected());
    if (!source.length) return;
    FBD.transact('Duplicate', () => {
      const map = new Map();
      source.forEach((item) => map.set(item.id, FBD.state.nextId++));
      const clones = source.map((item) => {
        const copy = FBD.clone(item);
        copy.id = map.get(item.id);
        if (copy.g) copy.g = Math.max(0, ...FBD.state.items.map((row) => row.g || 0)) + 1;
        ['par', 'host', 'nrm', 'src', 'ra', 'rb'].forEach((key) => {
          if (typeof copy[key] === 'number' && map.has(copy[key])) copy[key] = map.get(copy[key]);
        });
        if (Array.isArray(copy.src)) copy.src = copy.src.map((id) => map.get(id) || id);
        if (Array.isArray(copy.sum)) copy.sum = copy.sum.map((id) => map.get(id) || id);
        ['a', 'b'].forEach((key) => { if (copy[key] && map.has(copy[key].s)) copy[key].s = map.get(copy[key].s); });
        ['x', 'x1', 'x2'].forEach((key) => { if (Number.isFinite(copy[key])) copy[key] += 24; });
        ['y', 'y1', 'y2'].forEach((key) => { if (Number.isFinite(copy[key])) copy[key] += 24; });
        return copy;
      });
      FBD.state.items.push(...clones);
      FBD.state.selection = clones;
    });
  };

  FBD.registerCommand('delete', { enabled: () => selected().length > 0, run: () => FBD.transact('Delete', () => dropItems(selected())) });
  FBD.registerCommand('duplicate', { enabled: () => selected().length > 0, run: duplicate });
  FBD.registerCommand('group', {
    enabled: () => selected().filter((item) => item.t !== 'comp').length > 1,
    run: () => FBD.transact('Group', () => {
      const id = Math.max(0, ...FBD.state.items.map((item) => item.g || 0)) + 1;
      selected().forEach((item) => { item.g = id; });
    })
  });
  FBD.registerCommand('ungroup', {
    enabled: () => selected().some((item) => item.g),
    run: () => FBD.transact('Ungroup', () => {
      const groups = new Set(selected().map((item) => item.g).filter(Boolean));
      FBD.state.items.forEach((item) => { if (groups.has(item.g)) delete item.g; });
    })
  });
  FBD.registerCommand('components', {
    enabled: () => selected().length === 1 && selected()[0].t === 'arrow',
    run: () => FBD.transact('Toggle components', () => {
      const item = selected()[0];
      if (item.cmp) delete item.cmp;
      else item.cmp = { ang: 0 };
    })
  });
  FBD.registerCommand('raise', {
    enabled: () => selected().length > 0,
    run: () => FBD.transact('Bring forward', () => {
      const set = new Set(selected());
      for (let i = FBD.state.items.length - 2; i >= 0; i--) {
        if (set.has(FBD.state.items[i]) && !set.has(FBD.state.items[i + 1])) [FBD.state.items[i], FBD.state.items[i + 1]] = [FBD.state.items[i + 1], FBD.state.items[i]];
      }
    })
  });
  FBD.registerCommand('lower', {
    enabled: () => selected().length > 0,
    run: () => FBD.transact('Send backward', () => {
      const set = new Set(selected());
      for (let i = 1; i < FBD.state.items.length; i++) {
        if (set.has(FBD.state.items[i]) && !set.has(FBD.state.items[i - 1])) [FBD.state.items[i], FBD.state.items[i - 1]] = [FBD.state.items[i - 1], FBD.state.items[i]];
      }
    })
  });
  FBD.registerCommand('toggle-hidden', {
    run: (item) => FBD.transact('Toggle visibility', () => { FBD.isHidden(item) ? (delete item.hidden, delete item.hid) : item.hid = true; })
  });
  FBD.registerCommand('toggle-lock', {
    run: (item) => FBD.transact('Toggle lock', () => { item.lock ? delete item.lock : item.lock = true; })
  });
  FBD.registerCommand('flip-horizontal', {
    enabled: () => selected().length > 0,
    run: () => FBD.transact('Flip horizontal', () => selected().forEach((item) => {
      const box = FBD.bounds(item), cx = (box[0] + box[2]) / 2;
      if (item.t === 'surface') { [item.x1, item.x2] = [2 * cx - item.x2, 2 * cx - item.x1]; }
      else if (item.a && item.b) [item.a.x, item.b.x] = [2 * cx - item.b.x, 2 * cx - item.a.x];
      else if (Number.isFinite(item.x)) item.x = 2 * cx - item.x;
      if (Number.isFinite(item.rot)) item.rot = -item.rot;
    }))
  });
  FBD.registerCommand('align-center', {
    enabled: () => selected().length > 1,
    run: () => FBD.transact('Align centers', () => {
      const items = selected(), boxes = items.map(FBD.bounds);
      const cx = (Math.min(...boxes.map((b) => b[0])) + Math.max(...boxes.map((b) => b[2]))) / 2;
      const cy = (Math.min(...boxes.map((b) => b[1])) + Math.max(...boxes.map((b) => b[3]))) / 2;
      items.forEach((item, index) => {
        const b = boxes[index], dx = cx - (b[0] + b[2]) / 2, dy = cy - (b[1] + b[3]) / 2;
        if (item.t === 'surface') { item.x1 += dx; item.x2 += dx; item.y1 += dy; item.y2 += dy; }
        else if (item.a && item.b) {
          if (!item.a.s) { item.a.x += dx; item.a.y += dy; }
          if (!item.b.s) { item.b.x += dx; item.b.y += dy; }
        } else { item.x += dx; item.y += dy; }
      });
    })
  });

  FBD.deleteItems = dropItems;
  FBD.duplicateItems = duplicate;
})(window.FBD = window.FBD || {});
