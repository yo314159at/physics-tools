/** @typedef {{x: number, y: number}} FBDPoint */
/** @typedef {FBDPoint & {s?: number}} FBDEnd */
/** @typedef {'point'|'rect'|'ellipse'|'surface'|'line'|'arrow'|'spring'|'angle'|'text'|'fill'|'comp'|'chev'} FBDItemType */
/**
 * Persisted free-body editor object. Optional properties are shared by the v1
 * item types; type-specific fields are documented in js/fbd/README.md.
 * @typedef {Object} FBDItem
 * @property {number} id
 * @property {FBDItemType} t
 * @property {number=} x
 * @property {number=} y
 * @property {number=} x1
 * @property {number=} y1
 * @property {number=} x2
 * @property {number=} y2
 * @property {number=} w
 * @property {number=} h
 * @property {number=} rot
 * @property {FBDEnd=} a
 * @property {FBDEnd=} b
 * @property {string=} c
 * @property {string=} f
 * @property {string=} label
 * @property {number=} g
 * @property {boolean=} hid
 * @property {boolean=} lock
 */
/**
 * Version 1 is the established save shape; `items` retain their v1 `t` field.
 * @typedef {Object} FBDDocument
 * @property {1} version
 * @property {FBDItem[]} items
 * @property {{px: number, unit: string}} SC
 */
