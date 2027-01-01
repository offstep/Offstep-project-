import * as THREE from 'https://esm.sh/three@0.128.0';

const PALETTE = {
  ivoire: '#d8d2c6', ivory: '#d8d2c6', blanc: '#e9e4da', white: '#e9e4da',
  onyx: '#23242a', noir: '#23242a', black: '#23242a',
  carmin: '#8e2430', rouge: '#8e2430', red: '#8e2430',
  océan: '#1f4a63', ocean: '#1f4a63', bleu: '#1f4a63',
  beige: '#c5ad87', sable: '#c5ad87', gris: '#858585', vert: '#536d57'
};
const colorFor = value => PALETTE[String(value || '').toLowerCase()] || '#d8d2c6';

export function mountShoePreview(host, colorName = 'Ivoire') {
  if (!host) return () => {};
  let renderer, frame = 0, observer, disposed = false, dragging = false, lastX = 0, lastY = 0;
  try {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, .1, 50);
    camera.position.set(0, .3, 9);
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    renderer.setSize(Math.max(280, host.clientWidth || 340), Math.max(230, host.clientHeight || 280), false);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.domElement.setAttribute('aria-label', 'Aperçu 3D interactif de la chaussure');
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'pan-y';
    host.replaceChildren(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x222230, .8));
    const key = new THREE.DirectionalLight(0xffffff, .9); key.position.set(3, 5, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(0xd4b274, .85); rim.position.set(-4, 2, -4); scene.add(rim);
    const mat = (c, roughness = .55, metalness = 0) => new THREE.MeshStandardMaterial({ color: c, roughness, metalness, side: THREE.DoubleSide });
    const smooth = (a, t) => {
      const x = Math.min(9.999, t * 10), i = x | 0, f = x - i, p = n => a[Math.max(0, Math.min(10, n))];
      const [q, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
      return .5 * (2*b + (c-q)*f + (2*q-5*b+4*c-d)*f*f + (3*b-q-3*c+d)*f*f*f);
    };
    const width = t => Math.max(.01, smooth([.05,.52,.6,.58,.54,.58,.66,.68,.62,.45,.02], t));
    const height = t => smooth([.35,1.05,1.12,.9,.98,.95,.8,.62,.5,.36,.03], t);
    const lift = t => Math.pow(Math.max(0, (t-.65)/.35), 2) * .34;
    const side = t => .38 - .14*t;
    const power = (n,e) => Math.sign(n) * Math.pow(Math.abs(n),e);
    const surface = (t,a,o=0) => new THREE.Vector3(t*4-2, lift(t)+side(t)+(height(t)+o)*Math.pow(Math.max(0,Math.sin(a)),.75), (width(t)+o)*power(Math.cos(a),.6));
    const loft = (fn, angle, material) => {
      const points=[], indices=[], n=80, k=40;
      for(let i=0;i<=n;i++) for(let j=0;j<=k;j++){const p=fn(i/n,angle*j/k);points.push(p.x,p.y,p.z);}
      for(let i=0;i<n;i++) for(let j=0;j<k;j++){const a=i*(k+1)+j,b=a+k+1;indices.push(a,b,a+1,b,b+1,a+1);}
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));geometry.setIndex(indices);geometry.computeVertexNormals();
      return new THREE.Mesh(geometry,material);
    };
    const slab = (lo,hi,scale,material) => loft((t,a)=>new THREE.Vector3((t*4-2)*1.02,lift(t)+side(t)*(lo+(hi-lo)*(.5+.5*power(Math.sin(a),.35))),width(t)*scale*power(Math.cos(a),.5)),Math.PI*2,material);
    const tube = (points,radius,material) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),40,radius,8),material);
    const upper = mat(colorFor(colorName)), gold = mat(0xd4b274,.28,.65), cream = mat(0xf1ede4,.42), dark = mat(0x17181c,.8);
    const sole = new THREE.Group(), midsole = new THREE.Group(), body = new THREE.Group(), laces = new THREE.Group();
    sole.add(slab(0,.3,1.12,dark));
    midsole.add(slab(.28,1.03,1.13,cream),slab(.62,.7,1.15,gold));
    body.add(loft(surface,Math.PI,upper));
    const hole = new THREE.Mesh(new THREE.SphereGeometry(1,32,16),dark);hole.scale.set(.5,.14,.34);hole.position.set(-1.2,surface(.2,Math.PI/2).y-.05,0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1,.14,12,40),upper);ring.rotation.x=Math.PI/2;ring.scale.set(.5,.35,.5);ring.position.copy(hole.position);ring.position.y+=.05;body.add(hole,ring);
    [0,1].forEach(s=>body.add(tube([...Array(12)].map((_,i)=>{const u=i/11,a=.1+.3*u*u;return surface(.14+.62*u,s?Math.PI*(1-a):Math.PI*a,.02)}),.045,gold)));
    [.4,.47,.54,.61,.68].forEach(t=>[1,-1].forEach(d=>laces.add(tube([-1,-.5,0,.5,1].map(j=>surface(t+d*j*.03,Math.PI*(.5+j*.17),.045)),.028,cream))));
    const shoe=new THREE.Group(), inner=new THREE.Group();inner.add(sole,midsole,body,laces);inner.position.y=-.75;shoe.add(inner);scene.add(shoe);
    shoe.rotation.set(.22,-.45,0);

    const resize = () => { if(disposed)return;const w=Math.max(260,host.clientWidth||340),h=Math.max(220,host.clientHeight||270);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix(); };
    observer = new ResizeObserver(resize); observer.observe(host); resize();
    const down=e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture?.(e.pointerId);};
    const move=e=>{if(!dragging)return;shoe.rotation.y+=(e.clientX-lastX)*.012;shoe.rotation.x=Math.max(-.25,Math.min(.65,shoe.rotation.x+(e.clientY-lastY)*.008));lastX=e.clientX;lastY=e.clientY;};
    const up=()=>{dragging=false;};
    renderer.domElement.addEventListener('pointerdown',down);renderer.domElement.addEventListener('pointermove',move);renderer.domElement.addEventListener('pointerup',up);renderer.domElement.addEventListener('pointercancel',up);
    const animate=()=>{if(disposed)return;frame=requestAnimationFrame(animate);if(!dragging)shoe.rotation.y+=.0025;renderer.render(scene,camera);};animate();
    return () => {disposed=true;cancelAnimationFrame(frame);observer?.disconnect();renderer.domElement.removeEventListener('pointerdown',down);renderer.domElement.removeEventListener('pointermove',move);renderer.domElement.removeEventListener('pointerup',up);renderer.domElement.removeEventListener('pointercancel',up);scene.traverse(o=>{o.geometry?.dispose?.();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose?.();});renderer.dispose();renderer.domElement.remove();};
  } catch (error) {
    console.warn('OFFSTEP 3D preview unavailable', error);
    host.textContent = 'Aperçu 3D indisponible sur cet appareil.';
    return () => {};
  }
}
