import * as THREE from 'three';

export { THREE };
export const clamp = (n, low = 0, high = 1) => Math.max(low, Math.min(high, n));
export const power = (event) => clamp(Number(event.speed) || 0);
export const mix = (start, end, t) => start + (end - start) * t;
export const cpu = { name: 'CPU', color: '#ef784e' };
export const contestants = (players) => [players[0], players[1] || cpu];
export const angleDelta = (angle, center) => ((angle - center) % 360 + 540) % 360 - 180;
export const lifts = (event) => Number(event.direction?.y) > .48;

export function twistInput(game) {
  const samples = new Map();
  game.on('motion', ({ playerId, gamma }) => {
    if (!Number.isFinite(gamma)) return;
    const sample = samples.get(playerId);
    if (!sample) { samples.set(playerId, { gamma, twist: 0 }); return; }
    const delta = ((gamma - sample.gamma) % 180 + 270) % 180 - 90;
    sample.twist = clamp(sample.twist + delta, -65, 65);
    sample.gamma = gamma;
  });
  return {
    step(dt) { for (const sample of samples.values()) sample.twist *= Math.exp(-dt * 5); },
    take(id) {
      const sample = samples.get(id);
      if (!sample) return 0;
      const twist = clamp(sample.twist / 39, -1, 1);
      samples.delete(id);
      return twist;
    },
  };
}

const css = `
  :host { position:relative; width:100%; height:100%; display:block; overflow:hidden; background:#b8e8e9; color:#142e36; font-family:system-ui,sans-serif; }
  * { box-sizing:border-box; }
  .view, canvas { position:absolute; inset:0; width:100%; height:100%; display:block; }
  .overlay { position:absolute; inset:0; display:flex; flex-direction:column; justify-content:space-between; align-items:center; padding:clamp(10px,3vw,38px); pointer-events:none; }
  .top { width:min(100%, 840px); display:flex; flex-direction:column; gap:6px; }
  .top[data-many] { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); }
  .row { --team:#266a80; display:grid; grid-template-columns:minmax(60px,1fr) 2fr auto; gap:10px; align-items:center; padding:7px 12px; border-radius:12px; background:#fffef2; border-inline-start:6px solid var(--team); box-shadow:0 3px 0 #21405228; font-weight:800; font-size:clamp(12px,1.6vw,18px); }
  .row[data-active=true] { background:#fdffc7; }
  .name { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .detail { text-align:center; font-variant-numeric:tabular-nums; white-space:pre; }
  .value { min-width:2ch; text-align:right; }
  progress { display:block; width:100%; height:12px; accent-color:var(--team); }
  .bottom { text-align:center; display:grid; justify-items:center; gap:5px; max-width:100%; }
  .message { color:#fffef2; background:#17343c; border-radius:13px; padding:8px 14px; font-weight:850; font-size:clamp(13px,2.2vw,24px); }
  .hint { color:#17343c; background:#fffef2; border-radius:10px; padding:5px 11px; font-size:clamp(11px,1.4vw,15px); font-weight:700; }
  .moment { position:absolute; inset:39% 0 auto; text-align:center; font-size:clamp(44px,11vw,170px); line-height:.9; font-weight:1000; font-style:italic; letter-spacing:-.065em; color:#feff92; -webkit-text-stroke:2px #17343c; text-shadow:0 6px #17343c; }
  .moment:empty, .hint:empty { display:none; }
  .replay-label { position:absolute; bottom:clamp(10px,3vw,38px); left:clamp(10px,3vw,38px);
    padding:5px 9px; border-radius:0 7px 0 0; background:#17343c; color:#fffef2;
    font-size:11px; font-weight:850; letter-spacing:.08em; }
  .moment.pop { animation:pop .32s cubic-bezier(.15,.85,.25,1.25); }
  @keyframes pop { from { transform:scale(.55) rotate(-5deg); opacity:.2; } to { transform:scale(1); opacity:1; } }
  @media(prefers-reduced-motion:reduce) { .moment.pop { animation:none; } }
`;

export function mesh(geometry, color, x, y, z, parent) {
  const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color }));
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

export const box = (parent, color, size, position) =>
  mesh(new THREE.BoxGeometry(...size), color, ...position, parent);
export const sphere = (parent, color, radius, position) =>
  mesh(new THREE.SphereGeometry(radius, 24, 16), color, ...position, parent);

