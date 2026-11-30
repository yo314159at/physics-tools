const test = require('node:test');
const assert = require('node:assert/strict');

global.window = { FBD: {} };
require('../js/fbd/model.js');
require('../js/fbd/geometry.js');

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

test('invalid document versions and item types fail explicitly', () => {
  assert.throws(() => FBD.replaceData({ version: 2, items: [] }), /Unsupported or invalid/);
  assert.throws(() => FBD.replaceData({ version: 1, items: [{ id: 1, t: 'future-item' }] }), /unsupported item type/);
});
