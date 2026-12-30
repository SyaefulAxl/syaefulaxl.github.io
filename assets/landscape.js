import * as THREE from './vendor/three-r188.min.js';

// One repeating noise field supplies both the rock texture and the cloud volume.
function textures() {
  const values = new Uint8Array(32 ** 3);
  let seed = 2026;
  for (let i = 0; i < values.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    values[i] = seed >>> 24;
  }
  const clouds = new THREE.Data3DTexture(values, 32, 32, 32);
  // Roughness uses the green channel, height uses red.
  const pixels = new Uint8Array(128 * 64 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = values[i];
    pixels[i + 1] = 145 + values[i] * .42;
    pixels[i + 3] = 255;
  }
  const rock = new THREE.DataTexture(pixels, 128, 64);
  rock.repeat.set(16, 14);
  clouds.format = THREE.RedFormat;
  clouds.wrapR = THREE.RepeatWrapping;
  for (const texture of [rock, clouds]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
  }
  return { clouds, rock };
}

function terrain(rock) {
  const geometry = new THREE.PlaneGeometry(58, 42, 232, 176);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, -12);
  const vertices = geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    const d = Math.max(0, 7 - vertices.getZ(i));
    const bend = Math.sin(Math.log(1 + d) * 5.8 + .9) * (.65 + .064 * d);
    const side = Math.max(0, Math.abs(x - bend) - .46);
    const slope = Math.min(1, side / (2.1 + d * .21));
    let height = .4;
    let u = x * .33 + Math.sin(d * .46);
    let v = d * .41 + Math.cos(x * .35);
    for (let octave = 0; octave < 6; octave++) {
      const ridge = 1 - Math.abs(Math.sin(u) * .63 + Math.cos(v) * .37);
      height += ridge * ridge * 2.45 * .52 ** octave;
      [u, v] = [1.68 * u + 1.21 * v, 1.68 * v - 1.21 * u];
    }
    vertices.setY(i, -.15 + slope ** 1.4 * height * (.85 + d * .018));
  }
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: 0x413c36, roughness: .96, roughnessMap: rock, bumpMap: rock, bumpScale: .09
  }));
}

