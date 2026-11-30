const test = require('node:test');
const assert = require('node:assert/strict');

global.window = { FBD: {} };
require('../js/fbd/model.js');
require('../js/fbd/geometry.js');
require('../js/fbd/commands.js');

const FBD = window.FBD;
['point', 'rect', 'ellipse', 'surface', 'line', 'arrow', 'spring', 'angle', 'text', 'fill', 'comp', 'chev'].forEach((type) => FBD.registerItem(type, {}));

test('attached vectors terminate at the shape edge', () => {
  FBD.state.items = [];
  const block = FBD.createItem('rect', 50, 50, { w: 20, h: 10 });
  FBD.state.items.push(block);
  const force = FBD.createItem('arrow', 50, 50, { a: { s: block.id, x: 50, y: 50 }, b: { x: 50, y: 100 } });
  FBD.state.items.push(force);

  const [start, end] = FBD.ends(force);
  assert.deepEqual(start, { x: 50, y: 60 });
  assert.deepEqual(end, { x: 50, y: 100 });
});

test('object attachment snapping finds shape interiors and nearby rotated edges', () => {
  FBD.state.items = [
    { id: 1, t: 'rect', x: 0, y: 0, w: 20, h: 10, rot: 45 },
    { id: 2, t: 'point', x: 100, y: 0 }
  ];
  assert.equal(FBD.attachmentTarget({ x: 0, y: 0 }, 5).id, 1);
  const edge = FBD.rotate({ x: 20, y: 0 }, { x: 0, y: 0 }, 45);
  assert.equal(FBD.attachmentTarget({ x: edge.x + 4, y: edge.y }, 5).id, 1);
  assert.equal(FBD.attachmentTarget({ x: 100, y: 0 }, 5).id, 2);
  assert.equal(FBD.attachmentTarget({ x: 50, y: 50 }, 5), null);
  const vector = { id: 3, t: 'arrow', a: { s: 1, x: 0, y: 0 }, b: { x: 50, y: 0 } };
  const attachedEnd = FBD.ends(vector)[0], expected = FBD.rotate({ x: 10, y: -10 }, { x: 0, y: 0 }, 45);
  assert.ok(Math.abs(attachedEnd.x - expected.x) < 1e-8 && Math.abs(attachedEnd.y - expected.y) < 1e-8);
});

test('arrowhead placement snaps to the nearest point on a host outline', () => {
  const rectangle = { id: 1, t: 'rect', x: 0, y: 0, w: 20, h: 10, rot: 0 };
  const ellipse = { id: 2, t: 'ellipse', x: 60, y: 0, w: 20, h: 10, rot: 0 };
  const line = { id: 3, t: 'line', a: { x: 0, y: 40 }, b: { x: 100, y: 40 } };
  FBD.state.items = [rectangle, ellipse, line];

  const onRect = FBD.chevParameter(rectangle, { x: 4, y: -15 });
  assert.ok(Math.abs(onRect.point.x - 4) < 1e-8);
  assert.ok(Math.abs(onRect.point.y + 10) < 1e-8);
  assert.ok(Math.abs(onRect.distance - 5) < 1e-8);
  const rectHead = { host: rectangle.id, u: onRect.u };
  assert.deepEqual(FBD.chevPosition(rectHead), onRect.point);

  const onEllipse = FBD.chevParameter(ellipse, { x: 84, y: 2 });
  assert.ok(onEllipse.distance < 5);
  assert.ok(Math.abs(((onEllipse.point.x - 60) / 20) ** 2 + ((onEllipse.point.y) / 10) ** 2 - 1) < 1e-6);
  const onLine = FBD.chevParameter(line, { x: 32, y: 46 });
  assert.equal(onLine.u, .32);
  assert.deepEqual(onLine.point, { x: 32, y: 40 });
});

