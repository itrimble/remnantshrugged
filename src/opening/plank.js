import * as T from 'three';

// The narrow boards run across the old steel gangway. Its collision slab
// stays continuous so the sag can't catch the toe of a moving player.
export function gangway(world, tilt, length) {
  const count = Math.max(8, Math.round(length / .38)), step = length / count;
  const z = i => (i + .5) * step - length / 2;
  const wood = world._mat({map:world.tex.timber, color:0xb4a698, roughness:.73});
  const deck = new T.InstancedMesh(new T.BoxGeometry(1.41,.085,step-.012),wood,count-1);
  deck.receiveShadow = true;
  const matrix = new T.Matrix4();
  for (let i=0, k=0; i<count; i++) {
    if (i===2) continue;
    deck.setMatrixAt(k,matrix.makeTranslation(0,.032,z(i)));
    deck.setColorAt(k++,new T.Color().setScalar(.63 + .29*Math.cos(i*2.67)));
  }
  tilt.add(deck);
  const board = world._mesh(new T.BoxGeometry(1.415,.083,step-.015,18,1,1),
    world._mat({map:world.tex.timber, color:0xba895f, roughness:.66}),
    0,.032,z(2),{parent:tilt,receive:true});
  const vertices = board.geometry.attributes.position;
  const initial = vertices.array.slice();
  const slab = world._proxy(new T.BoxGeometry(1.50,.14,length),board);
  slab.position.copy(tilt.getWorldPosition(new T.Vector3()));
  const at = new T.Vector3();
  let sag=0, loaded=false, motion=0;
  function drop(value) {
    for(let i=0; i<vertices.count;i++) {
      const u=vertices.getX(i)/.709;
      vertices.setY(i,initial[3*i+1] - value*(1-u*u));
    }
    vertices.needsUpdate = true;
    board.geometry.computeVertexNormals();
  }
  return {
    board,
    update(dt, engine, audio, reduced) {
      const p = tilt.worldToLocal(at.copy(engine.position));
      const weight = engine.grounded && Math.abs(p.x)<.73 && Math.abs(p.z-z(2))<step*.54 &&
        Math.abs(p.y-.07)<.26;
      if (weight && !loaded) {
        audio.own('impact.wood',{gain:-3,rate:.6});
        audio.own('door.manual.handle',{gain:-10,rate:.74,delay:.09});
      }
      loaded=weight;
      if (!loaded && sag===0) return;
      const target = weight ? .093*(1-p.x*p.x/.64) : 0;
      const slices = Math.max(1, Math.ceil(dt*120)), h=dt/slices;
      for(let k=0;k<slices;k++){
        motion += (900*(target-sag)-32*motion)*h;
        sag += motion*h;
      }
      if (!loaded && Math.abs(sag)<.0005 && Math.abs(motion)<.007) sag=motion=0;
      drop(sag);
      if (!reduced && !engine.cameraOverride) engine.camera.position.y -= Math.max(0,sag)*.48;
    },
    reset(){ if(sag) drop(0); loaded=false; sag=motion=0; },
    get sag(){return sag;},
  };
}
