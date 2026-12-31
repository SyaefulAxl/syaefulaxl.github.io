const retry = new URL(import.meta.url).searchParams.get('retry');
const THREE = await import('./vendor/three-r188.min.js' + (retry ? `?retry=${retry}` : ''));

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

function sky(clouds, time, aspect, heading, pitch, crop) {
  const material = new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: { clouds: { value: clouds }, time, aspect, heading, pitch, crop },
    vertexShader: `
      varying vec2 screen;
      void main() {
        screen = position.xy;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: `
      uniform highp sampler3D clouds;
      uniform float time, aspect, heading, pitch;
      uniform vec4 crop;
      varying vec2 screen;
      void main() {
        // The hero already has a sun and mountains. Only add moving light and mist.
        if (crop.z > 0.) {
          vec2 uv = crop.xy + (.5 + screen * vec2(.5,-.5)) * crop.zw;
          vec2 sun = (uv - vec2(.746,.367)) * vec2(1.778,1.);
          float glow = exp(-dot(sun,sun)*14.);
          float mist = 0.;
          if (glow > .01) {
            vec3 ray = vec3(sun * vec2(.42,.9), 1.);
            for (int i = 0; i < 5; i++) {
              vec3 p = ray * (.55 + float(i)*.27);
              p.xy += vec2(time*.010 - heading*.014, pitch*.008);
              mist += smoothstep(.34,.8,texture(clouds,p).r)*.2;
            }
          }
          float bank = exp(-pow(abs(sun.y - .13)*12.,2.));
          gl_FragColor = vec4(vec3(1.,.80,.65) * glow * mist * (.12 + .24*bank) * smoothstep(0.,1.,time), 1.);
          return;
        }
        vec3 ray = normalize(vec3(screen.x * .445 * aspect - heading * .13, screen.y * .445 - .10 - pitch*.045, -1.));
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

function traffic(time, crop) {
  const geometry = new THREE.BufferGeometry();
  const seeds = [];
  // Each particle has six fading exposure samples along its motion on the GPU.
  for (let i = 0; i < 320; i++) {
    for (let j = 0; j < 6; j++) seeds.push(i / 320, Math.sin(i * 17.1), j / 6);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { time, crop }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float time;
      uniform vec4 crop;
      varying float intensity;
      // Control points from the light trails in the original 2560 × 1440 artwork.
      const vec2 road[15] = vec2[15](
        vec2(.737,.586), vec2(.760,.594), vec2(.749,.608), vec2(.699,.627), vec2(.690,.645),
        vec2(.724,.660), vec2(.793,.674), vec2(.821,.691), vec2(.810,.710), vec2(.760,.738),
        vec2(.728,.774), vec2(.753,.815), vec2(.867,.866), vec2(.930,.924), vec2(.869,1.06)
      );
      vec2 onRoad(float t) {
        int i = int(t);
        float f = fract(t);
        vec2 a = road[i], b = road[i+1];
        vec2 s = .5*(b - road[max(0,i-1)]), e = .5*(road[i+2] - a);
        return mix(a,b,smoothstep(0.,1.,f)) + f*(1.-f)*mix(s,-e,f);
      }
      void main() {
        float lane = position.y;
        if (crop.z > 0.) {
          float u = fract(position.x * 16. + (time - position.z*.22) * (.052 + lane*.008));
          vec2 p = onRoad(u*12.35) + vec2(lane*.003, lane*.0018)*u;
          vec2 screen = (p - crop.xy)/crop.zw;
          gl_Position = vec4(screen * vec2(2.,-2.) + vec2(-1.,1.), 0., 1.);
          gl_PointSize = 4. + u*u*10.;
          intensity = (1. - position.z) * smoothstep(0.,.12,u) * (1. - smoothstep(.93,1.,u)) * smoothstep(0.,1.,time);
          return;
        }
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

export function start(stage, signal, fallback, pauseSlowScene, ready) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { powerPreference: 'low-power', antialias: false, alpha: false });
  if (!context) return fallback();
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, .1, 80);
  const slider = document.getElementById('viewpoint');
  const fps = document.getElementById('fps');
  const hero = document.getElementById('bandung');
  const poster = stage.querySelector('img');
  const time = { value: 0 }, aspect = { value: 1 }, heading = { value: 0 };
  const pitch = { value: 0 }, crop = { value: new Float32Array(4) };
  const { clouds, rock } = textures();
  const resize = new ResizeObserver(() => size());
  let frame = 0, previous = 0, frames = 0, sample = 0;
  let visible = false, playing = false, slowSamples = 0;
  let expanded = false, hills;
  let targetX = 0, targetY = 0, panX = 0, panY = 0;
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
    stage.style.transform = '';
  }, { once: true });
  canvas.addEventListener('webglcontextlost', fallback, { signal });
  renderer.debug.onShaderError = () => { throw new Error('Landscape shader failed'); };
  scene.fog = new THREE.FogExp2(0xf5b980, .038);
  const sunlight = new THREE.DirectionalLight(0xffca88, 3.6);
  sunlight.position.set(4, 5, -12);
  scene.add(sky(clouds, time, aspect, heading, pitch, crop), sunlight, new THREE.HemisphereLight(0xb6cce7, 0x402b24, 1.1));
  ready(1);
  const lights = traffic(time, crop);
  scene.add(lights);

  function draw() {
    if (!visible || signal.aborted || document.hidden) return;
    const x = .14 * Math.sin(time.value * .32) - panX * .86 + (expanded ? slider.valueAsNumber / 100 : 0);
    const y = .10 * Math.sin(time.value * .38) - panY * .88;
    heading.value = x;
    pitch.value = y;
    if (expanded) {
      camera.position.set(x * 2.15, 3.12 + y * .42, 7);
      camera.lookAt(0, 1.45 - y * .3, -9);
    } else {
      // Ease in from the still frame. The near road moves farther than the skyline.
      const t = Math.min(1, time.value / 1.25);
      const ease = t * t * (3 - 2 * t);
      const zoom = 1 + .045 * ease;
      const shear = x * aspect.value * .01 * ease;
      stage.style.transform = `translate3d(${x * 1.7 * ease}%,${y * 1.8 * ease}%,0) matrix(${zoom},0,${shear},${zoom},0,0)`;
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
      if (!hills) {
        hills = terrain(rock);
        scene.add(hills);
      }
      stage.style.transform = '';
      crop.value.fill(0);
    } else {
      // Invert object-fit: cover, including the mobile crop of the same source image.
      const mobile = matchMedia('(max-width: 680px)').matches;
      const [left, top, iw, ih] = mobile ? [1296, 64, 1200, 1320] : [0, 0, 2560, 1440];
      const zoom = Math.max(width / iw, height / ih);
      const [x, y] = getComputedStyle(poster).objectPosition.split(' ').map(parseFloat);
      crop.value.set([
        (left + (iw - width / zoom) * x / 100) / 2560,
        (top + (ih - height / zoom) * y / 100) / 1440,
        width / zoom / 2560, height / zoom / 1440
      ]);
    }
    if (hills) hills.visible = expanded;
    // Use 20 of the 320 lights in the hero, each with six exposure samples.
    lights.geometry.setDrawRange(0, expanded ? Infinity : 20 * 6);
    renderer.setSize(w, h, false);
    camera.aspect = aspect.value = width / height;
    camera.updateProjectionMatrix();
    draw();
  }
  slider.addEventListener('input', () => { if (!playing) draw(); }, { signal });
  function resetPointer() { targetX = targetY = 0; }
  function follow(event) {
    if (!playing || event.buttons || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    targetX = 2 * (event.clientX - rect.left) / rect.width - 1;
    targetY = 2 * (event.clientY - rect.top) / rect.height - 1;
  }
  // The hero receives hover over both the artwork and its links. Touch can scroll freely.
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
