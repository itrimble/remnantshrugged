// ibl.js — Load tone-mapped night-harbour equirectangular reflection map
// (Poly Haven docklands_01, CC0) into PMREM when available. Falls back
// seamlessly to Engine's procedural night dome with zero network requests.
import * as THREE from 'three';

export function loadHarbourIBL(engine, url = './models/env/docklands_night.webp') {
  const loader = new THREE.TextureLoader();
  loader.load(
    url,
    (tex) => {
      try {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.mapping = THREE.EquirectangularReflectionMapping;
        const pmrem = new THREE.PMREMGenerator(engine.renderer);
        pmrem.compileEquirectangularShader();
        const envTex = pmrem.fromEquirectangular(tex).texture;
        tex.dispose();
        pmrem.dispose();
        if (engine._envTex) engine._envTex.dispose();
        engine._envTex = envTex;
        if (engine.settings.reflections !== 'off') {
          engine.scene.environment = envTex;
        }
      } catch { /* keep procedural env */ }
    },
    undefined,
    () => { /* missing file: keep procedural env */ }
  );
}
