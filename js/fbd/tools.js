(function (FBD) {
  'use strict';

  FBD.tools = {};
  FBD.registerTool = function (tool) { FBD.tools[tool.id] = tool; };
  [
    { id: 'select', name: 'Select / move', key: 'V', icon: 'cursor', hint: 'Click to select · drag to move · Shift-click to add to selection' },
    { id: 'point', name: 'Point', key: 'P', icon: 'dot-outline', hint: 'Click to place a point' },
    { id: 'rect', name: 'Rectangle', key: 'R', icon: 'rectangle', hint: 'Drag to draw a rectangle' },
    { id: 'ellipse', name: 'Ellipse', key: 'E', icon: 'circle', hint: 'Drag to draw an ellipse' },
    { id: 'surface', name: 'Surface', key: 'G', icon: 'wall', hint: 'Drag to draw a surface' },
    { id: 'line', name: 'Line', key: 'L', icon: 'line-segment', hint: 'Drag between points or shapes to draw a line' },
    { id: 'arrow', name: 'Force vector', key: 'A', icon: 'arrow-up-right', hint: 'Drag to draw a force vector; endpoints snap to objects' },
    { id: 'spring', name: 'Spring', key: 'S', icon: 'wave-triangle', hint: 'Drag between points or shapes to draw a spring' },
    { id: 'chev', name: 'Arrowhead', key: 'H', icon: 'caret-up', hint: 'Click a line or shape outline to add an arrowhead' },
    { id: 'angle', name: 'Angle', key: 'N', icon: 'angle', hint: 'Click two lines to measure their angle' },
    { id: 'fill', name: 'Fill', key: 'F', icon: 'paint-bucket', hint: 'Click inside a rectangle, ellipse, or closed line shape to add a color fill' },
    { id: 'text', name: 'Label', key: 'T', icon: 'text-t', hint: 'Click to add a text label' }
  ].forEach(FBD.registerTool);
})(window.FBD = window.FBD || {});
