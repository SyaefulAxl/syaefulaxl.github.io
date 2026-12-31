const retry = new URL(import.meta.url).searchParams.get('retry');
const THREE = await import('./vendor/three-r188.min.js' + (retry ? `?retry=${retry}` : ''));

// The poster and the GPU traces share a 48° lens looking down at the board.
const yaw = .42, elevation = 40 * Math.PI / 180, distance = 5.15;

function textures() {
  const values = new Uint8Array(32 ** 3);
  let seed = 2026;
  for (let i = 0; i < values.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    values[i] = seed >>> 24;
  }
  const clouds = new THREE.Data3DTexture(values, 32, 32, 32);
  clouds.format = THREE.RedFormat;
  clouds.wrapR = THREE.RepeatWrapping;
  const surface = values.slice();
  for (let i = 1; i < surface.length; i += 4) surface[i] = 200 + surface[i] * .2;
  const grain = new THREE.DataTexture(surface, 128, 64);
  grain.repeat.set(12, 16);
  for (const texture of [grain, clouds]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
  }
  return { clouds, grain };
}

// Only the expanded camera needs a textured mesh. Back-project the same image
// onto the lid, contacts and board without fetching a second set of textures.
function processor(poster, grain) {
  const surface = document.createElement('canvas');
  surface.width = 1512;
  surface.height = 840;
  const ctx = surface.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(poster, 0, 0, surface.width, surface.height);
  const { data, width, height } = ctx.getImageData(0, 0, surface.width, surface.height);
  const map = new THREE.DataTexture(new Uint8Array(data.buffer), width, height);
  map.colorSpace = 'srgb';
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  // Extend the board past the image so the slider and pointer can pan together.
  const geometry = new THREE.PlaneGeometry(3.6, 1.6, 288, 128);
  const { position, uv } = geometry.attributes;
  const a = Math.cos(yaw), b = Math.sin(yaw);
  const c = Math.cos(elevation), s = Math.sin(elevation);
  const lens = 2 * Math.tan(24 * Math.PI / 180);
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i), v = .1 - position.getY(i);
    uv.setXY(i, .5 + u / 1.8, .5 + v);
    for (const [y, edge] of [[.077, .91], [.015, .96], [-.115, 1.09], [-.225, Infinity]]) {
      const depth = (v * lens * (distance - y * s) + y * c) / (s + v * lens * c);
      const right = u * lens * (distance - depth * c - y * s);
      const x = a * right + b * depth, z = a * depth - b * right;
      if (Math.max(Math.abs(x), Math.abs(z)) <= edge) {
        position.setXYZ(i, x, y, z);
        break;
      }
    }
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    map, metalness: .1, roughness: .91, roughnessMap: grain, bumpMap: grain, bumpScale: .006
  }));
}

