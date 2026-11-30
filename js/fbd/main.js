(function (FBD) {
  'use strict';

  FBD.mountPanels();
  FBD.mountInteraction();
  const box = document.getElementById('fbd-canvas').getBoundingClientRect();
  FBD.state.view = { x: box.width / 2, y: box.height / 2, z: 1 };
  if (!FBD.restoreAutosave()) FBD.render();
  FBD.setStatus('Ready · V select · A force vector · Space + drag to pan');
})(window.FBD = window.FBD || {});
