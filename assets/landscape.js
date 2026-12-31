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
      uniform float time, aspect, heading, pitch;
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
        gl_FragColor = vec4(1., .77, .47, (air + .28*flare) * smoothstep(0.,.6,time));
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
  const context = canvas.getContext('webgl2', { powerPreference: 'low-power', antialias: false, alpha: true });
  if (!context) return fallback();
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 80);
  const slider = document.getElementById('viewpoint');
  const fps = document.getElementById('fps');
  const hero = document.getElementById('bandung');
  const poster = stage.querySelector('img');
  const ring = document.querySelector('.task circle');
  const check = document.querySelector('.task path');
  const time = { value: 0 }, aspect = { value: 1 }, heading = { value: 0 };
  const pitch = { value: 0 }, pixels = { value: 0 };
  const uniforms = { time, aspect, heading, pitch, pixels };
  const { clouds, grain } = textures();
  const resize = new ResizeObserver(() => size());
  let frame = 0, previous = 0, frames = 0, sample = 0;
  let visible = false, playing = false, slowSamples = 0;
  let expanded = false, chip;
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
    ring.style.strokeDashoffset = check.style.strokeDashoffset = '';
  }, { once: true });
  canvas.addEventListener('webglcontextlost', fallback, { signal });
  renderer.debug.onShaderError = () => { throw new Error('Automation shader failed'); };
  const key = new THREE.DirectionalLight(0xffe6cf, .65);
  key.position.set(-3, 7, 2);
  scene.add(atmosphere(clouds, uniforms), key, new THREE.HemisphereLight(0xfffaff, 0x7a808a, 3.35));
  ready(1);
  scene.add(signals(uniforms));

  function draw() {
    if (!visible || signal.aborted || document.hidden) return;
    const x = .14 * Math.sin(time.value * .32) - panX * .86 + (expanded ? slider.valueAsNumber / 100 : 0);
    const y = .10 * Math.sin(time.value * .38) - panY * .88;
    heading.value = x;
    pitch.value = y;
    const cycle = time.value % 6;
    const step = cycle < 2 ? 'request' : cycle < 3.5 ? 'process' : 'task';
    if (stage.dataset.step !== step) stage.dataset.step = step;
    ring.style.strokeDashoffset = Math.max(0, .9 - cycle / 3.8);
    check.style.strokeDashoffset = Math.min(1, Math.max(0, (3.9 - cycle) / .4));
    const angle = yaw + (expanded ? x * .18 : 0);
    const tilt = elevation + (expanded ? y * .12 : 0);
    const radius = distance * Math.cos(tilt);
    camera.position.set(radius * Math.sin(angle), distance * Math.sin(tilt), radius * Math.cos(angle));
    camera.lookAt(0, 0, 0);
    if (!expanded) {
      const t = Math.min(1, time.value / 1.25);
      const ease = t * t * (3 - 2 * t);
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
      time.value += dt;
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
    const w = Math.floor(width * scale), h = Math.floor(height * scale);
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
    renderer.setSize(w, h, false);
    pixels.value = h;
    camera.aspect = aspect.value = width / height;
    camera.zoom = Math.max(1, camera.aspect / 1.8);
    camera.updateProjectionMatrix();
    draw();
  }
  poster.addEventListener('load', () => { if (expanded && !chip) size(true); }, { signal });
  slider.addEventListener('input', () => { if (!playing) draw(); }, { signal });
  function resetPointer() { targetX = targetY = 0; }
  function follow(event) {
    if (!playing || event.buttons || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    targetX = 2 * (event.clientX - rect.left) / rect.width - 1;
    targetY = 2 * (event.clientY - rect.top) / rect.height - 1;
  }
  for (const surface of [hero, stage]) {
    surface.addEventListener('pointermove', follow, { signal, passive: true });
    surface.addEventListener('pointerleave', resetPointer, { signal });
  }
  window.addEventListener('blur', resetPointer, { signal });
  stage.append(canvas);
  resize.observe(stage);
  ready(2);
  return sync;
}
