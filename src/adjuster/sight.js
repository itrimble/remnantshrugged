// Second Look. Draw only the silhouettes into a small, independent depth
// buffer. No wall enters the exposure and the actual skeletons keep moving.
import * as T from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

const vert = 'varying vec2 uv0; void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}';
const frag = `
  uniform sampler2D exposure;
  uniform vec2 px;
  varying vec2 uv0;

  void main() {
    vec4 here = texture2D(exposure,uv0);
    vec4 sum = texture2D(exposure,uv0+vec2(px.x,0.))+
               texture2D(exposure,uv0-vec2(px.x,0.))+
               texture2D(exposure,uv0+vec2(0.,px.y))+
               texture2D(exposure,uv0-vec2(0.,px.y));
    vec4 mean = sum*.25;
    float edge = smoothstep(.046,.34,length(here-mean));
    vec3 ink = (here.rgb+mean.rgb)/max(.01,here.a+mean.a);
    float grain = .095+.028*sin(gl_FragCoord.y*2.094);
    gl_FragColor = vec4(ink*(.49+edge*.68), max(grain*here.a,edge*.76));
  }
`;

export class Sight extends Pass {
  constructor(camera) {
    super();
    this.needsSwap = this.enabled = false;
    this.camera = camera;
    this.exposure = new T.WebGLRenderTarget(1,1);
    this.scene = new T.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.parts = new WeakMap();
    this.current = [];
    const ink = color => new T.MeshBasicMaterial({ color, side:T.DoubleSide, toneMapped:false });
    this.people = ink(0xff6bac);
    this.still = ink(0xbc8cac);
    this.hardware = ink(0x54b7ff);
    this.control = ink(0xffb334);
    this.pixel = new T.Vector2();
    this.quad = new FullScreenQuad(new T.ShaderMaterial({
      vertexShader:vert, fragmentShader:frag, depthTest:false, depthWrite:false, transparent:true,
      uniforms:{exposure:{value:this.exposure.texture},px:{value:this.pixel}},
    }));
    this.clearColor = new T.Color();
  }

  setSize(w,h) {
    const scale = Math.min(1, 1280 / w);
    this.exposure.setSize(Math.max(1,Math.floor(w*scale)), Math.max(1,Math.floor(h*scale)));
    this.pixel.set(1 / this.exposure.width,1 / this.exposure.height);
  }

  begin(active) {
    this.enabled = active;
    for (const mesh of this.current) mesh.visible = false;
    this.current.length = 0;
  }

  mark(source, ink, beam = false) {
    if (!source?.visible) return;
    if (source.isMesh && (beam || source.layers.isEnabled(0)) && !source.isInstancedMesh && source.material.visible) {
      let image = this.parts.get(source);
      if (!image) {
        image = source.isSkinnedMesh ? new T.SkinnedMesh(source.geometry,ink) : new T.Mesh(source.geometry,ink);
        image.frustumCulled = source.frustumCulled;
        image.matrixAutoUpdate = image.matrixWorldAutoUpdate = false;
        image.matrixWorld = source.matrixWorld;
        if (source.isSkinnedMesh) {
          image.skeleton = source.skeleton;
          image.bindMatrix = source.bindMatrix;
          image.bindMatrixInverse = source.bindMatrixInverse;
        }
        this.scene.add(image);
        this.parts.set(source,image);
      }
      image.material = ink;
      image.visible = true;
      this.current.push(image);
    }
    for (const child of source.children) this.mark(child, ink);
  }

  render(renderer, write, read) {
    if (!this.current.length) return;
    const clear = renderer.autoClear, alpha = renderer.getClearAlpha(), mask = this.camera.layers.mask;
    renderer.getClearColor(this.clearColor);
    renderer.autoClear = false;
    try {
      this.camera.layers.set(0);
      renderer.setRenderTarget(this.exposure);
      renderer.setClearColor(0,0);
      renderer.clear();
      renderer.render(this.scene,this.camera);
      renderer.setRenderTarget(read);
      this.quad.render(renderer);
    } finally {
      renderer.setClearColor(this.clearColor,alpha);
      renderer.autoClear = clear;
      this.camera.layers.mask = mask;
    }
  }
}