export function figure(parent, color, x, z) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  parent.add(group);
  const torso = mesh(new THREE.CapsuleGeometry(.38, .46, 7, 24), color, 0, 1.04, 0, group);
  const head = new THREE.Group();
  head.position.y = 1.78;
  group.add(head);
  const face = sphere(head, color, .38, [0, 0, 0]);
  face.scale.set(1.12, .95, .97);
  const visor = sphere(head, '#fff0cd', .32, [0, -.055, .207]);
  visor.scale.set(1, .68, .59);
  for (const side of [-1, 1]) {
    const eye = sphere(head, '#1b3440', .046, [side * .104, -.055, .376]);
    eye.scale.y = 1.32;
    sphere(head, '#fffef4', .013, [side * .104 + .012, -.04, .417]);
    sphere(head, '#f1a97d', .042, [side * .216, -.122, .347]);
  }
  const badge = sphere(group, '#ffedb8', .09, [0, 1.15, .379]);
  badge.scale.z = .21;
  const feet = [-1, 1].map((side) => {
    const foot = sphere(group, '#223b49', .19, [side * .21, .205, .04]);
    foot.scale.set(1.02, 1.23, 1.34);
    return foot;
  });
  const arm = new THREE.Group();
  arm.position.set(.48, 1.36, 0);
  group.add(arm);
  mesh(new THREE.CapsuleGeometry(.13, .24, 6, 16), color, 0, -.14, 0, arm);
  sphere(arm, '#fff0cd', .125, [0, -.325, .042]);
  const other = sphere(group, color, .18, [-.48, 1.08, 0]);
  return { group, torso, head, arm, other, feet };
}

export function pose(character, time, action = 'idle', amount = 1, baseY = 0) {
  const pulse = Math.sin(Math.PI * clamp(time)) * amount;
  character.head.rotation.z = action === 'cheer' ? Math.sin(time * Math.PI * 5) * .18 : .05 * amount;
  character.arm.rotation.x = -.28 - (action === 'cheer' ? 2.55 : 2.25) * pulse;
  character.other.position.y = 1.08 + (action === 'cheer' ? .72 : .13) * pulse;
  if (action === 'cheer') character.group.position.y = baseY + .34 * pulse;
  if (action === 'fall') character.group.rotation.z = -.55 * pulse;
}

export function crowd(parent, { x = 0, y = 0, z = -9, width = 15, rotation = 0 } = {}) {
  const stand = new THREE.Group();
  stand.position.set(x, y, z);
  stand.rotation.y = rotation;
  parent.add(stand);
  const seats = 20, tiers = 3, palette = ['#f4b458', '#ee806b', '#76bdad', '#637eaa', '#edcc91', '#8982b2'];
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(.15, 10, 7), new THREE.MeshStandardMaterial(), seats * tiers);
  const shirts = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.18, .21, 3, 7), new THREE.MeshStandardMaterial(), seats * tiers);
  const mannequin = new THREE.Object3D();
  const color = new THREE.Color();
  for (let row = 0; row < tiers; row++) {
    box(stand, row % 2 ? '#5d8993' : '#507e8f', [width, .21, .63], [0, row * .38, -row * .64]);
    for (let seat = 0; seat < seats; seat++) {
      const index = row * seats + seat;
      const shift = (seat - (seats - 1) / 2) * width / seats + .08 * Math.sin(index * 5);
      mannequin.position.set(shift, .26 + row * .38, -row * .64);
      mannequin.updateMatrix();
      shirts.setMatrixAt(index, mannequin.matrix);
      shirts.setColorAt(index, color.set(palette[(seat * 5 + row * 3) % palette.length]));
      mannequin.position.y += .28 + .035 * Math.sin(index * 3);
      mannequin.updateMatrix();
      heads.setMatrixAt(index, mannequin.matrix);
      heads.setColorAt(index, color.set(seat % 3 ? '#f2c89c' : '#bb8067'));
    }
  }
  stand.add(heads, shirts);
  return stand;
}