// Turn cross-sections around the shaft. One indexed mesh keeps all moving parts
// in a single draw, including the impeller revealed when the casing slides off.
function pump(uniforms) {
  const vertices = [], parts = [], indices = [];
  const steel = 0, brass = 1, silver = 2, rotor = 3;
  function turn(profile, travel, finish, count = 48, place = (x, y, z) => [x, y, z]) {
    let base = vertices.length / 3;
    for (const [x, r] of profile) {
      for (let i = 0; i < count; i++) {
        const angle = i * 2 * Math.PI / count;
        vertices.push(...place(x, r * Math.cos(angle), r * Math.sin(angle)));
        parts.push(travel, finish);
      }
    }
    for (let j = 1; j < profile.length; j++, base += count) {
      for (let i = 0; i < count; i++) {
        const a = base + i, b = base + (i + 1) % count;
        indices.push(a, b, b + count, a, b + count, a + count);
      }
    }
  }
  function band(a, b, inner, r, travel, finish, count, place) {
    turn([[a, inner], [a, r], [b, r], [b, inner], [a, inner]], travel, finish, count, place);
  }
  function block(a, b, y, h, w, travel, finish, angle = 0) {
    const c = Math.cos(angle), s = Math.sin(angle);
    band(a, b, 0, 1, travel, finish, 4, (x, u, v) => {
      const dy = y + (u - v) * h / 2, dz = (u + v) * w / 2;
      return [x, c * dy - s * dz, s * dy + c * dz];
    });
  }

  // Flanged intake, cover bolts and discharge port.
  turn([[-1.85,.2],[-1.85,.34],[-1.82,.37],[-1.73,.37],[-1.73,.26],[-1.46,.26],
    [-1.35,.51],[-1.35,.65],[-1.31,.69],[-1.21,.69],[-1.21,.53],[-1.4,.2],[-1.85,.2]], -1.4, brass);
  band(-1.87, -1.85, .2, .26, -1.4, silver);
  band(-1.215, -1.19, .5, .68, -1.4, steel);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    band(-1.4, -1.34, 0, .043, -1.4, silver, 6, (x,y,z) => [x, y+.59*Math.cos(a), z+.59*Math.sin(a)]);
  }
  turn([[-1.19,.49],[-1.19,.69],[-1.12,.74],[-.77,.74],[-.63,.63],
    [-.56,.32],[-.56,.11],[-.83,.11],[-.83,.49],[-1.19,.49]], 0, brass);
  const outlet = (x,y,z) => [-.94-y, x, z-.15];
  band(.54, .98, .14, .2, 0, brass, 32, outlet);
  band(.93, 1.03, .14, .32, 0, brass, 36, outlet);
  band(1.03, 1.05, .14, .22, 0, silver, 36, outlet);
  block(-1.18, -.68, -.73, .14, .94, 0, steel);

  // Impeller, coupling and shaft.
  band(-1, -.94, .1, .47, -.68, steel);
  band(-1.27, -.94, 0, .14, -.68, rotor);
  for (let i = 0; i < 8; i++) block(-1.17, -.98, .29, .33, .055, -.68, rotor, i * Math.PI / 4);
  band(-.94, .4, 0, .105, .38, silver);
  band(-.48, -.04, .1, .265, .38, steel);
  for (const x of [-.47, -.32, -.16]) band(x, x+.07, .26, .29, .38, silver);

  // Ribbed motor, terminal box and mounting feet.
  turn([[-.04,0],[-.04,.35],[.1,.51],[1.44,.51],[1.74,.44],[1.82,.34],[1.82,0]], 1.23, steel);
  for (let i = 0; i < 24; i++) block(.23, 1.38, .545, .11, .042, 1.23, steel, i * Math.PI / 12);
  for (const x of [.12, 1.4]) band(x, x+.09, .5, .56, 1.23, brass);
  band(1.53, 1.7, .44, .51, 1.23, silver);
  block(.42, 1.03, .56, .34, .64, 1.23, steel);
  block(.39, 1.06, .74, .06, .7, 1.23, silver);
  for (const x of [.23, 1.08]) {
    block(x, x+.29, -.59, .3, .64, 1.23, steel);
    block(x-.04, x+.33, -.745, .11, 1.04, 1.23, silver);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('part', new THREE.Float32BufferAttribute(parts, 2));
  geometry.setIndex(indices);
  const model = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: `
      attribute vec2 part;
      uniform float aspect, heading, pitch, lift, spread, spin, unit, hover;
      varying vec3 point;
      varying float finish, light;
      mat2 turn(float angle) {
        float c = cos(angle), s = sin(angle);
        return mat2(c,s,-s,c);
      }
      void main() {
        point = position;
        finish = part.y;
        light = .88 + .12*position.y;
        if (position.x < -1.4 && length(position.yz) < .215) light *= .25;
        if (position.x > .22 && position.x < 1.4 && length(position.yz) < .53) light *= .4;
        if (finish > 2.5) point.yz = turn(spin * 3.) * point.yz;
        point.x += part.x * spread;
        float angle = mix(-.68 + .31*sin(spin) - hover*.18, -.43 + .12*sin(spin), spread);
        point.xz = turn(angle - .22*heading) * point.xz;
        point.yz = turn(.27 + pitch*.09 + .06*cos(spin)) * point.yz;
        float size = unit * (.72 + .28*lift) * (1. + hover*.045);
        vec2 pos = vec2(point.x/aspect, point.y-.08) * size;
        pos.y += .015*sin(spin*1.7) - .2*(1.-lift);
        gl_Position = vec4(pos, -point.z*.12, 1.-point.z*.042);
      }`,
    fragmentShader: `
      uniform float lift, hover, spin;
      varying vec3 point;
      varying float finish, light;
      void main() {
        float scan = (lift-.5)*3.4 - point.y;
        if (scan < 0.) discard;
        vec3 n = normalize(cross(dFdx(point), dFdy(point)));
        vec3 r = reflect(vec3(0.,0.,-1.), n);
        vec3 base = finish < .5 ? vec3(.18,.24,.31) :
                    finish > 1.5 && finish < 2.5 ? vec3(.54,.6,.68) : vec3(.93,.49,.16);
        float diffuse = max(0.,dot(n,vec3(-.42,.75,.5)));
        float rim = pow(1.-clamp(n.z,0.,1.), 2.);
        float strip = exp(-abs(r.y-.54+r.x*.24)*9.) + .68*exp(-abs(r.x+.72)*15.);
        float gleam = exp(-abs(point.x-2.7*sin(spin*1.4)-.5*point.y)*4.);
        vec3 color = base*(.29 + .77*diffuse + .52*strip + .2*gleam);
        color += vec3(1.,.9,.74)*(.65*strip + .5*rim + .38*hover*gleam);
        color += vec3(.32,.52,.7)*max(0.,-r.y)*.16;
        color *= light;
        color += vec3(1.,.72,.32) * (1.-smoothstep(.0,.22,scan));
        gl_FragColor = vec4(color, 1.);
      }`
  }));
  model.frustumCulled = false;
  model.renderOrder = 2;
  return model;
}