test('line intersection and angle measurement use the smaller angle', () => {
  FBD.state.items = [
    { id: 1, t: 'surface', x1: -10, y1: 0, x2: 10, y2: 0 },
    { id: 2, t: 'surface', x1: 0, y1: -10, x2: 0, y2: 10 }
  ];
  assert.deepEqual(FBD.intersection(FBD.byId(1), FBD.byId(2)), { x: 0, y: 0 });
  assert.equal(FBD.angleBetween(FBD.byId(1), FBD.byId(2)).degrees, 90);
});

test('shape fills produce a closed hit-testable path', () => {
  FBD.state.items = [{ id: 1, t: 'rect', x: 0, y: 0, w: 20, h: 10 }];
  const fill = { id: 2, t: 'fill', src: [1], p: { x: 0, y: 0 } };
  const points = FBD.fillPoints(fill);
  assert.equal(points.length, 4);
  assert.equal(FBD.pointInPolygon({ x: 0, y: 0 }, points), true);
  assert.equal(FBD.pointInPolygon({ x: 30, y: 0 }, points), false);
});

test('closed lines produce a fillable face with its boundary ids', () => {
  FBD.state.items = [
    { id: 1, t: 'line', a: { x: -10, y: -10 }, b: { x: 10, y: -10 } },
    { id: 2, t: 'line', a: { x: 10, y: -10 }, b: { x: 10, y: 10 } },
    { id: 3, t: 'line', a: { x: 10, y: 10 }, b: { x: -10, y: 10 } },
    { id: 4, t: 'line', a: { x: -10, y: 10 }, b: { x: -10, y: -10 } }
  ];
  const face = FBD.findFace({ x: 0, y: 0 });
  assert.deepEqual(new Set(face.src), new Set([1, 2, 3, 4]));
  const fill = { id: 5, t: 'fill', src: face.src, p: { x: 0, y: 0 } };
  assert.equal(FBD.fillPoints(fill).length, 4);
  assert.equal(FBD.pointInPolygon({ x: 0, y: 0 }, FBD.fillPoints(fill)), true);
  assert.equal(FBD.findFace({ x: 20, y: 0 }), null);
});

test('version 1 documents round-trip with the original SC shape', () => {
  FBD.state.items = [{ id: 1, t: 'arrow', a: { x: 0, y: 0 }, b: { x: 30, y: 40 }, c: '#2563eb' }];
  FBD.state.scale = { px: 10, unit: 'N' };
  const document = FBD.data();
  assert.deepEqual(document, { version: 1, items: FBD.state.items, SC: { px: 10, unit: 'N' } });

  FBD.replaceData(document);
  assert.equal(FBD.state.items[0].t, 'arrow');
  assert.deepEqual(FBD.state.scale, { px: 10, unit: 'N' });
});

test('copy and paste duplicate attached vectors and their hosted arrowheads together', () => {
  FBD.state.items = [];
  FBD.state.nextId = 1;
  const block = FBD.createItem('rect', 0, 0, { w: 20, h: 10 });
  const force = FBD.createItem('arrow', 0, 0, { a: { s: block.id, x: 0, y: 0 }, b: { x: 50, y: 0 } });
  const head = FBD.createItem('chev', 0, 0, { host: force.id, u: .5 });
  FBD.state.items = [block, force, head];
  FBD.state.selection = [block];

  const copied = JSON.parse(FBD.copySelection());
  assert.deepEqual(copied.map((item) => item.t), ['rect', 'arrow', 'chev']);
  assert.equal(FBD.pasteItems(copied), true);

  const clones = FBD.state.selection;
  const clonedBlock = clones.find((item) => item.t === 'rect');
  const clonedForce = clones.find((item) => item.t === 'arrow');
  const clonedHead = clones.find((item) => item.t === 'chev');
  assert.equal(clonedForce.a.s, clonedBlock.id);
  assert.equal(clonedHead.host, clonedForce.id);
  assert.deepEqual(clonedForce.b, { x: 74, y: 24 });
});

test('invalid document versions and item types fail explicitly', () => {
  assert.throws(() => FBD.replaceData({ version: 2, items: [] }), /Unsupported or invalid/);
  assert.throws(() => FBD.replaceData({ version: 1, items: [{ id: 1, t: 'future-item' }] }), /unsupported item type/);
});