export function stage(ctx, { sky, target, camera: initialCamera, roster = ctx.players }) {
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = '<style>' + css + '</style><div class="view"></div><div class="overlay"><div class="top"></div><div class="moment" aria-hidden="true"></div><div class="bottom"><div class="message" role="status"></div><div class="hint"></div></div><div class="replay-label" hidden>½ SPEED REPLAY</div></div>';
  const find = (selector) => shadow.querySelector(selector);
  const view = find('.view');
  const message = find('.message');
  const hint = find('.hint');
  const headline = find('.moment');
  const replayLabel = find('.replay-label');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  view.append(renderer.domElement);
  ctx.root.append(host);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(sky);
  scene.fog = new THREE.Fog(sky, 25, 72);
  scene.add(new THREE.HemisphereLight(0xffefd0, 0x83a6b9, 1.85));
  const sun = new THREE.DirectionalLight(0xffdfaa, 2.65);
  sun.position.set(-6, 13, 7);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, far: 44 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = .035;
  sun.shadow.radius = 3.3;
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(44, 1, .05, 100);
  const focus = new THREE.Vector3(...target);
  const eye = new THREE.Vector3(...initialCamera);
  camera.position.copy(eye);
  const cameraGoal = eye.clone();
  const focusGoal = focus.clone();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const cleanup = [];
  const particleGeometry = new THREE.IcosahedronGeometry(.085, 0);
  const particles = [];
  const rows = roster.map((player) => {
    const row = document.createElement('div');
    row.className = 'row';
    row.style.setProperty('--team', player.color);
    row.innerHTML = '<span class="name"></span><span class="detail"></span><span class="value"></span>';
    row.children[0].textContent = player.name;
    find('.top').append(row);
    return row;
  });
  if (roster.length > 2) find('.top').dataset.many = '';
  let width = 0, height = 0, shake = 0, slow = 0, popTime = 0, dead = false, ended = false;
  const watched = new Set();
  const history = [];
  const replayCamera = camera.clone();
  let captureTimer = 0, replayDelay = 0, clip = [], playback = 0;

  function snapshot(object) {
    return { position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.clone(), visible: object.visible };
  }
  function apply(object, values) {
    object.position.copy(values.position);
    object.quaternion.copy(values.quaternion);
    object.scale.copy(values.scale);
    object.visible = values.visible;
  }
  function renderReplay(dt) {
    if (reduced.matches || width < 260) {
      replayLabel.hidden = true;
      return;
    }
    captureTimer += dt;
    if (captureTimer >= .05) {
      captureTimer %= .05;
      history.push({ poses: new Map([...watched].map((object) => [object, snapshot(object)])), eye: camera.position.clone(), focus: focus.clone() });
      if (history.length > 18) history.shift();
    }
    if (replayDelay > 0 && (replayDelay -= dt) <= 0 && history.length > 3) {
      clip = history.slice(-13);
      playback = 0;
    }
    if (!clip.length) return;
    playback += dt * .5;
    const cursor = playback / .05;
    const frame = clip[Math.floor(cursor)];
    if (!frame) {
      clip = [];
      replayLabel.hidden = true;
      return;
    }
    const next = clip[Math.floor(cursor) + 1] || frame;
    const fraction = cursor % 1;
    const cached = new Map();
    for (const object of new Set([...watched, ...frame.poses.keys()])) {
      cached.set(object, { pose: snapshot(object), parent: object.parent });
      if (!frame.poses.has(object)) { object.visible = false; continue; }
      if (!object.parent) scene.add(object);
      const values = frame.poses.get(object);
      apply(object, values);
      const later = next.poses.get(object);
      if (later) {
        object.position.lerp(later.position, fraction);
        object.quaternion.slerp(later.quaternion, fraction);
        object.scale.lerp(later.scale, fraction);
      }
    }
    const size = Math.floor(Math.min(width * .27, height * .55));
    const inset = Math.floor(Math.max(10, Math.min(width * .03, 38)));
    const tall = Math.floor(size * .62);
    replayCamera.aspect = size / tall;
    replayCamera.updateProjectionMatrix();
    replayCamera.position.copy(frame.eye).lerp(next.eye, fraction);
    replayCamera.lookAt(frame.focus.clone().lerp(next.focus, fraction));
    renderer.setViewport(inset, inset, size, tall);
    renderer.setScissor(inset, inset, size, tall);
    renderer.setScissorTest(true);
    renderer.render(scene, replayCamera);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    for (const [object, saved] of cached) {
      apply(object, saved.pose);
      if (!saved.parent) object.removeFromParent();
    }
    replayLabel.hidden = false;
  }

  function removeParticle(index) {
    const { object } = particles[index];
    scene.remove(object);
    object.material.dispose();
    particles.splice(index, 1);
  }

  return {
    scene,
    hud: find('.overlay'),
    watch(...roots) {
      const objects = [];
      for (const root of roots) root.traverse((object) => {
        if (object === root || object.isGroup) { watched.add(object); objects.push(object); }
      });
      return () => { for (const object of objects) watched.delete(object); };
    },
    replay() {
      if (!reduced.matches) replayDelay = .22;
    },
    on(event, fn) {
      const off = ctx.input.on(event, (data) => {
        if (!dead && !ended) fn(data);
      });
      if (typeof off === 'function') cleanup.push(off);
    },
    say(text, help = '') {
      if (message.textContent !== text) message.textContent = text;
      if (hint.textContent !== help) hint.textContent = help;
    },
    row(index, value, detail = '', active = false) {
      const row = rows[index];
      const [, center, number] = row.children;
      row.dataset.active = active;
      if (typeof detail === 'number') {
        if (!center.firstElementChild) {
          const bar = document.createElement('progress');
          bar.max = 100;
          bar.setAttribute('aria-label', roster[index].name + ' health');
          center.replaceChildren(bar);
        }
        center.firstElementChild.value = detail;
      } else if (center.textContent !== detail) center.textContent = detail;
      if (number.textContent !== String(value)) number.textContent = value;
    },
    cue(name, player, ms = 0) {
      ctx.sfx.play(name);
      if (ms && ctx.players.includes(player)) ctx.vibrate(player.id, ms);
    },
    impact(position, color, big = false, text = '') {
      shake = Math.max(shake, big ? .34 : .14);
      if (big) slow = .46;
      if (!reduced.matches) {
        for (let i = 0; i < (big ? 25 : 10); i++) {
          if (particles.length >= 70) removeParticle(0);
          const object = new THREE.Mesh(particleGeometry, new THREE.MeshBasicMaterial({ color: i % 3 ? color : 0xffffc9 }));
          object.position.copy(position);
          scene.add(object);
          particles.push({ object, x: (Math.random() - .5) * 8, y: 1.5 + Math.random() * 4, z: (Math.random() - .5) * 8, life: .4 + Math.random() * .4 });
        }
      }
      if (text) {
        headline.textContent = text;
        headline.classList.remove('pop');
        void headline.offsetWidth;
        headline.classList.add('pop');
        popTime = 1;
      }
    },
    camera(eyeTarget, lookTarget = target) {
      cameraGoal.set(...eyeTarget);
      focusGoal.set(...lookTarget);
    },
    speed() {
      return slow > 0 && !reduced.matches ? .45 : 1;
    },
    draw(dt) {
      if (dead) return;
      shake = Math.max(0, shake - dt);
      slow = Math.max(0, slow - dt);
      if (popTime > 0 && (popTime -= dt) <= 0) headline.textContent = '';
      for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];
        particle.life -= dt;
        if (particle.life <= 0) { removeParticle(i); continue; }
        particle.y -= 9 * dt;
        particle.object.position.x += particle.x * dt;
        particle.object.position.y += particle.y * dt;
        particle.object.position.z += particle.z * dt;
        particle.object.scale.setScalar(Math.min(1, particle.life * 4));
      }
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      if (w !== width || h !== height) {
        width = w;
        height = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      const blend = reduced.matches ? 1 : 1 - Math.exp(-dt * 5);
      eye.lerp(cameraGoal, blend);
      focus.lerp(focusGoal, blend);
      camera.position.copy(eye);
      // Give narrow displays the same horizontal framing as a laptop.
      if (camera.aspect < 1.3) camera.position.addScaledVector(eye.clone().sub(focus), 1.3 / camera.aspect - 1);
      if (!reduced.matches && shake > 0) {
        camera.position.x += (Math.random() - .5) * shake;
        camera.position.y += (Math.random() - .5) * shake;
      }
      camera.lookAt(focus);
      renderer.render(scene, camera);
      renderReplay(dt);
    },
    finish(values, winner = undefined) {
      if (dead || ended) return;
      ended = true;
      const scores = Object.fromEntries(ctx.players.map((player, index) => [player.id, values[index]]));
      if (winner === undefined) {
        const best = Math.max(...values);
        winner = values.filter((value) => value === best).length === 1 ? roster[values.indexOf(best)] : null;
      }
      const humanWon = ctx.players.includes(winner);
      ctx.sfx.play(winner ? (humanWon ? 'win' : 'fail') : 'cheer');
      if (humanWon) ctx.vibrate(winner.id, 90);
      ctx.finish({ scores, winnerId: humanWon ? winner.id : null });
    },
    destroy() {
      if (dead) return;
      dead = true;
      for (const off of cleanup) off();
      const geometries = new Set([particleGeometry]);
      const materials = new Set();
      scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        if (object.material) for (const material of [].concat(object.material)) materials.add(material);
      });
      for (const geometry of geometries) geometry.dispose();
      const textures = new Set(scene.background?.isTexture ? [scene.background] : []);
      for (const material of materials) {
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
        material.dispose();
      }
      for (const texture of textures) texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      host.remove();
    },
  };
}