function atmosphere(clouds, uniforms) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    uniforms: { ...uniforms, clouds: { value: clouds } },
    vertexShader: `
      varying vec2 screen;
      void main() {
        screen = position.xy;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: `
      uniform highp sampler3D clouds;
      uniform float time, aspect, heading, pitch, lift, unit, spread;
      varying vec2 screen;
      void main() {
        vec2 p = screen * vec2(aspect, 1.) * .5 / max(1., aspect/1.8);
        vec2 light = p - vec2(.26 + heading*.055, .27 - pitch*.033);
        float mu = inversesqrt(1. + dot(light, light));
        float mie = .19 / pow(1.81 - 1.8*mu, 1.5);
        float phase = .75 * (1. + mu*mu);
        float mist = 0.;
        if (mu > .91) {
          vec3 ray = vec3(light, 1.);
          for (int i = 0; i < 5; i++) {
            vec3 q = ray * (.39 + float(i)*.22);
            q.xy += vec2(time*.014 - heading*.02, pitch*.012);
            mist += smoothstep(.32, .82, texture(clouds,q).r) * .2;
          }
        }
        float air = (phase*.12 + mie*.002) * mist * smoothstep(.91,.98,mu);
        float sweep = (mod(time,6.) - 2.6) * .31;
        float flare = exp(-abs(p.x - .35*p.y - sweep)*23.) * exp(-dot(p,p)*19.);
        vec2 local = screen * vec2(aspect, 1.) / max(.01,unit);
        vec2 shade = local * vec2(.44-.13*spread,.74);
        float shadow = lift * .93 * (1.-smoothstep(.26,1.7,dot(shade,shade)));
        float glow = (air + .28*flare) * smoothstep(0.,.6,time);
        gl_FragColor = vec4(mix(vec3(1.,.77,.47),vec3(.02,.04,.06),min(1.,shadow*3.)),max(glow,shadow));
      }`
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  plane.renderOrder = -1;
  return plane;
}

function signals(uniforms) {
  const geometry = new THREE.BufferGeometry();
  const seeds = [];
  // Six exposure samples form a short tail along each particle's trajectory.
  for (let i = 0; i < 240; i++) {
    for (let j = 0; j < 6; j++) seeds.push(i, Math.sin(i * 17.1), j / 6);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float time, heading, pitch, pixels;
      varying float intensity;
      void main() {
        float index = position.x, seed = position.y, tail = position.z;
        vec3 p;
        float radius;
        if (index < 144.) {
          float side = mod(index, 2.) * 2. - 1.;
          float lane = (mod(floor(index*.5),9.) - 4.) * .037;
          float t = time - tail*.13;
          float cycle = mod(t,6.);
          float u = fract(index*.137 + t*(.34 + seed*.065));
          float burst = side < 0. ? 1.2 : 4.;
          float power = exp(-pow(abs(cycle-burst)*1.42,2.));
          float x = mix(1.14, 4.5, side < 0. ? 1.-u : u);
          float z = clamp(x-1.53+.35*side*lane,0.,.75) + clamp(x-3.44,0.,.96);
          p = vec3(side*x, -.205, side*z + lane);
          radius = 5. + 5.*power;
          intensity = (1.-tail) * (.16+.78*power) * smoothstep(.0,.09,u) * (1.-smoothstep(.88,1.,u));
        } else {
          // The nearer dust moves farther than the copper traces as the eye moves.
          float age = fract(index*.234 + time*(.069+seed*.019));
          p = vec3(3.5*seed + heading*.2, .19+age*1.2+pitch*.12, 2.55*cos(index*3.7));
          radius = 2.5 + 1.5*seed;
          intensity = tail == 0. ? sin(age*3.14159)*.7 : 0.;
        }
        vec4 view = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(radius * pixels / (-view.z * 90.), 1., 18.);
      }`,
    fragmentShader: `
      varying float intensity;
      void main() {
        float r = length(gl_PointCoord - .5);
        float glow = (1. - smoothstep(.0,.5,r)) * .32 + (1. - smoothstep(.03,.21,r)) * .68;
        gl_FragColor = vec4(1., .69, .28, intensity * glow);
      }`
  });
  const particles = new THREE.Points(geometry, material);
  particles.frustumCulled = false;
  return particles;
}

