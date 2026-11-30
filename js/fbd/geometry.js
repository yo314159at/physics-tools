(function (FBD) {
  'use strict';

  const hypot = (x, y) => Math.hypot(x, y);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const rotate = (point, center, degrees) => {
    const angle = degrees * Math.PI / 180;
    const x = point.x - center.x, y = point.y - center.y;
    return { x: center.x + x * Math.cos(angle) - y * Math.sin(angle), y: center.y + x * Math.sin(angle) + y * Math.cos(angle) };
  };
  const center = (item) => {
    if (item.t === 'fill') return item.p || { x: item.x, y: item.y };
    if (item.t === 'angle') {
      const a = FBD.byId(item.ra), b = FBD.byId(item.rb);
      return (a && b && FBD.intersection(a, b)) || { x: item.x || 0, y: item.y || 0 };
    }
    if (item.t === 'surface') return { x: (item.x1 + item.x2) / 2, y: (item.y1 + item.y2) / 2 };
    if (item.a && item.b) return FBD.ends(item)[0];
    return { x: item.x || 0, y: item.y || 0 };
  };
  const edgePoint = (shape, target) => {
    const c = center(shape);
    if (!['rect', 'ellipse'].includes(shape.t)) return c;
    const point = rotate(target, c, -(shape.rot || 0));
    const dx = point.x - c.x, dy = point.y - c.y;
    if (Math.abs(dx) + Math.abs(dy) < 1e-8) return c;
    const w = Math.max(shape.w, 1), h = Math.max(shape.h, 1);
    const factor = shape.t === 'rect'
      ? 1 / Math.max(Math.abs(dx) / w, Math.abs(dy) / h)
      : 1 / Math.sqrt((dx / w) ** 2 + (dy / h) ** 2);
    return rotate({ x: c.x + dx * factor, y: c.y + dy * factor }, c, shape.rot || 0);
  };
  FBD.clamp = clamp;
  FBD.rotate = rotate;
  FBD.center = center;
  FBD.ends = function (item) {
    if (item.t === 'comp') {
      const parent = FBD.byId(item.par);
      if (!parent) return [{ x: 0, y: 0 }, { x: 0, y: 0 }];
      const [a, b] = FBD.ends(parent), angle = Number(parent.cmp && parent.cmp.ang || 0) * Math.PI / 180;
      const u = item.ax === 'u' ? { x: Math.cos(angle), y: -Math.sin(angle) } : { x: Math.sin(angle), y: Math.cos(angle) };
      const magnitude = (b.x - a.x) * u.x + (b.y - a.y) * u.y;
      return [a, { x: a.x + u.x * magnitude, y: a.y + u.y * magnitude }];
    }
    if (item.nrm) {
      const source = FBD.byId(item.nrm);
      if (!source) return [{ x: 0, y: 0 }, { x: 0, y: 0 }];
      const [a, b] = FBD.ends(source);
      return [a, { x: a.x - (b.x - a.x), y: a.y - (b.y - a.y) }];
    }
    if (Array.isArray(item.sum)) {
      const vectors = item.sum.map(FBD.byId).filter(Boolean);
      if (!vectors.length) return [{ x: 0, y: 0 }, { x: 0, y: 0 }];
      const [a] = FBD.ends(vectors[0]);
      const vector = vectors.map((part) => {
        const [start, end] = FBD.ends(part);
        return { x: end.x - start.x, y: end.y - start.y };
      }).reduce((sum, part) => ({ x: sum.x + part.x, y: sum.y + part.y }), { x: 0, y: 0 });
      return [a, { x: a.x + vector.x, y: a.y + vector.y }];
    }
    if (!item.a || !item.b) return [{ x: item.x1 || item.x || 0, y: item.y1 || item.y || 0 }, { x: item.x2 || item.x || 0, y: item.y2 || item.y || 0 }];
    const aShape = item.a.s && FBD.byId(item.a.s);
    const bShape = item.b.s && FBD.byId(item.b.s);
    const a = aShape ? center(aShape) : { x: item.a.x, y: item.a.y };
    const b = bShape ? center(bShape) : { x: item.b.x, y: item.b.y };
    return [aShape ? (item.ctr ? a : edgePoint(aShape, b)) : a, bShape ? edgePoint(bShape, a) : b];
  };
  FBD.distanceToSegment = function (p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  };
  FBD.bounds = function (item) {
    if (item.t === 'text' && FBD.labelBounds) return FBD.labelBounds(item);
    if (item.t === 'point') return [item.x - 6, item.y - 6, item.x + 6, item.y + 6];
    if (item.t === 'rect' || item.t === 'ellipse') {
      const c = center(item), angle = (item.rot || 0) * Math.PI / 180;
      const ex = item.t === 'rect' ? Math.abs(item.w * Math.cos(angle)) + Math.abs(item.h * Math.sin(angle)) : Math.hypot(item.w * Math.cos(angle), item.h * Math.sin(angle));
      const ey = item.t === 'rect' ? Math.abs(item.w * Math.sin(angle)) + Math.abs(item.h * Math.cos(angle)) : Math.hypot(item.w * Math.sin(angle), item.h * Math.cos(angle));
      return [c.x - ex, c.y - ey, c.x + ex, c.y + ey];
    }
    if (item.t === 'surface') return [Math.min(item.x1, item.x2), Math.min(item.y1, item.y2), Math.max(item.x1, item.x2), Math.max(item.y1, item.y2)];
    if (item.t === 'angle') { const c = center(item), r = item.r || 34; return [c.x - r, c.y - r, c.x + r, c.y + r]; }
    if (item.t === 'fill') {
      const points = FBD.fillPoints(item);
      if (!points.length) return [item.p ? item.p.x : 0, item.p ? item.p.y : 0, item.p ? item.p.x : 0, item.p ? item.p.y : 0];
      return [Math.min(...points.map((p) => p.x)), Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.x)), Math.max(...points.map((p) => p.y))];
    }
    if (item.t === 'chev') {
      const p = FBD.chevPosition(item);
      return p ? [p.x - 12, p.y - 12, p.x + 12, p.y + 12] : [0, 0, 0, 0];
    }
    if ((item.a && item.b) || item.t === 'comp' || item.nrm || Array.isArray(item.sum)) {
      const [a, b] = FBD.ends(item);
      return [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)];
    }
    return [item.x || 0, item.y || 0, item.x || 0, item.y || 0];
  };
  const shapeBounds = FBD.bounds;
  FBD.bounds = function (item) {
    const bounds = shapeBounds(item);
    if (!FBD.labelBounds || (!item.label && item.t !== 'angle')) return bounds;
    const label = FBD.labelBounds(item);
    return [Math.min(bounds[0], label[0]), Math.min(bounds[1], label[1]), Math.max(bounds[2], label[2]), Math.max(bounds[3], label[3])];
  };
  FBD.hit = function (item, p, tolerance) {
    if (FBD.isHidden(item) || item.lock) return false;
    const tol = tolerance || 8;
    if ((item.label || item.t === 'angle') && FBD.labelBounds) {
      const label = FBD.labelBounds(item);
      if (p.x >= label[0] - tol && p.x <= label[2] + tol && p.y >= label[1] - tol && p.y <= label[3] + tol) return true;
    }
    if (item.t === 'point') return hypot(p.x - item.x, p.y - item.y) <= tol + 3;
    if (item.t === 'fill') return FBD.pointInPolygon(p, FBD.fillPoints(item));
    if (item.t === 'rect' || item.t === 'ellipse') {
      const q = rotate(p, center(item), -(item.rot || 0)), dx = Math.abs(q.x - item.x), dy = Math.abs(q.y - item.y);
      if (item.f && item.f !== 'none') return item.t === 'rect' ? dx <= item.w + tol && dy <= item.h + tol : (dx / (item.w + tol)) ** 2 + (dy / (item.h + tol)) ** 2 <= 1;
      return item.t === 'rect' ? (dx <= item.w + tol && dy <= item.h + tol && (dx >= item.w - tol || dy >= item.h - tol))
        : Math.abs(Math.sqrt((dx / item.w) ** 2 + (dy / item.h) ** 2) - 1) * Math.min(item.w, item.h) <= tol;
    }
    if (item.t === 'surface') return FBD.distanceToSegment(p, { x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }) <= tol;
    if (item.t === 'angle') {
      const a = FBD.byId(item.ra), b = FBD.byId(item.rb);
      if (!a || !b) return false;
      const centerPoint = FBD.intersection(a, b);
      if (!centerPoint) return false;
      return Math.abs(hypot(p.x - centerPoint.x, p.y - centerPoint.y) - (item.r || 34)) <= tol;
    }
    if (item.t === 'chev') {
      const position = FBD.chevPosition(item);
      return !!position && hypot(p.x - position.x, p.y - position.y) <= tol + (Number(item.sz) || 12) / 2;
    }
    if ((item.a && item.b) || item.t === 'comp' || item.nrm || Array.isArray(item.sum)) {
      const [a, b] = FBD.ends(item);
      return FBD.distanceToSegment(p, a, b) <= tol + (item.t === 'spring' ? 3 : 0);
    }
    return p.x >= item.x - 10 && p.x <= item.x + 10 && p.y >= item.y - 10 && p.y <= item.y + 10;
  };
  FBD.attachmentTarget = function (point, tolerance, excluded) {
    let target = null, nearest = Infinity;
    for (let i = FBD.state.items.length - 1; i >= 0; i--) {
      const item = FBD.state.items[i];
      if (item === excluded || FBD.isHidden(item) || !['rect', 'ellipse', 'point'].includes(item.t)) continue;
      let distance;
      if (item.t === 'point') {
        distance = Math.max(0, hypot(point.x - item.x, point.y - item.y) - 6);
      } else {
        const q = rotate(point, center(item), -(item.rot || 0));
        const dx = Math.abs(q.x - item.x), dy = Math.abs(q.y - item.y);
        const w = Math.max(1, item.w), h = Math.max(1, item.h);
        if (item.t === 'rect') {
          distance = hypot(Math.max(0, dx - w), Math.max(0, dy - h));
        } else {
          const radius = Math.sqrt((dx / w) ** 2 + (dy / h) ** 2);
          distance = Math.max(0, radius - 1) * Math.min(w, h);
        }
      }
      if (distance <= tolerance && distance < nearest) {
        nearest = distance;
        target = item;
      }
    }
    return target;
  };
  FBD.intersection = function (first, second) {
    const ends = (item) => item.t === 'surface' ? [{ x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }] : FBD.ends(item);
    const [a, b] = ends(first), [c, d] = ends(second);
    const x1 = b.x - a.x, y1 = b.y - a.y, x2 = d.x - c.x, y2 = d.y - c.y;
    const den = x1 * y2 - y1 * x2;
    if (Math.abs(den) < 1e-7) return null;
    const t = ((c.x - a.x) * y2 - (c.y - a.y) * x2) / den;
    return { x: a.x + t * x1, y: a.y + t * y1 };
  };
  FBD.angleBetween = function (first, second, reverse) {
    const at = FBD.intersection(first, second);
    if (!at) return null;
    const away = (item) => {
      const ends = item.t === 'surface' ? [{ x: item.x1, y: item.y1 }, { x: item.x2, y: item.y2 }] : FBD.ends(item);
      const p = hypot(ends[0].x - at.x, ends[0].y - at.y) > hypot(ends[1].x - at.x, ends[1].y - at.y) ? ends[0] : ends[1];
      return Math.atan2(p.y - at.y, p.x - at.x);
    };
    const start = away(first), target = away(second);
    let delta = Math.atan2(Math.sin(target - start), Math.cos(target - start));
    if (reverse) delta = delta >= 0 ? delta - Math.PI * 2 : delta + Math.PI * 2;
    return { at, start, end: start + delta, degrees: Math.abs(delta) * 180 / Math.PI };
  };
  FBD.chevParameter = function (host, point) {
    if (!host || !['line', 'arrow', 'spring', 'surface', 'rect', 'ellipse'].includes(host.t)) return null;
    if (host.t === 'rect' || host.t === 'ellipse') {
      const local = FBD.rotate(point, center(host), -(host.rot || 0)), dx = local.x - host.x, dy = local.y - host.y;
      let x, y;
      if (host.t === 'rect') {
        const w = Math.max(1, host.w), h = Math.max(1, host.h);
        const candidates = [
          { x: clamp(dx, -w, w), y: -h },
          { x: w, y: clamp(dy, -h, h) },
          { x: clamp(dx, -w, w), y: h },
          { x: -w, y: clamp(dy, -h, h) }
        ];
        const nearest = candidates.reduce((best, candidate) =>
          hypot(dx - candidate.x, dy - candidate.y) < hypot(dx - best.x, dy - best.y) ? candidate : best);
        x = nearest.x; y = nearest.y;
      } else {
        const w = Math.max(1, host.w), h = Math.max(1, host.h);
        let angle = Math.atan2(dy, dx);
        if (hypot(dx, dy) > 1e-8) {
          let best = Infinity;
          for (let i = 0; i < 128; i++) {
            const candidate = -Math.PI + i * Math.PI / 64;
            const distance = (w * Math.cos(candidate) - dx) ** 2 + (h * Math.sin(candidate) - dy) ** 2;
            if (distance < best) { best = distance; angle = candidate; }
          }
          let left = angle - Math.PI / 64, right = angle + Math.PI / 64;
          for (let i = 0; i < 24; i++) {
            const a = left + (right - left) / 3, b = right - (right - left) / 3;
            const da = (w * Math.cos(a) - dx) ** 2 + (h * Math.sin(a) - dy) ** 2;
            const db = (w * Math.cos(b) - dx) ** 2 + (h * Math.sin(b) - dy) ** 2;
            if (da < db) right = b; else left = a;
          }
          angle = (left + right) / 2;
        }
        x = w * Math.cos(angle); y = h * Math.sin(angle);
      }
      const localPoint = { x: host.x + x, y: host.y + y };
      const position = FBD.rotate(localPoint, center(host), host.rot || 0);
      const u = host.t === 'ellipse'
        ? Math.atan2(y / Math.max(1, host.h), x / Math.max(1, host.w))
        : Math.atan2(y, x);
      const angle = host.t === 'ellipse' ? u :
        Math.abs(x / Math.max(1, host.w)) >= Math.abs(y / Math.max(1, host.h))
          ? (x >= 0 ? Math.PI / 2 : -Math.PI / 2) + (host.rot || 0) * Math.PI / 180
          : (y >= 0 ? Math.PI : 0) + (host.rot || 0) * Math.PI / 180;
      const localTangent = host.t === 'ellipse'
        ? { x: -host.w * Math.sin(u), y: host.h * Math.cos(u) }
        : { x: Math.cos(angle), y: Math.sin(angle) };
      const tangent = FBD.rotate(localTangent, { x: 0, y: 0 }, host.rot || 0);
      return { u, point: position, tangent, distance: hypot(point.x - position.x, point.y - position.y) };
    }
    const [a, b] = host.t === 'surface' ? [{ x: host.x1, y: host.y1 }, { x: host.x2, y: host.y2 }] : FBD.ends(host);
    const dx = b.x - a.x, dy = b.y - a.y, u = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const position = { x: a.x + dx * u, y: a.y + dy * u };
    return { u, point: position, tangent: { x: dx, y: dy }, distance: hypot(point.x - position.x, point.y - position.y) };
  };
  FBD.chevTarget = function (point, tolerance) {
    let best = null;
    FBD.state.items.forEach((host, index) => {
      if (FBD.isHidden(host) || host.lock) return;
      const result = FBD.chevParameter(host, point);
      if (result && result.distance <= tolerance && (!best || result.distance < best.distance || (result.distance === best.distance && index > best.index))) {
        best = Object.assign({ host, index }, result);
      }
    });
    return best;
  };
  FBD.chevFrame = function (item) {
    const host = FBD.byId(item.host);
    if (!host) return null;
    if (host.t === 'rect' || host.t === 'ellipse') {
      const angle = Number(item.u) || 0, dx = Math.cos(angle), dy = Math.sin(angle);
      let local;
      if (host.t === 'ellipse') local = { x: host.x + host.w * dx, y: host.y + host.h * dy };
      else {
        const scale = 1 / Math.max(Math.abs(dx) / Math.max(1, host.w), Math.abs(dy) / Math.max(1, host.h));
        local = { x: host.x + dx * scale, y: host.y + dy * scale };
      }
      const tangentAngle = host.t === 'ellipse' ? null :
        Math.abs(dx / Math.max(1, host.w)) >= Math.abs(dy / Math.max(1, host.h))
          ? (dx >= 0 ? Math.PI / 2 : -Math.PI / 2)
          : (dy >= 0 ? Math.PI : 0);
      const localTangent = host.t === 'ellipse'
        ? { x: -host.w * Math.sin(angle), y: host.h * Math.cos(angle) }
        : { x: Math.cos(tangentAngle), y: Math.sin(tangentAngle) };
      return {
        point: FBD.rotate(local, center(host), host.rot || 0),
        tangent: FBD.rotate(localTangent, { x: 0, y: 0 }, host.rot || 0)
      };
    }
    const [a, b] = host.t === 'surface' ? [{ x: host.x1, y: host.y1 }, { x: host.x2, y: host.y2 }] : FBD.ends(host);
    const u = Number(item.u) || 0.5;
    return {
      point: { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u },
      tangent: { x: b.x - a.x, y: b.y - a.y }
    };
  };
  FBD.chevPosition = function (item) {
    const frame = FBD.chevFrame(item);
    return frame && frame.point;
  };
  FBD.pointInPolygon = function (point, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i], b = polygon[j];
      if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  };
  FBD.fillPoints = function (item) {
    const sources = (Array.isArray(item.src) ? item.src : [item.src]).map(FBD.byId).filter(Boolean);
    if (sources.length === 1 && ['rect', 'ellipse'].includes(sources[0].t)) {
      const shape = sources[0], points = [];
      if (shape.t === 'rect') {
        [[-shape.w, -shape.h], [shape.w, -shape.h], [shape.w, shape.h], [-shape.w, shape.h]].forEach(([x, y]) => points.push(rotate({ x: shape.x + x, y: shape.y + y }, center(shape), shape.rot || 0)));
      } else {
        for (let i = 0; i < 40; i++) {
          const angle = i * Math.PI / 20;
          points.push(rotate({ x: shape.x + shape.w * Math.cos(angle), y: shape.y + shape.h * Math.sin(angle) }, center(shape), shape.rot || 0));
        }
      }
      return points;
    }
    if (item.p) {
      const sourceIds = new Set(sources.map((source) => source.id)), face = FBD.findFace(item.p);
      if (face && face.src.every((id) => sourceIds.has(id))) return face.polygon;
    }
    const segments = sources.filter((source) => ['line', 'surface', 'arrow'].includes(source.t)).map((source) => source.t === 'surface'
      ? [{ x: source.x1, y: source.y1 }, { x: source.x2, y: source.y2 }]
      : FBD.ends(source));
    if (!segments.length) return [];
    const first = segments.shift(), path = [first[0], first[1]];
    while (segments.length) {
      const tail = path[path.length - 1], index = segments.findIndex((pair) => hypot(pair[0].x - tail.x, pair[0].y - tail.y) < 8 || hypot(pair[1].x - tail.x, pair[1].y - tail.y) < 8);
      if (index < 0) return [];
      const pair = segments.splice(index, 1)[0], next = hypot(pair[0].x - tail.x, pair[0].y - tail.y) < hypot(pair[1].x - tail.x, pair[1].y - tail.y) ? pair[1] : pair[0];
      path.push(next);
    }
    if (hypot(path[0].x - path[path.length - 1].x, path[0].y - path[path.length - 1].y) >= 8) return [];
    return path.slice(0, -1);
  };
  FBD.findFace = function (point) {
    const source = FBD.state.items.filter((item) => !FBD.isHidden(item) && (item.t === 'line' || item.t === 'surface'));
    if (source.length < 3) return null;
    const segments = source.map((item) => item.t === 'surface'
      ? { item, a: { x: item.x1, y: item.y1 }, b: { x: item.x2, y: item.y2 } }
      : { item, a: FBD.ends(item)[0], b: FBD.ends(item)[1] });
    const cuts = segments.map(() => [{ t: 0 }, { t: 1 }]);
    for (let i = 0; i < segments.length; i++) {
      for (let j = i + 1; j < segments.length; j++) {
        const a = segments[i], b = segments[j], dx = a.b.x - a.a.x, dy = a.b.y - a.a.y, ex = b.b.x - b.a.x, ey = b.b.y - b.a.y;
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-8) continue;
        const t = ((b.a.x - a.a.x) * ey - (b.a.y - a.a.y) * ex) / den;
        const u = ((b.a.x - a.a.x) * dy - (b.a.y - a.a.y) * dx) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const p = { x: a.a.x + t * dx, y: a.a.y + t * dy };
        cuts[i].push({ t, p }); cuts[j].push({ t: u, p });
      }
    }
    const nodes = [], edges = new Map(), adjacent = [];
    const nodeId = (p) => {
      let found = nodes.findIndex((q) => hypot(q.x - p.x, q.y - p.y) < 3);
      if (found < 0) { nodes.push({ x: p.x, y: p.y }); found = nodes.length - 1; }
      return found;
    };
    segments.forEach((segment, i) => {
      const points = cuts[i].sort((a, b) => a.t - b.t).map((cut) => cut.p || { x: segment.a.x + (segment.b.x - segment.a.x) * cut.t, y: segment.a.y + (segment.b.y - segment.a.y) * cut.t });
      for (let k = 0; k < points.length - 1; k++) {
        const a = nodeId(points[k]), b = nodeId(points[k + 1]);
        if (a === b) continue;
        const key = Math.min(a, b) + ':' + Math.max(a, b);
        const edge = edges.get(key) || { a, b, ids: new Set() };
        edge.ids.add(segment.item.id); edges.set(key, edge);
      }
    });
    edges.forEach((edge) => {
      (adjacent[edge.a] ||= []).push(edge.b);
      (adjacent[edge.b] ||= []).push(edge.a);
    });
    adjacent.forEach((neighbors, id) => neighbors.sort((a, b) => Math.atan2(nodes[a].y - nodes[id].y, nodes[a].x - nodes[id].x) - Math.atan2(nodes[b].y - nodes[id].y, nodes[b].x - nodes[id].x)));
    const visited = new Set(), faces = [];
    edges.forEach((edge) => [[edge.a, edge.b], [edge.b, edge.a]].forEach(([start, next]) => {
      const path = [], ids = new Set();
      let a = start, b = next, guard = 0;
      while (guard++ < edges.size * 2 + 2) {
        const directed = a + '>' + b;
        if (visited.has(directed)) break;
        visited.add(directed);
        path.push(a);
        const key = Math.min(a, b) + ':' + Math.max(a, b);
        edges.get(key).ids.forEach((id) => ids.add(id));
        const around = adjacent[b] || [], reverseIndex = around.indexOf(a);
        if (reverseIndex < 0 || !around.length) break;
        const c = around[(reverseIndex - 1 + around.length) % around.length];
        a = b; b = c;
        if (a === start && b === next) {
          const polygon = path.map((id) => nodes[id]);
          const area = polygon.reduce((sum, p, i) => {
            const q = polygon[(i + 1) % polygon.length];
            return sum + p.x * q.y - q.x * p.y;
          }, 0) / 2;
          if (polygon.length >= 3 && area > 1 && FBD.pointInPolygon(point, polygon)) faces.push({ polygon, src: [...ids], area });
          break;
        }
      }
    }));
    faces.sort((a, b) => a.area - b.area);
    return faces[0] || null;
  };
})(window.FBD = window.FBD || {});
