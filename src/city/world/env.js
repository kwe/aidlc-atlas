// What the paintwork reflects: a small stand-in for a wet street at night,
// baked once into an environment map. Lamps overhead, neon either side.

import * as THREE from 'three';

export function createEnvironment(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0.012, 0.014, 0.024);
  const panel = (color, intensity, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  // A row of lamps down each side, running fore and aft
  for (let k = -3; k <= 3; k++) {
    panel('#ffd9b0', 16, 1.4, 0.7, -7, 8, k * 9 + 2);
    panel('#cfe6ff', 14, 1.4, 0.7, 7, 8, k * 9 - 2);
  }
  // Shopfronts and signs
  panel('#3fdcff', 2.6, 14, 3, -16, 3, 8);
  panel('#ff4fd8', 2.2, 10, 3, 16, 3.5, -10);
  panel('#ffb347', 2.0, 9, 2.5, 15, 2.5, 14);
  panel('#9a7dff', 1.8, 12, 3, -15, 3, -16);
  panel('#fff0d6', 1.4, 30, 6, 0, 6, 34);
  panel('#ff3b30', 0.8, 20, 4, 0, 4, -34);
  // The glow of the overcast above and the wet road below
  panel('#2a2f48', 1.0, 60, 60, 0, 30, 0);
  panel('#0c0e16', 1.0, 80, 80, 0, -6, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.02, 0.1, 100);
  pmrem.dispose();
  return rt.texture;
}