export function start(stage, signal, fallback, pauseSlowScene, ready) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { powerPreference: 'low-power', antialias: true, alpha: true });
  if (!context) return fallback();
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 80);
  const slider = document.getElementById('viewpoint');
  const fps = document.getElementById('fps');
  const hero = document.getElementById('bandung');
  const poster = stage.querySelector('img');
  const task = document.querySelector('.signal.task');
  const ring = task.querySelector('circle');
  const check = task.querySelector('path');
  const inspect = document.getElementById('inspect');
  const request = document.querySelector('.signal.request');
  const time = { value: 0 }, aspect = { value: 1 }, heading = { value: 0 };
  const pitch = { value: 0 }, pixels = { value: 0 };
  const spin = { value: 0 }, lift = { value: 0 }, spread = { value: 0 };
  const hover = { value: 0 }, unit = { value: 0 };
  const uniforms = { time, aspect, heading, pitch, pixels, spin, lift, spread, hover, unit };
  const { clouds, grain } = textures();
  const resize = new ResizeObserver(() => size());
  let frame = 0, previous = 0, frames = 0, sample = 0;
  let visible = false, playing = false, slowSamples = 0;
  let expanded = false, chip;
  let inspecting = false, overModel = false, separation = 0, fitX = 0, fitY = 0;
  let targetX = 0, targetY = 0, panX = 0, panY = 0;
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    scene.children.forEach(object => {
      object.geometry?.dispose();
      object.material?.map?.dispose();
      object.material?.dispose();
    });
    grain.dispose();
    clouds.dispose();
    renderer.dispose();
    if (!context.isContextLost()) renderer.forceContextLoss();
    canvas.remove();
    stage.style.transform = '';
    delete stage.dataset.step;
    request.style.transform = task.style.transform = '';
    if (document.activeElement === inspect) document.getElementById('motion').focus({ preventScroll: true });
    inspect.hidden = true;
    setParts(false);
    ring.style.strokeDashoffset = check.style.strokeDashoffset = '';
  }, { once: true });
  canvas.addEventListener('webglcontextlost', fallback, { signal });
  renderer.debug.onShaderError = () => { throw new Error('Automation shader failed'); };
  const key = new THREE.DirectionalLight(0xffe6cf, .65);
  key.position.set(-3, 7, 2);
  scene.add(atmosphere(clouds, uniforms), key, new THREE.HemisphereLight(0xfffaff, 0x7a808a, 3.35));
  ready(1);
  const model = pump(uniforms);
  scene.add(signals(uniforms), model);

  function setParts(show) {
    inspecting = show;
    stage.toggleAttribute('data-parts', show);
    inspect.querySelector('span').textContent = show ? 'Assemble' : 'View parts';
    inspect.setAttribute('aria-label', show ? 'Assemble the demo pump' : 'View parts of the demo pump');
  }
  function ramp(t) {
    t = Math.min(1, Math.max(0, t));
    return t * t * (3 - 2 * t);
  }

  function draw() {
    if (!visible || signal.aborted || document.hidden) return;
    const x = .14 * Math.sin(time.value * .32) - panX * .86 + (expanded ? slider.valueAsNumber / 100 : 0);
    const y = .10 * Math.sin(time.value * .38) - panY * .88;
    heading.value = x;
    pitch.value = y;
    const cycle = time.value % 6;
    const step = cycle < 2 ? 'request' : cycle < 3.5 ? 'process' : 'task';
    if (stage.dataset.step !== step) stage.dataset.step = step;
    const scan = ramp((cycle - .55) / 1.25) * ramp((5.5 - cycle) / .85);
    lift.value = Math.max(scan, hover.value, separation);
    spread.value = separation + (1 - separation) * .58 * ramp((3.32 - cycle) / 1.42);
    unit.value = Math.min(fitY * (1 - .09 * spread.value), fitX / (4.12 + 2.74 * spread.value));
    model.visible = lift.value > .01;
    ring.style.strokeDashoffset = Math.max(0, .9 - cycle / 3.8);
    check.style.strokeDashoffset = Math.min(1, Math.max(0, (3.9 - cycle) / .4));
    request.style.transform = `translateX(${-12 * (1 - ramp(cycle / .55) + ramp((cycle - 5.7) / .3))}px)`;
    task.style.transform = `translateY(${-5 * Math.sin(ramp((cycle - 3.4) / .6) * Math.PI)}px)`;
    const angle = yaw + (expanded ? x * .18 : 0);
    const tilt = elevation + (expanded ? y * .12 : 0);
    const radius = distance * Math.cos(tilt);
    camera.position.set(radius * Math.sin(angle), distance * Math.sin(tilt), radius * Math.cos(angle));
    camera.lookAt(0, 0, 0);
    if (!expanded) {
      const ease = ramp(time.value / 1.25);
      const zoom = 1 + .055 * ease;
      const shear = x * aspect.value * .009 * ease;
      stage.style.transform = `translate3d(${x * 2.1 * ease}%,${y * 1.8 * ease}%,0) matrix(${zoom},0,${shear},${zoom},0,0)`;
    }
    try {
      renderer.render(scene, camera);
    } catch {
      fallback();
    }
  }
  function tick(now) {
    if (!playing || document.hidden || signal.aborted) return;
    const elapsed = now - previous;
    if (elapsed >= 1000 / 30 - .1) {
      previous = now;
      const dt = Math.min(100, elapsed) / 1000;
      const ease = 1 - Math.exp(-6 * dt);
      panX += (targetX - panX) * ease;
      panY += (targetY - panY) * ease;
      if (!inspecting) time.value += dt;
      spin.value += dt;
      separation += (Number(inspecting) - separation) * ease;
      hover.value += (Number(overModel) - hover.value) * ease;
      draw();
      frames++;
      if (now - sample >= 1000) {
        const rate = Math.round(1000 * frames / (now - sample));
        fps.textContent = `${rate} fps`;
        slowSamples = rate < 10 ? slowSamples + 1 : 0;
        if (slowSamples === 2) pauseSlowScene();
        sample = now;
        frames = 0;
      }
    }
    if (playing && !signal.aborted) frame = requestAnimationFrame(tick);
  }
  function sync(onScreen, play, inDialog) {
    const switched = expanded !== inDialog;
    if (!switched && visible === onScreen && playing === (onScreen && play)) return;
    expanded = inDialog;
    if (switched) overModel = false;
    visible = onScreen;
    playing = visible && play;
    cancelAnimationFrame(frame);
    fps.textContent = '';
    resetPointer();
    if (!visible || signal.aborted) return;
    size(switched);
    previous = sample = performance.now();
    frames = slowSamples = 0;
    if (playing && !signal.aborted) frame = requestAnimationFrame(tick);
  }
  function size(force = false) {
    if (!visible || signal.aborted) return;
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    const budget = width < 680 ? 230400 : 460800;
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(budget / (width * height)));
    // In WebKit a second allocation can leave the painted canvas blank. Keep
    // the first buffer there and adapt the projection to the new CSS size.
    const keepBuffer = pixels.value && navigator.vendor === 'Apple Computer, Inc.';
    const w = keepBuffer ? canvas.width : Math.floor(width * scale);
    const h = keepBuffer ? canvas.height : Math.floor(height * scale);
    if (!force && canvas.width === w && canvas.height === h && aspect.value === width / height) return;
    if (expanded) {
      stage.style.transform = '';
      if (!chip && poster.naturalWidth) {
        try {
          chip = processor(poster, grain);
          scene.add(chip);
        } catch {
          return fallback();
        }
      }
    }
    if (chip) chip.visible = expanded;
    if (!keepBuffer) renderer.setSize(w, h, false);
    pixels.value = h;
    camera.aspect = aspect.value = width / height;
    const center = stage.parentElement.getBoundingClientRect().top + height / 2;
    const controls = inspect.parentElement.getBoundingClientRect();
    const gap = Math.min(center - request.getBoundingClientRect().bottom, controls.top - center);
    const reach = Math.min(height * .21, Math.max(22, gap - 3));
    inspect.style.setProperty('--model-bottom', `${controls.bottom - center - reach}px`);
    inspect.style.setProperty('--model-height', `${2 * reach}px`);
    fitY = request.offsetHeight ? Math.max(.12, Math.min(.36, 1.51 * gap / height)) : .22;
    fitX = 2 * controls.width / height;
    camera.zoom = Math.max(1, camera.aspect / 1.8);
    camera.updateProjectionMatrix();
    draw();
  }
  poster.addEventListener('load', () => { if (expanded && !chip) size(true); }, { signal });
  slider.addEventListener('input', () => { if (!playing) draw(); }, { signal });
  inspect.addEventListener('click', () => {
    setParts(!inspecting);
    // Assemble always returns to the completed model, even from a paused scan.
    const cycle = time.value % 6;
    if (!inspecting && (cycle < 3.2 || cycle > 4.4)) time.value += 3.2 - cycle;
    if (!playing) {
      separation = Number(inspecting);
      draw();
    }
  }, { signal });
  inspect.addEventListener('pointerenter', e => { overModel = e.pointerType !== 'touch'; }, { signal });
  inspect.addEventListener('pointerleave', () => { overModel = false; }, { signal });
  inspect.addEventListener('focus', () => { if (inspect.matches(':focus-visible')) overModel = true; }, { signal });
  inspect.addEventListener('blur', () => { overModel = false; }, { signal });
  inspect.hidden = false;
  function resetPointer() { targetX = targetY = 0; }
  function follow(event) {
    if (!playing || event.buttons || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    targetX = 2 * (event.clientX - rect.left) / rect.width - 1;
    targetY = 2 * (event.clientY - rect.top) / rect.height - 1;
  }
  for (const surface of [hero, stage.parentElement]) {
    surface.addEventListener('pointermove', follow, { signal, passive: true });
    surface.addEventListener('pointerleave', resetPointer, { signal });
  }
  window.addEventListener('blur', resetPointer, { signal });
  stage.append(canvas);
  resize.observe(stage);
  ready(2);
  return sync;
}