function sky(clouds, time, aspect, heading) {
  const material = new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: { clouds: { value: clouds }, time, aspect, heading },
    vertexShader: `
      varying vec2 screen;
      void main() {
        screen = position.xy;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: `
      uniform highp sampler3D clouds;
      uniform float time, aspect, heading;
      varying vec2 screen;
      void main() {
        vec3 ray = normalize(vec3(screen.x * .445 * aspect - heading * .13, screen.y * .445 - .10, -1.));
        vec3 sun = normalize(vec3(.08, .069, -1.));
        float mu = max(dot(ray, sun), 0.);
        // Rayleigh and forward Mie scattering near the horizon.
        float air = exp(-max(ray.y, 0.) * 7.4);
        float phase = .75 * (1. + mu * mu);
        float g = .87;
        float mie = (1. - g*g) / pow(1. + g*g - 2.*g*mu, 1.5);
        vec3 haze = vec3(.89,.46,.21);
        vec3 color = mix(vec3(.016,.032,.061) * phase, haze, air);
        color += vec3(1.,.53,.18) * mie * .011 * (.25 + air);
        if (ray.y > .005) {
          float light = 1.;
          vec3 mist = vec3(0.);
          // Integrate a shallow 3D cloud layer with eight samples per sky pixel.
          for (int i = 0; i < 8; i++) {
            vec3 p = ray * (3. + float(i) * 2.5);
            vec3 uv = p * vec3(.021,.057,.02) + vec3(time*.0019,0.,0.);
            float n = texture(clouds, uv).r * .7 + texture(clouds, uv*2.6).r * .3;
            float layer = max(0., 1. - abs(p.y - 1.82) * .73);
            float density = smoothstep(.39,.84,n) * layer * .49;
            vec3 tint = mix(vec3(.094,.097,.115), vec3(1.,.67,.36), clamp(air + .13*mie - n*.43,0.,1.));
            mist += tint * density * light;
            light *= 1. - density;
          }
          color = color * light + mist;
        }
        color += vec3(1.,1.,.91) * smoothstep(.99986,.99995,mu);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  plane.renderOrder = -1;
  return plane;
}

function traffic(time) {
  const geometry = new THREE.BufferGeometry();
  const seeds = [];
  // Each particle has six fading exposure samples along its motion on the GPU.
  for (let i = 0; i < 320; i++) {
    for (let j = 0; j < 6; j++) seeds.push(i / 320, Math.sin(i * 17.1), j / 6);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float time;
      varying float intensity;
      void main() {
        float lane = position.y;
        float d = 2. + 34. * fract(position.x + (time - position.z*.16) * (.055 + lane*.006));
        float bend = sin(log(1. + d)*5.8 + .9) * (.65 + .064*d);
        vec3 p = vec3(bend + lane*.23, .05 + .07*sin(position.x*84.), 7. - d);
        vec4 view = modelViewMatrix * vec4(p,1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(74. / -view.z, 2., 20.);
        intensity = (1. - position.z) * (1. - smoothstep(13.,36.,d));
      }`,
    fragmentShader: `
      varying float intensity;
      void main() {
        float r = length(gl_PointCoord - .5);
        float glow = (1. - smoothstep(.0,.5,r)) * .24 + (1. - smoothstep(.03,.21,r)) * .76;
        gl_FragColor = vec4(1., .55, .12, intensity * glow);
      }`
  });
  const particles = new THREE.Points(geometry, material);
  particles.frustumCulled = false;
  return particles;
}

export function start(stage, signal, fallback, ready) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { powerPreference: 'low-power', antialias: false, alpha: false });
  if (!context) return fallback();
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 80);
  const slider = document.getElementById('viewpoint');
  const motion = document.getElementById('motion');
  const fps = document.getElementById('fps');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const time = { value: 0 }, aspect = { value: 1 }, heading = { value: 0 };
  const { clouds, rock } = textures();
  const resize = new ResizeObserver(size);
  let frame = 0, previous = 0, frames = 0, sample = 0;
  let paused = reduced.matches;
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    scene.children.forEach(object => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
    rock.dispose();
    clouds.dispose();
    renderer.dispose();
    if (!context.isContextLost()) renderer.forceContextLoss();
    canvas.remove();
  }, { once: true });
  canvas.addEventListener('webglcontextlost', fallback, { signal });
  renderer.debug.onShaderError = () => { throw new Error('Landscape shader failed'); };
  scene.fog = new THREE.FogExp2(0xf5b980, .038);
  const sunlight = new THREE.DirectionalLight(0xffca88, 3.6);
  sunlight.position.set(4, 5, -12);
  scene.add(sky(clouds, time, aspect, heading), terrain(rock), sunlight, new THREE.HemisphereLight(0xb6cce7, 0x402b24, 1.1));
  ready(1);
  scene.add(traffic(time));

  function draw() {
    if (signal.aborted || document.hidden || !stage.closest('dialog').open) return;
    const x = slider.valueAsNumber / 100 + .11 * Math.sin(time.value * .25);
    heading.value = x;
    camera.position.set(x * 2.15, 3.12, 7);
    camera.lookAt(0, 1.45, -9);
    try {
      renderer.render(scene, camera);
    } catch {
      fallback();
    }
  }
  function tick(now) {
    if (paused || document.hidden || signal.aborted || !stage.closest('dialog').open) return;
    const elapsed = now - previous;
    if (elapsed >= 1000 / 30 - .1) {
      previous = now;
      time.value += Math.min(100, elapsed) / 1000;
      draw();
      frames++;
      if (now - sample >= 1000) {
        fps.textContent = `${Math.round(1000 * frames / (now - sample))} fps`;
        sample = now;
        frames = 0;
      }
    }
    if (!signal.aborted) frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    motion.textContent = paused ? 'Play' : 'Pause';
    fps.textContent = '';
    if (document.hidden || signal.aborted) return;
    previous = sample = performance.now();
    frames = 0;
    if (!paused) frame = requestAnimationFrame(tick);
  }
  function size() {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height || signal.aborted) return;
    const budget = width < 680 ? 230400 : 460800;
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(budget / (width * height)));
    const w = Math.floor(width * scale), h = Math.floor(height * scale);
    if (canvas.width === w && canvas.height === h && aspect.value === width / height) return;
    renderer.setSize(w, h, false);
    camera.aspect = aspect.value = width / height;
    camera.updateProjectionMatrix();
    draw();
  }
  slider.value = '0';
  slider.addEventListener('input', () => { if (paused) draw(); }, { signal });
  let origin;
  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId);
    origin = event.clientX + slider.valueAsNumber * canvas.clientWidth / 200;
  }, { signal });
  canvas.addEventListener('pointermove', event => {
    if (!canvas.hasPointerCapture(event.pointerId)) return;
    slider.value = (origin - event.clientX) * 200 / canvas.clientWidth;
    if (paused) draw();
  }, { signal });
  motion.addEventListener('click', () => { paused = !paused; sync(); }, { signal });
  reduced.addEventListener('change', () => { if (reduced.matches) { paused = true; sync(); } }, { signal });
  document.addEventListener('visibilitychange', () => {
    sync();
    if (paused) draw();
  }, { signal });
  stage.append(canvas);
  size();
  if (signal.aborted) return;
  resize.observe(stage);
  ready(2);
  sync();
}
