// models.js: finished models loaded from ./models before the game starts, so the
// loading screen compiles their shaders with everything else. A model that can't
// be read returns null, and the caller keeps its simple built-in shape.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadModel(path) {
  try {
    return (await new GLTFLoader().loadAsync(path)).scene;
  } catch (error) {
    console.warn('Model not loaded: ' + path, error);
    return null;
  }
}
