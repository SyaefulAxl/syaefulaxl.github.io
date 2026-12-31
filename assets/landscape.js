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

// Sample each drawing once. Equal particle counts let the GPU carry the same
// points from the incoming chat through the classifier to the selected result.
function automation(uniforms, compact) {
  const count = compact ? 3900 : 6800;
  const mask = document.createElement('canvas');
  mask.width = 200;
  mask.height = 120;
  const ctx = mask.getContext('2d', { willReadFrequently: true });
  ctx.lineJoin = ctx.lineCap = 'round';
  const geometry = new THREE.BufferGeometry();
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.sin(i * 47.231 + Math.sin(i * 9.413) * 71);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const edge = '#555', ink = '#aaa', done = '#fff';
  function line(path, width = 5, tone = edge, solid = false) {
    const shape = new Path2D(path);
    if (solid) {
      ctx.fillStyle = '#000';
      ctx.fill(shape);
    }
    ctx.strokeStyle = tone;
    ctx.lineWidth = width;
    ctx.stroke(shape);
  }
  function store(name) {
    const { data } = ctx.getImageData(0, 0, 200, 120);
    const points = [];
    for (let y = 1; y < 120; y += 2) {
      for (let x = 1; x < 200; x += 2) {
        const i = 4 * (200 * y + x);
        const tone = Math.round(data[i] / 85);
        // Thin the dark backing on small screens so all bright strokes fit.
        if (data[i + 3] >= 128 && (tone || !compact || (x + y) % 4)) points.push([x, y, tone]);
      }
    }
    const target = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const [x, y, tone] = points[i % points.length];
      const z = i < points.length ? .08 + .04 * tone : -.13 + .08 * seeds[i * 3];
      target.set([(x - 100) / 60, (60 - y) / 60, z, tone], i * 4);
    }
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(target, 4));
    ctx.clearRect(0, 0, 200, 120);
  }
  line('M48 12H152Q178 12 178 38V67Q178 92 152 92H88L53 111V92H48Q22 92 22 67V38Q22 12 48 12Z', 6, edge, true);
  line('M64 52h1m35 0h1m35 0h1', 19, ink);
  store('message');

  for (let i = 0; i < 5; i++) {
    const y = 28 + 16 * i, x = 60 + 20 * i;
    const bend = (i - 2) * 8;
    line(`M39 ${y}h-9l-10 ${bend}h-9M161 ${y}h9l10 ${bend}h9M${x} 13V4M${x} 107v9`, 4);
    line(`M10 ${y + bend}h1M189 ${y + bend}h1`, 7, ink);
  }
  line('M54 13H146Q161 13 161 28V92Q161 107 146 107H54Q39 107 39 92V28Q39 13 54 13Z', 5, edge, true);
  line('M60 83L80 37H86L105 83M68 68H97M121 37H140M131 37V83M121 83H140', 10, ink);
  store('classifier');

  line('M21 15H179Q187 15 187 23V46A14 14 0 0 0 187 74V97Q187 105 179 105H21Q13 105 13 97V74A14 14 0 0 0 13 46V23Q13 15 21 15Z', 5, edge, true);
  line('M108 24v8m0 12v9m0 13v9m0 12v9', 3);
  line('M41 42H57M49 42V78M41 78H57M69 42H94M81 42V78', 8, ink);
  line('M124 60l12 13 24-29', 9, done);
  store('ticket');

  line('M50 15H150Q162 15 162 27V98Q162 110 150 110H50Q38 110 38 98V27Q38 15 50 15Z', 5, edge, true);
  line('M79 7H121V24H79Z', 5, ink, true);
  line('M89 47h51M89 69h39M89 91h46', 6, ink);
  line('M56 46l6 6 12-13M56 68l6 6 12-13M56 90l6 6 12-13', 5, done);
  store('checklist');

  line('M30 11H144L170 37V108H30Z', 5, edge, true);
  line('M144 11V37H170M50 30H94M50 43H79', 5, ink);
  line('M57 89V74M85 89V59M113 89V68M141 89V50', 15, done);
  store('report');

  const model = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 message, classifier, ticket, checklist, report;
      uniform float time, cycle, demo, aspect, heading, pitch, unit, pixels, hover, mouseX, mouseY, burst;
      varying vec3 color;
      mat2 turn(float angle) {
        float c = cos(angle), s = sin(angle);
        return mat2(c,s,-s,c);
      }
      void main() {
        vec4 chat = message;
        if (chat.w > 1.5) chat.y += .13 * max(0., sin(time*7. - floor(chat.x*1.66+.5)*1.6));
        vec4 result = demo < .5 ? ticket : demo < 1.5 ? checklist : report;
        if (result.w > 2.5) {
          float delay = demo > .5 && demo < 1.5 ? -result.y : result.x;
          float show = smoothstep(4.65, 5.22, cycle-delay*.31);
          result.y = mix(demo > 1.5 ? -.57 : result.y-.19, result.y, show);
          result.w *= show;
        }
        float t = cycle - .13*position.x - .1*message.x;
        float read = smoothstep(1.66,2.52,t);
        float route = smoothstep(4.02,4.91,t);
        float reset = smoothstep(6.34,6.96,t);
        vec4 point = mix(mix(mix(chat, classifier, read),result,route),chat,reset);
        float fly = sin((read+route+reset)*3.14159);
        vec3 p = point.xyz + position * (abs(fly)*.45 + burst*.74);
        p.xz = turn(.29*sin(time*1.6) - heading*.36 + fly*.7) * p.xz;
        p.yz = turn(.11*cos(time*1.22) + pitch*.24) * p.yz;
        p.y += .045*sin(time*2.);
        vec2 d = p.xy - vec2(mouseX,mouseY);
        float wave = hover * exp(-dot(d,d)*4.);
        float ripple = sin(length(d)*14.-time*6.);
        p.xy += d * wave * (.38 + .17*ripple);
        p.z += wave * (.26 + .14*ripple);
        float depth = 1.-p.z*.15;
        gl_Position = vec4(p.x/aspect*unit, p.y*unit, 0., depth);
        float sweep = exp(-abs(p.x + p.y*.36 - (mod(time,2.4)-1.2)*1.65)*5.);
        float power = point.z > 0. ? 1. : .24;
        vec3 base = point.w < .5 ? vec3(.18,.117,.062) : point.w < 1.5 ? vec3(1.,.52,.13) :
                    point.w < 2.5 ? vec3(1.,.91,.68) : vec3(.25,1.,.71);
        color = base * power * (.83+.16*position.y+.56*sweep+.17*hover);
        color += vec3(1.,.64,.18) * wave * (.55+.43*ripple);
        gl_PointSize = clamp(pixels*unit*(point.w < .5 ? .015 : .023)/depth, 1.45, 8.);
      }`,
    fragmentShader: `
      varying vec3 color;
      void main() {
        float r = length(gl_PointCoord-.5);
        gl_FragColor = vec4(color, 1.-smoothstep(.17,.5,r));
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
      uniform float time, aspect, heading, pitch, cycle, unit;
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
        float sweep = (cycle - 3.1) * .31;
        float flare = exp(-abs(p.x - .35*p.y - sweep)*23.) * exp(-dot(p,p)*19.);
        vec2 local = screen * vec2(aspect, 1.) / max(.01,unit);
        vec2 shade = local * vec2(.44,.64);
        float shadow = .96 * (1.-smoothstep(.35,1.6,dot(shade,shade)));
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
      uniform float time, cycle, heading, pitch, pixels;
      varying float intensity;
      void main() {
        float index = position.x, seed = position.y, tail = position.z;
        vec3 p;
        float radius;
        if (index < 144.) {
          float side = mod(index, 2.) * 2. - 1.;
          float lane = (mod(floor(index*.5),9.) - 4.) * .037;
          float t = time - tail*.13;
          float u = fract(index*.137 + t*(.34 + seed*.065));
          float burst = side < 0. ? 1.7 : 5.1;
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

export function start(stage, signal, fallback, pauseSlowScene, ready, advance) {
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
  const next = document.getElementById('next-demo');
  const request = document.querySelector('.signal.request');
  const time = { value: 0 }, aspect = { value: 1 }, heading = { value: 0 };
  const pitch = { value: 0 }, pixels = { value: 0 };
  const cycle = { value: 0 }, demo = { value: 0 }, unit = { value: 0 };
  const mouseX = { value: 0 }, mouseY = { value: 0 }, hover = { value: 0 }, burst = { value: 0 };
  const uniforms = { time, aspect, heading, pitch, pixels, cycle, demo, unit, mouseX, mouseY, hover, burst };
  const { clouds, grain } = textures();
  const resize = new ResizeObserver(entries => size(entries.some(entry => entry.target !== stage)));
  let frame = 0, previous = 0, frames = 0, sample = 0;
  let visible = false, playing = false, slowSamples = 0;
  let expanded = false, chip;
  let overModel = false;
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
    ring.style.strokeDashoffset = check.style.strokeDashoffset = '';
  }, { once: true });
  canvas.addEventListener('webglcontextlost', fallback, { signal });
  renderer.debug.onShaderError = () => { throw new Error('Automation shader failed'); };
  const key = new THREE.DirectionalLight(0xffe6cf, .65);
  key.position.set(-3, 7, 2);
  scene.add(atmosphere(clouds, uniforms), key, new THREE.HemisphereLight(0xfffaff, 0x7a808a, 3.35));
  ready(1);
  scene.add(signals(uniforms), automation(uniforms, stage.clientWidth < 680));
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
    const t = cycle.value;
    const step = t < 2.1 ? 'request' : t < 4.5 ? 'process' : 'task';
    if (stage.dataset.step !== step) stage.dataset.step = step;
    ring.style.strokeDashoffset = Math.max(0, .9 - t / 5);
    check.style.strokeDashoffset = 1 - ramp((t - 4.5) / .52);
    request.style.transform = `translateX(${-12 * (1 - ramp(t / .55) + ramp((t - 6.9) / .3))}px)`;
    task.style.transform = `translateY(${-6 * Math.sin(ramp((t - 4.5) / .6) * Math.PI)}px)`;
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
      time.value += dt;
      cycle.value += dt;
      if (cycle.value >= 7.2) {
        cycle.value -= 7.2;
        demo.value = advance();
      }
      burst.value *= 1 - ease;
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
  function sync(onScreen, play, inDialog, example) {
    const switched = expanded !== inDialog;
    if (example !== demo.value) {
      demo.value = example;
      cycle.value = play ? 0 : 5.8;
      burst.value = play ? 1 : 0;
      if (!play) hover.value = 0;
      if (visible && onScreen && !switched && playing === play) return draw();
    } else if (!switched && visible === onScreen && playing === (onScreen && play)) return;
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
    if (!keepBuffer && (canvas.width !== w || canvas.height !== h || !pixels.value)) renderer.setSize(w, h, false);
    pixels.value = h;
    camera.aspect = aspect.value = width / height;
    const center = stage.parentElement.getBoundingClientRect().top + height / 2;
    const controls = next.parentElement.getBoundingClientRect();
    const gap = Math.min(center - request.getBoundingClientRect().bottom, controls.top - center);
    const reach = Math.min(height * .21, Math.max(22, gap - 3));
    next.style.setProperty('--model-bottom', `${controls.bottom - center - reach}px`);
    next.style.setProperty('--model-height', `${2 * reach}px`);
    const fitY = request.offsetHeight ? Math.max(.12, Math.min(.42, 1.68 * gap / height)) : .22;
    unit.value = Math.min(fitY, controls.width / (1.85 * height));
    camera.zoom = Math.max(1, camera.aspect / 1.8);
    camera.updateProjectionMatrix();
    draw();
  }
  poster.addEventListener('load', () => { if (expanded && !chip) size(true); }, { signal });
  slider.addEventListener('input', () => { if (!playing) draw(); }, { signal });
  next.addEventListener('pointermove', event => {
    if (!playing || event.pointerType === 'touch' || event.buttons || !unit.value) return;
    const rect = stage.getBoundingClientRect();
    const scale = 2 / (rect.height * unit.value);
    mouseX.value = (event.clientX - rect.left - rect.width / 2) * scale;
    mouseY.value = (rect.top + rect.height / 2 - event.clientY) * scale;
    overModel = true;
  }, { signal, passive: true });
  next.addEventListener('pointerleave', () => { overModel = false; }, { signal });
  next.addEventListener('focus', () => {
    if (playing && next.matches(':focus-visible')) {
      mouseX.value = mouseY.value = 0;
      hover.value = 1;
    }
  }, { signal });
  next.addEventListener('blur', () => { overModel = false; }, { signal });
  function resetPointer() { targetX = targetY = 0; overModel = false; }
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
  resize.observe(request);
  resize.observe(next.parentElement);
  ready(2);
  return sync;
}
