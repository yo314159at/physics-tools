(function (FBD) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const XHTML = 'http://www.w3.org/1999/xhtml';
  const labelCache = new Map();
  let katexRequested = false;
  const mathSource = (text) => {
    const value = text.trim();
    const delimiters = [['$$', '$$', true], ['\\[', '\\]', true], ['$', '$', false], ['\\(', '\\)', false]];
    for (const [left, right, displayMode] of delimiters) {
      if (value.startsWith(left) && value.endsWith(right) && value.length >= left.length + right.length) {
        return { tex: value.slice(left.length, -right.length), displayMode };
      }
    }
    return { tex: value, displayMode: false };
  };
  const svg = (name, attrs) => {
    const node = document.createElementNS(NS, name);
    Object.entries(attrs || {}).forEach(([key, value]) => node.setAttribute(key, String(value)));
    return node;
  };
  const colorOf = (item) => FBD.cssColor(item.c || '--sim-ink');
  const strokeWidth = (item) => Number(item.sw) || (item.t === 'surface' ? 2 : 2.5);
  const labelPoint = (item) => {
    if (item.t === 'text') return { x: item.x, y: item.y };
    if (item.t === 'angle') {
      const a = FBD.byId(item.ra), b = FBD.byId(item.rb), data = a && b && FBD.angleBetween(a, b, item.rev);
      if (data) {
        const r = Number(item.r) || 34, mid = data.start + (data.end - data.start) / 2;
        return { x: data.at.x + Math.cos(mid) * (r + 15), y: data.at.y + Math.sin(mid) * (r + 15) };
      }
    }
    if (item.t === 'rect' || item.t === 'ellipse' || item.t === 'point') return { x: item.x, y: item.y - 12 };
    if (item.t === 'surface') return { x: (item.x1 + item.x2) / 2, y: (item.y1 + item.y2) / 2 - 12 };
    if (item.a && item.b) {
      const [a, b] = FBD.ends(item), len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { x: (a.x + b.x) / 2 + (b.y - a.y) / len * 14, y: (a.y + b.y) / 2 - (b.x - a.x) / len * 14 };
    }
    return { x: item.x || 0, y: item.y || 0 };
  };
  const mathMarkup = (text) => {
    if (!window.katex) {
      if (!katexRequested && window.Site && (window.Site.loadKatex || window.Site.math)) {
        katexRequested = true;
        const load = window.Site.loadKatex
          ? window.Site.loadKatex()
          : window.Site.math(document.createElement('span'));
        Promise.resolve(load).then(() => {
          if (window.katex) { labelCache.clear(); FBD.render(); }
        }).catch((error) => {
          FBD.setStatus('LaTeX rendering is unavailable: ' + error.message, true);
        });
      }
      return null;
    }
    if (labelCache.has(text)) return labelCache.get(text);
    try {
      const { tex, displayMode } = mathSource(text);
      const markup = window.katex.renderToString(tex, { throwOnError: true, output: 'html', displayMode });
      const measure = document.createElement('span');
      measure.className = 'fbd-label-math';
      measure.style.cssText = 'position:fixed;left:-10000px;top:0;font-size:16px;visibility:hidden';
      measure.innerHTML = markup;
      document.body.append(measure);
      const rect = measure.getBoundingClientRect();
      measure.remove();
      const result = { markup, width: Math.max(12, rect.width), height: Math.max(12, rect.height) };
      labelCache.set(text, result);
      return result;
    } catch (error) {
      const result = { error: true, width: Math.max(20, text.length * 9), height: 22 };
      labelCache.set(text, result);
      return result;
    }
  };
  const labelText = (item) => {
    let value = item.label || '';
    if (item.t === 'angle') {
      const a = FBD.byId(item.ra), b = FBD.byId(item.rb), data = a && b && FBD.angleBetween(a, b, item.rev);
      const measure = item.val && data
        ? (item.du === 'deg' ? data.degrees.toFixed(1) + '^\\circ' : (data.degrees * Math.PI / 180).toFixed(2) + '\\,\\mathrm{rad}')
        : '';
      value = item.label && measure ? item.label + '=' + measure : item.label || measure || '\\theta';
    }
    if (item.t === 'arrow' && item.mag) {
      const [a, b] = FBD.ends(item), magnitude = (Math.hypot(b.x - a.x, b.y - a.y) / FBD.state.scale.px).toFixed(1);
      value += ' = ' + magnitude + '\\,\\mathrm{' + FBD.state.scale.unit + '}';
    }
    return value;
  };
  const labelSize = (item, value) => {
    const markup = value ? mathMarkup(value) : null, size = Number(item.ls) || (item.t === 'text' ? 16 : 14);
    const scale = size / 16;
    return {
      markup,
      width: (markup ? markup.width : Math.max(20, value.length * 9.3)) * scale,
      height: (markup ? markup.height : 24) * scale,
      size
    };
  };
  const renderMathLabel = (group, item, value, point, exportMode) => {
    if (!value) return;
    const metrics = labelSize(item, value), color = item.c || '--sim-ink';
    const node = svg('foreignObject', {
      x: point.x - metrics.width / 2, y: point.y - metrics.height / 2,
      width: metrics.width, height: metrics.height,
      'data-id': item.id, 'data-label-for': item.id, 'pointer-events': 'all', cursor: 'move'
    });
    const content = document.createElementNS(XHTML, 'div');
    content.setAttribute('class', 'fbd-label-math');
    content.setAttribute('xmlns', XHTML);
    content.setAttribute('style', `width:100%;height:100%;font-size:${metrics.size}px;color:${FBD.cssColor(color)};pointer-events:all`);
    content.style.cursor = 'move';
    if (metrics.markup && !metrics.markup.error) content.innerHTML = metrics.markup.markup;
    else {
      const text = document.createElementNS(XHTML, 'span');
      text.className = metrics.markup ? 'fbd-label-error' : '';
      text.textContent = value;
      content.append(text);
    }
    if (exportMode && window.Site && window.Site.config) {
      const css = document.createElementNS(XHTML, 'style');
      css.textContent = `@import url("https://cdn.jsdelivr.net/npm/katex@${window.Site.config.katexVersion}/dist/katex.min.css");`;
      content.prepend(css);
    }
    node.append(content);
    group.append(node);
  };
  FBD.labelPoint = labelPoint;
  FBD.labelBounds = function (item) {
    const value = labelText(item);
    if (!value) return [item.x || 0, item.y || 0, item.x || 0, item.y || 0];
    const metrics = labelSize(item, value), point = labelPoint(item);
    const x = item.lo ? point.x + item.lo.x : point.x, y = item.lo ? point.y + item.lo.y : point.y;
    return [x - metrics.width / 2, y - metrics.height / 2, x + metrics.width / 2, y + metrics.height / 2];
  };
  const textNode = (parent, text, x, y, attrs) => {
    if (!text) return;
    const node = svg('text', Object.assign({ x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: 'var(--sim-ink)', 'font-size': 14, 'paint-order': 'stroke', stroke: 'var(--sim-bg)', 'stroke-width': 4, 'stroke-linejoin': 'round' }, attrs || {}));
    node.textContent = text;
    parent.append(node);
    return node;
  };
  const addArrow = (defs, group, item, a, b, attrs) => {
    const head = item.t === 'arrow' ? item.head || 'filled' : 'none';
    const makeMarker = (style) => {
      const id = 'fbd-arrow-' + item.id + '-' + style;
      const marker = svg('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
      marker.append(style === 'open'
        ? svg('path', { d: 'M 1 1 L 9 5 L 1 9', fill: 'none', stroke: colorOf(item), 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
        : svg('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: colorOf(item) }));
      defs.append(marker);
      return id;
    };
    if (head === 'filled' || head === 'both') makeMarker('filled');
    if (head === 'open') makeMarker('open');
    const lineAttrs = Object.assign({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, fill: 'none', stroke: colorOf(item), 'stroke-width': strokeWidth(item), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, attrs || {});
    if (item.dash === 'dashed') lineAttrs['stroke-dasharray'] = '8 5';
    if (item.dash === 'dotted') { lineAttrs['stroke-dasharray'] = '1 6'; lineAttrs['stroke-linecap'] = 'round'; }
    if (head === 'filled' || head === 'open') lineAttrs['marker-end'] = `url(#fbd-arrow-${item.id}-${head})`;
    if (head === 'both') {
      lineAttrs['marker-start'] = `url(#fbd-arrow-${item.id}-filled)`;
      lineAttrs['marker-end'] = `url(#fbd-arrow-${item.id}-filled)`;
    }
    group.append(svg('line', lineAttrs));
  };
  const drawLabel = (group, item, exportMode) => {
    if (!labelText(item) || item.t === 'text' || item.t === 'angle') return;
    const p = item.lo ? { x: labelPoint(item).x + item.lo.x, y: labelPoint(item).y + item.lo.y } : labelPoint(item);
    renderMathLabel(group, item, labelText(item), p, exportMode);
  };
  const itemRenderers = {
    point(group, item) {
      group.append(svg('circle', { cx: item.x, cy: item.y, r: 5, fill: colorOf(item) }));
    },
    rect(group, item) {
      group.append(svg('rect', { x: item.x - item.w, y: item.y - item.h, width: item.w * 2, height: item.h * 2, rx: 1, fill: item.f && item.f !== 'none' ? FBD.cssColor(item.f) : 'none', 'fill-opacity': item.opacity === undefined ? 1 : item.opacity, stroke: item.sk === 'none' ? 'none' : FBD.cssColor(item.sk || item.c || '--sim-ink'), 'stroke-width': strokeWidth(item), transform: item.rot ? 'rotate(' + item.rot + ' ' + item.x + ' ' + item.y + ')' : '' }));
    },
    ellipse(group, item) {
      group.append(svg('ellipse', { cx: item.x, cy: item.y, rx: item.w, ry: item.h, fill: item.f && item.f !== 'none' ? FBD.cssColor(item.f) : 'none', 'fill-opacity': item.opacity === undefined ? 1 : item.opacity, stroke: item.sk === 'none' ? 'none' : FBD.cssColor(item.sk || item.c || '--sim-ink'), 'stroke-width': strokeWidth(item), transform: item.rot ? 'rotate(' + item.rot + ' ' + item.x + ' ' + item.y + ')' : '' }));
    },
    surface(group, item) {
      const dx = item.x2 - item.x1, dy = item.y2 - item.y1, len = Math.hypot(dx, dy) || 1;
      const side = item.hf ? -1 : 1, nx = dy / len * side, ny = -dx / len * side, path = [];
      for (let d = 0; d <= len; d += 10) {
        const x = item.x1 + dx * d / len, y = item.y1 + dy * d / len;
        path.push('M', x, y, 'l', nx * 8 - dx / len * 5, ny * 8 - dy / len * 5);
      }
      group.append(svg('path', { d: path.join(' '), fill: 'none', stroke: colorOf(item), 'stroke-width': 1.5 }));
      const line = svg('line', { x1: item.x1, y1: item.y1, x2: item.x2, y2: item.y2, stroke: colorOf(item), 'stroke-width': strokeWidth(item) });
      if (item.dash === 'dashed') line.setAttribute('stroke-dasharray', '8 5');
      if (item.dash === 'dotted') { line.setAttribute('stroke-dasharray', '1 6'); line.setAttribute('stroke-linecap', 'round'); }
      group.append(line);
    },
    line(group, item, defs) {
      const [a, b] = FBD.ends(item);
      addArrow(defs, group, item, a, b);
    },
    arrow(group, item, defs) {
      const [a, b] = FBD.ends(item);
      addArrow(defs, group, item, a, b);
      if (item.cmp) {
        const dx = b.x - a.x, dy = b.y - a.y, angle = Number(item.cmp.ang || 0) * Math.PI / 180;
        const u = { x: Math.cos(angle), y: -Math.sin(angle) }, v = { x: Math.sin(angle), y: Math.cos(angle) };
        const along = dx * u.x + dy * u.y;
        const x = a.x + u.x * along, y = a.y + u.y * along;
        group.append(svg('line', { x1: a.x, y1: a.y, x2: x, y2: y, stroke: 'var(--c3)', 'stroke-width': 2, 'stroke-dasharray': '7 4' }));
        group.append(svg('line', { x1: x, y1: y, x2: b.x, y2: b.y, stroke: 'var(--c2)', 'stroke-width': 2, 'stroke-dasharray': '7 4' }));
        group.append(svg('line', { x1: x, y1: y, x2: b.x, y2: b.y, stroke: 'var(--sim-ink)', 'stroke-width': 1, 'stroke-dasharray': '2 4' }));
        textNode(group, 'F∥', (a.x + x) / 2, (a.y + y) / 2 - 10, { fill: 'var(--c3)', 'font-size': 12 });
        textNode(group, 'F⊥', (x + b.x) / 2 + v.x * 10, (y + b.y) / 2 + v.y * 10, { fill: 'var(--c2)', 'font-size': 12 });
      }
    },
    spring(group, item) {
      const [a, b] = FBD.ends(item), dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      if (len < 2) return;
      const ux = dx / len, uy = dy / len, amp = Number(item.sa) || 9, coils = Math.max(2, Math.min(24, Number(item.nc) || 8));
      const p = ['M', a.x, a.y, 'L', a.x + ux * 14, a.y + uy * 14];
      for (let i = 0; i < coils * 2; i++) {
        const d = 14 + (len - 28) * (i + 1) / (coils * 2 + 1), side = i % 2 ? -1 : 1;
        p.push('L', a.x + ux * d - uy * amp * side, a.y + uy * d + ux * amp * side);
      }
      p.push('L', b.x, b.y);
      const path = svg('path', { d: p.join(' '), fill: 'none', stroke: colorOf(item), 'stroke-width': strokeWidth(item), 'stroke-linecap': 'round' });
      if (item.dash === 'dashed') path.setAttribute('stroke-dasharray', '8 5');
      if (item.dash === 'dotted') { path.setAttribute('stroke-dasharray', '1 6'); path.setAttribute('stroke-linecap', 'round'); }
      group.append(path);
    },
    angle(group, item, defs, exportMode) {
      const a = FBD.byId(item.ra), b = FBD.byId(item.rb), data = a && b && FBD.angleBetween(a, b, item.rev);
      if (!data) return;
      const r = Number(item.r) || 34, x1 = data.at.x + Math.cos(data.start) * r, y1 = data.at.y + Math.sin(data.start) * r;
      const x2 = data.at.x + Math.cos(data.end) * r, y2 = data.at.y + Math.sin(data.end) * r;
      const large = Math.abs(data.end - data.start) > Math.PI ? 1 : 0, sweep = data.end >= data.start ? 1 : 0;
      group.append(svg('path', { d: 'M ' + x1 + ' ' + y1 + ' A ' + r + ' ' + r + ' 0 ' + large + ' ' + sweep + ' ' + x2 + ' ' + y2, fill: 'none', stroke: colorOf(item), 'stroke-width': 2 }));
      const point = labelPoint(item);
      if (item.lo) { point.x += item.lo.x; point.y += item.lo.y; }
      renderMathLabel(group, item, labelText(item), point, exportMode);
    },
    text(group, item, defs, exportMode) {
      renderMathLabel(group, item, item.label, { x: item.x, y: item.y }, exportMode);
    },
    fill(group, item) {
      const points = FBD.fillPoints(item);
      if (points.length < 3) return;
      const d = 'M ' + points.map((point) => point.x + ' ' + point.y).join(' L ') + ' Z';
      group.append(svg('path', { d, fill: FBD.cssColor(item.f || '--c1'), 'fill-opacity': Number(item.opacity) || .18, stroke: 'none' }));
    },
    comp(group, item, defs) {
      const [a, b] = FBD.ends(item);
      const parent = FBD.byId(item.par);
      if (!parent || Math.hypot(b.x - a.x, b.y - a.y) < 1) return;
      addArrow(defs, group, Object.assign({}, item, { c: item.c || (item.ax === 'u' ? '--c3' : '--c2'), dash: item.dash || 'dashed', t: 'comp' }), a, b);
    },
    chev(group, item) {
      const host = FBD.byId(item.host);
      if (!host) return;
      const frame = FBD.chevFrame(item);
      if (!frame) return;
      const a = frame.point, angle = Math.atan2(frame.tangent.y, frame.tangent.x) + (item.flip ? Math.PI : 0), size = Number(item.sz) || 12;
      const left = angle + 2.45, right = angle - 2.45;
      group.append(svg('path', { d: 'M ' + (a.x + Math.cos(left) * size) + ' ' + (a.y + Math.sin(left) * size) + ' L ' + a.x + ' ' + a.y + ' L ' + (a.x + Math.cos(right) * size) + ' ' + (a.y + Math.sin(right) * size), fill: 'none', stroke: colorOf(host), 'stroke-width': Number(item.sw) || 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    }
  };

  Object.keys(itemRenderers).forEach((type) => FBD.registerItem(type, { render: itemRenderers[type] }));
  FBD.render = function () {
    const canvas = document.getElementById('fbd-canvas'), world = document.getElementById('fbd-world');
    if (!canvas || !world) return;
    const box = canvas.getBoundingClientRect(), width = Math.max(1, box.width), height = Math.max(1, box.height);
    canvas.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    const view = FBD.state.view, sx = Math.max(.2, Math.min(5, view.z));
    world.replaceChildren();
    const grid = svg('g', { transform: 'translate(' + view.x + ' ' + view.y + ') scale(' + sx + ')' });
    const gridPattern = document.getElementById('fbd-grid');
    const gridPath = gridPattern && gridPattern.querySelector('path');
    if (gridPattern && gridPath) {
      gridPattern.setAttribute('width', FBD.state.grid);
      gridPattern.setAttribute('height', FBD.state.grid);
      gridPath.setAttribute('d', 'M' + FBD.state.grid + ' 0H0V' + FBD.state.grid);
    }
    if (FBD.state.showGrid) {
      grid.append(svg('rect', { x: (-view.x / sx) - 10000, y: (-view.y / sx) - 10000, width: 20000, height: 20000, fill: 'url(#fbd-grid)' }));
    }
    if (FBD.state.showAxes) {
      const left = -view.x / sx, top = -view.y / sx, right = (width - view.x) / sx, bottom = (height - view.y) / sx;
      if (top <= 0 && bottom >= 0) grid.append(svg('line', { x1: left, y1: 0, x2: right, y2: 0, stroke: 'var(--muted)', 'stroke-width': 1 / sx, opacity: .7, 'pointer-events': 'none' }));
      if (left <= 0 && right >= 0) grid.append(svg('line', { x1: 0, y1: top, x2: 0, y2: bottom, stroke: 'var(--muted)', 'stroke-width': 1 / sx, opacity: .7, 'pointer-events': 'none' }));
    }
    const scene = svg('g', { transform: 'translate(' + view.x + ' ' + view.y + ') scale(' + sx + ')' });
    const defs = svg('defs');
    const items = FBD.state.items.filter((item) => !FBD.isHidden(item));
    [...items.filter((item) => item.t === 'fill'), ...items.filter((item) => item.t !== 'fill'), ...(FBD.state.preview ? [FBD.state.preview] : [])].forEach((item) => {
      const draw = FBD.itemTypes[item.t];
      if (!draw || !draw.render) return;
      const group = svg('g', { 'data-id': item.id, opacity: item.lock ? .75 : 1 });
      draw.render(group, item, defs);
      drawLabel(group, item);
      scene.append(group);
    });
    FBD.state.selection.forEach((item) => {
      if (FBD.isHidden(item) || !FBD.state.items.includes(item)) return;
      const b = FBD.bounds(item);
      scene.append(svg('rect', { x: b[0] - 5, y: b[1] - 5, width: Math.max(10, b[2] - b[0] + 10), height: Math.max(10, b[3] - b[1] + 10), fill: 'none', stroke: 'var(--accent)', 'stroke-width': 1.5 / sx, 'stroke-dasharray': 5 / sx + ' ' + 3 / sx, 'pointer-events': 'none' }));
      if ((item.t === 'rect' || item.t === 'ellipse') && !item.lock) {
        const handles = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
        handles.forEach(([hx, hy]) => {
          const point = FBD.rotate({ x: item.x + hx * item.w, y: item.y + hy * item.h }, { x: item.x, y: item.y }, item.rot || 0);
          scene.append(svg('circle', { cx: point.x, cy: point.y, r: 4 / sx, fill: 'var(--surface)', stroke: 'var(--accent)', 'stroke-width': 1.5 / sx, 'data-handle': 'resize', 'data-id': item.id, 'data-hx': hx, 'data-hy': hy, cursor: 'nwse-resize' }));
        });
        const rotateAt = FBD.rotate({ x: item.x, y: item.y - item.h - 28 / sx }, { x: item.x, y: item.y }, item.rot || 0);
        const top = FBD.rotate({ x: item.x, y: item.y - item.h }, { x: item.x, y: item.y }, item.rot || 0);
        scene.append(svg('line', { x1: top.x, y1: top.y, x2: rotateAt.x, y2: rotateAt.y, stroke: 'var(--accent)', 'stroke-width': 1 / sx, 'pointer-events': 'none' }));
        scene.append(svg('circle', { cx: rotateAt.x, cy: rotateAt.y, r: 5 / sx, fill: 'var(--surface)', stroke: 'var(--accent)', 'stroke-width': 1.5 / sx, 'data-handle': 'rotate', 'data-id': item.id, cursor: 'grab' }));
      } else if (['surface', 'line', 'arrow', 'spring'].includes(item.t) && !item.lock) {
        const points = item.t === 'surface' ? [{ x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }] : FBD.ends(item);
        points.forEach((point, index) => scene.append(svg('circle', { cx: point.x, cy: point.y, r: 5 / sx, fill: 'var(--surface)', stroke: 'var(--accent)', 'stroke-width': 1.5 / sx, 'data-handle': 'endpoint', 'data-id': item.id, 'data-end': index ? 'b' : 'a', cursor: 'crosshair' })));
      }
    });
    const marquee = FBD.state.marquee;
    if (marquee) {
      const x = Math.min(marquee.x1, marquee.x2), y = Math.min(marquee.y1, marquee.y2);
      scene.append(svg('rect', {
        x, y, width: Math.abs(marquee.x2 - marquee.x1), height: Math.abs(marquee.y2 - marquee.y1),
        fill: 'var(--accent-soft)', 'fill-opacity': .45, stroke: 'var(--accent)',
        'stroke-width': 1.25 / sx, 'stroke-dasharray': 5 / sx + ' ' + 3 / sx, 'pointer-events': 'none'
      }));
    }
    const preview = FBD.state.chevPreview;
    if (preview && FBD.state.tool === 'chev') {
      const item = { id: 'preview', t: 'chev', host: preview.host.id, u: preview.u, sz: 12, c: '--accent' };
      const previewGroup = svg('g', { opacity: .7, 'pointer-events': 'none' });
      itemRenderers.chev(previewGroup, item);
      scene.append(previewGroup);
    }
    world.append(grid, defs, scene);
    if (FBD.renderPanels) FBD.renderPanels();
  };
  FBD.exportSvg = function (options) {
    const exportOptions = Object.assign({}, FBD.state.exportOptions, options || {});
    const doc = document.createElementNS(NS, 'svg');
    doc.setAttribute('xmlns', NS);
    const content = document.createElementNS(NS, 'g');
    const defs = document.createElementNS(NS, 'defs');
    const visible = FBD.state.items.filter((item) => !FBD.isHidden(item));
    [...visible.filter((item) => item.t === 'fill'), ...visible.filter((item) => item.t !== 'fill')].forEach((item) => {
      const group = document.createElementNS(NS, 'g'), draw = FBD.itemTypes[item.t];
      if (!draw || !draw.render) return;
      draw.render(group, item, defs, true);
      if (item.t !== 'fill') drawLabel(group, item, true);
      content.append(group);
    });
    const bounds = FBD.state.items.filter((item) => !FBD.isHidden(item)).map(FBD.bounds);
    const box = bounds.length ? bounds.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]) : [-100, -100, 100, 100];
    const pad = 32, x = box[0] - pad, y = box[1] - pad, width = Math.max(1, box[2] - box[0] + pad * 2), height = Math.max(1, box[3] - box[1] + pad * 2);
    doc.setAttribute('viewBox', [x, y, width, height].join(' '));
    doc.setAttribute('width', String(Math.ceil(width)));
    doc.setAttribute('height', String(Math.ceil(height)));
    const style = document.createElementNS(NS, 'style');
    const tokens = ['c1', 'c2', 'c3', 'c4', 'c5', 'sim-ink', 'sim-grid', 'sim-bg', 'surface-2', 'muted', 'text', 'accent'];
    const katexVersion = window.Site && window.Site.config && window.Site.config.katexVersion;
    style.textContent = (katexVersion ? `@import url("https://cdn.jsdelivr.net/npm/katex@${katexVersion}/dist/katex.min.css");` : '') +
      ':root{' + tokens.map((token) => '--' + token + ':' + getComputedStyle(document.documentElement).getPropertyValue('--' + token)).join(';') + '}';
    const background = document.createElementNS(NS, 'rect');
    background.setAttribute('x', String(x)); background.setAttribute('y', String(y)); background.setAttribute('width', String(width)); background.setAttribute('height', String(height));
    background.setAttribute('fill', exportOptions.background === 'transparent' ? 'none' : exportOptions.background === 'site' ? 'var(--sim-bg)' : '#fff');
    if (exportOptions.grid) {
      const gridPattern = document.createElementNS(NS, 'pattern');
      gridPattern.setAttribute('id', 'fbd-export-grid');
      gridPattern.setAttribute('width', String(FBD.state.grid)); gridPattern.setAttribute('height', String(FBD.state.grid));
      gridPattern.setAttribute('patternUnits', 'userSpaceOnUse');
      const gridPath = document.createElementNS(NS, 'path');
      gridPath.setAttribute('d', 'M' + FBD.state.grid + ' 0H0V' + FBD.state.grid);
      gridPath.setAttribute('fill', 'none'); gridPath.setAttribute('stroke', 'var(--sim-grid)'); gridPath.setAttribute('stroke-width', '1');
      gridPattern.append(gridPath); defs.append(gridPattern);
    }
    const exportGrid = exportOptions.grid
      ? document.createElementNS(NS, 'rect')
      : null;
    if (exportGrid) {
      exportGrid.setAttribute('x', String(x)); exportGrid.setAttribute('y', String(y));
      exportGrid.setAttribute('width', String(width)); exportGrid.setAttribute('height', String(height));
      exportGrid.setAttribute('fill', 'url(#fbd-export-grid)');
    }
    const axes = document.createElementNS(NS, 'g');
    if (exportOptions.axes) {
      for (const [x1, y1, x2, y2] of [[x, 0, x + width, 0], [0, y, 0, y + height]]) {
        if (x1 === x2 && (x1 < x || x1 > x + width)) continue;
        if (y1 === y2 && (y1 < y || y1 > y + height)) continue;
        const axis = document.createElementNS(NS, 'line');
        axis.setAttribute('x1', String(x1)); axis.setAttribute('y1', String(y1));
        axis.setAttribute('x2', String(x2)); axis.setAttribute('y2', String(y2));
        axis.setAttribute('stroke', 'var(--muted)'); axis.setAttribute('stroke-width', '1'); axis.setAttribute('opacity', '.7');
        axes.append(axis);
      }
    }
    doc.append(style, defs, background);
    if (exportGrid) doc.append(exportGrid);
    doc.append(axes, content);
    return new XMLSerializer().serializeToString(doc);
  };
})(window.FBD = window.FBD || {});
