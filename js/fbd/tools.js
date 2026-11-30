(function (FBD) {
  'use strict';

  FBD.tools = {};
  FBD.registerTool = function (tool) { FBD.tools[tool.id] = tool; };
  [
    { id: 'select', name: 'Select / move', key: 'V', icon: 'cursor', hint: 'Click to select · drag to move or marquee-select · Shift-click to add to selection' },
    { id: 'point', name: 'Point', key: 'P', icon: 'dot-outline', hint: 'Click to place a point' },
    { id: 'rect', name: 'Rectangle', key: 'R', icon: 'rectangle', hint: 'Drag from the centre · Shift makes a square · Ctrl starts from a corner' },
    { id: 'ellipse', name: 'Ellipse', key: 'E', icon: 'circle', hint: 'Drag from the centre · Shift makes a circle · Ctrl starts from a corner' },
    { id: 'surface', name: 'Surface', key: 'G', icon: 'wall', hint: 'Drag to draw a surface · Shift snaps to 15° steps' },
    { id: 'line', name: 'Line', key: 'L', icon: 'line-segment', hint: 'Drag between points or shapes · Shift snaps to 15° steps' },
    { id: 'arrow', name: 'Force vector', key: 'A', icon: 'arrow-up-right', hint: 'Drag to draw a force vector · Shift snaps to 15° steps' },
    { id: 'spring', name: 'Spring', key: 'S', icon: 'wave-triangle', hint: 'Drag between points or shapes · Shift snaps to 15° steps' },
    { id: 'chev', name: 'Arrowhead', key: 'H', icon: 'caret-up', hint: 'Click a line or outline to place an arrowhead · drag it to reposition' },
    { id: 'angle', name: 'Angle', key: 'N', icon: 'angle', hint: 'Click two lines to measure their angle' },
    { id: 'fill', name: 'Fill', key: 'F', icon: 'paint-bucket', hint: 'Click inside a rectangle, ellipse, or closed line shape to add a color fill' },
    { id: 'text', name: 'Label', key: 'T', icon: 'text-t', hint: 'Click to place a label · use LaTeX such as m_1 or \\vec{F}_N' }
  ].forEach(FBD.registerTool);
})(window.FBD = window.FBD || {});
