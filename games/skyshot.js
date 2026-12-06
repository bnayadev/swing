import { THREE, clamp, mesh, sphere, stage } from './_stage.js';

const roundTime = 60;
const waveTime = 12;
const yawRange = 38;
const pitchRange = 30;
const cameraDistance = 13;
const worldHeight = 2 * cameraDistance * Math.tan(22 * Math.PI / 180);
const goldColor = '#ffbf35';
const directions = ['up', 'down', 'left', 'right'];
const targetTypes = [
  { id: 'balloon', points: 10, width: .044, height: .059, speed: 1, color: '#f35d79' },
  { id: 'clay', points: 15, width: .051, height: .031, speed: 1.24, color: '#f78542' },
  { id: 'saucer', points: 25, width: .046, height: .031, speed: 1.45, color: '#6869d8' },
];

const howTo = [
  'Point at the center and press B to recenter.',
  'Point the phone to aim and press A to shoot.',
  'Gold targets score double. Consecutive hits build a combo.',
  'Score the most in 60 seconds.',
];
const css = `
  .sky-reticle { position:absolute; left:50%; top:50%; display:grid; justify-items:center;
    transform:translate(-50%,-50%); color:var(--team); pointer-events:none; }
  .sky-ring { width:30px; height:30px; border:3px solid currentColor; border-radius:50%; position:relative;
    box-shadow:0 0 0 1px white, inset 0 0 0 1px white; transform:scale(var(--kick,1));
    transition:transform 100ms ease-out; }
  .sky-ring::before,.sky-ring::after { content:""; position:absolute; inset:50% auto auto 50%;
    transform:translate(-50%,-50%); background:currentColor; border:1px solid #fff; }
  .sky-ring::before { width:37px; height:4px; }
  .sky-ring::after { height:37px; width:4px; }
  .sky-tag { position:absolute; top:calc(100% + 6px); padding:2px 6px; border-radius:4px;
    background:#153744; color:#fffef1; font-size:11px; font-weight:800; white-space:nowrap; }
  .sky-hit { position:absolute; left:50%; top:50%; border:3px solid #fff57e; border-radius:50%;
    width:56px; height:56px; transform:translate(-50%,-50%); opacity:0; }
  @media(prefers-reduced-motion:reduce) { .sky-ring { transition:none; transform:none; } }
`;

function angleDelta(angle, center) {
  return ((angle - center) % 360 + 540) % 360 - 180;
}

function model(parent, type, gold) {
  const group = new THREE.Group();
  const color = gold ? goldColor : type.color;
  parent.add(group);
  if (type.id === 'balloon') {
    const balloon = sphere(group, color, 1, [0, 0, 0]);
    balloon.scale.set(.83, 1, .63);
    mesh(new THREE.ConeGeometry(.15, .25, 10), color, 0, -1.01, 0, group);
    const tail = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -1.11, 0), new THREE.Vector3(-.08, -1.36, 0), new THREE.Vector3(.09, -1.66, 0),
    ]), 12, .025, 5), '#fff6cf', 0, 0, 0, group);
    tail.castShadow = false;
    sphere(group, gold ? '#fff7a8' : '#ff9baa', .17, [-.36, .43, .48]);
  } else if (type.id === 'clay') {
    const disc = mesh(new THREE.CylinderGeometry(.94, 1, .27, 32), color, 0, 0, 0, group);
    disc.rotation.x = 1.21;
    const lip = mesh(new THREE.TorusGeometry(.7, .043, 10, 32), gold ? '#fff8a1' : '#ffcc82', 0, 0, .13, group);
    lip.rotation.x = -.36;
  } else {
    const hull = sphere(group, color, 1, [0, -.1, 0]);
    hull.scale.set(1, .32, .61);
    const dome = sphere(group, gold ? '#fff7b1' : '#91f4e5', .48, [0, .15, 0]);
    dome.scale.set(1, .91, .84);
    for (const x of [-.56, 0, .56]) sphere(group, '#fffaad', .075, [x, -.12, .49]);
  }
  return group;
}

export default {
  id: 'skyshot', title: 'Sky Shot', minPlayers: 1, maxPlayers: 4, howTo,
  create(ctx) {
    const game = stage(ctx, { sky: '#87daf2', target: [0, 0, 0], camera: [0, 0, cameraDistance] });
    const { hud, scene } = game;
    const style = document.createElement('style');
    style.textContent = css;
    hud.append(style);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const players = new Map(ctx.players.map((player, i) => {
      const reticle = document.createElement('div');
      reticle.className = 'sky-reticle';
      reticle.style.setProperty('--team', player.color);
      reticle.innerHTML = '<span class="sky-ring"></span><span class="sky-tag"></span><span class="sky-hit"></span>';
      reticle.children[1].textContent = player.name;
      reticle.setAttribute('aria-hidden', 'true');
      hud.append(reticle);
      const x = [.42, .57, .48, .63][i], y = [.5, .55, .63, .44][i];
      return [player.id, {
        player, i, reticle, x, y, aimX: x, aimY: y, sample: null, center: null,
        keys: new Set(), heldA: false, recoil: 0, spark: 0, score: 0, streak: 0, message: '', feedback: 0,
      }];
    }));
    const scenery = new THREE.Group();
    scene.add(scenery);
    for (const [x, y, scale] of [[-.88, .43, 1.25], [-.48, -.45, .8], [.16, .37, .68], [.72, -.58, 1.2], [1.05, .13, .9]]) {
      const cloud = new THREE.Group();
      cloud.userData = { x, y };
      cloud.scale.setScalar(scale);
      scenery.add(cloud);
      for (const [ox, oy, r] of [[-.68, -.06, .57], [-.17, .22, .72], [.44, .08, .62], [.94, -.13, .42]]) {
        sphere(cloud, '#f8fded', r, [ox, oy, 0]);
      }
    }
    const poolRoot = new THREE.Group();
    poolRoot.visible = false;
    scene.add(poolRoot);
    const templates = targetTypes.map((type) => [model(poolRoot, type, false), model(poolRoot, type, true)]);
    const active = [];
    let aspect = 1.5, visibleHeight = worldHeight, marginX = .026, marginY = .036, bottomMargin = .055;
    let elapsed = 0, wave = 1, nextSpawn = .1, spawned = 0, lastSecond = 60, done = false;

    function world(x, y) {
      return new THREE.Vector3((x - .5) * visibleHeight * aspect, (.5 - y) * visibleHeight, 0);
    }
    function multiplier(player) {
      return player.streak >= 6 ? 3 : player.streak >= 3 ? 2 : 1;
    }
    function rows() {
      for (const player of players.values()) {
        game.row(player.i, player.score, player.feedback > 0 ? player.message :
          (player.streak ? player.streak + ' streak  ×' + multiplier(player) : '×1'));
      }
    }
    function showRound() {
      const hint = elapsed < 7
        ? 'Point at the center and press B'
        : 'A to shoot · B to recenter · Gold ×2';
      game.say('Wave ' + wave + ' · ' + Math.ceil(roundTime - elapsed) + 's', hint);
    }
    function center(player) {
      player.center = player.sample;
      player.aimX = player.x = .5;
      player.aimY = player.y = .5;
      positionReticle(player);
    }
    function positionReticle(player) {
      player.reticle.style.left = player.x * 100 + '%';
      player.reticle.style.top = player.y * 100 + '%';
    }
    function placeTarget(target) {
      target.object.position.copy(world(target.x, target.y));
      target.object.rotation.z = Math.sin(target.age * 4 + target.lane) * .13;
      target.object.scale.set(visibleHeight * target.type.width, visibleHeight * target.type.height, .5);
    }
    function spawn() {
      const index = spawned++ % targetTypes.length;
      const type = targetTypes[index];
      const gold = spawned % 6 === 0 || (spawned > 3 && Math.random() < .1);
      const direction = spawned % 2 ? 1 : -1;
      const lane = spawned % 4;
      const baseY = .3 + lane * .118 + (Math.random() - .5) * .076;
      const object = templates[index][Number(gold)].clone();
      scene.add(object);
      const target = { type, gold, direction, lane, baseY, y: baseY, x: direction > 0 ? -.075 : 1.075, age: 0, object };
      active.push(target);
      placeTarget(target);
    }
    function removeTarget(index) {
      scene.remove(active[index].object);
      active.splice(index, 1);
    }
    function shoot(player) {
      game.cue('click');
      player.recoil = .12;
      player.reticle.style.setProperty('--kick', '1.33');
      let hit = -1, nearest = 1;
      for (const [index, target] of active.entries()) {
        if (target.x < 0 || target.x > 1) continue;
        const dx = (player.x - target.x) / (target.type.width / aspect);
        const dy = (player.y - target.y) / target.type.height;
        const distance = dx * dx + dy * dy;
        if (distance < nearest) {
          hit = index;
          nearest = distance;
        }
      }
      if (hit < 0) {
        player.streak = 0;
        player.message = 'Miss';
      } else {
        const target = active[hit];
        player.streak++;
        const bonus = multiplier(player);
        const earned = target.type.points * (target.gold ? 2 : 1) * bonus;
        player.score += earned;
        player.message = '+' + earned + (bonus > 1 ? '  ×' + bonus : target.gold ? '  GOLD' : '');
        player.spark = .24;
        game.cue('hit', player.player, target.gold ? 75 : 36);
        game.impact(target.object.position, target.gold ? goldColor : player.player.color, target.gold);
        removeTarget(hit);
      }
      player.feedback = .72;
      rows();
    }

    game.on('motion', ({ playerId, alpha, beta }) => {
      const player = players.get(playerId);
      if (!player || !Number.isFinite(alpha) || !Number.isFinite(beta)) return;
      player.sample = { alpha, beta };
      player.center ??= player.sample;
      const yaw = angleDelta(alpha, player.center.alpha);
      const pitch = angleDelta(beta, player.center.beta);
      player.aimX = .5 - yaw / (2 * yawRange);
      player.aimY = .5 - pitch / (2 * pitchRange);
    });
    game.on('button', ({ playerId, button, pressed }) => {
      const player = players.get(playerId);
      if (!player || done) return;
      if (button === 'B' && pressed) {
        center(player);
        game.cue('click');
      } else if (button === 'A') {
        if (pressed && !player.heldA) shoot(player);
        player.heldA = pressed;
      } else if (directions.includes(button)) {
        if (pressed) player.keys.add(button);
        else player.keys.delete(button);
      }
    });

    for (const player of players.values()) positionReticle(player);
    rows();
    showRound();
    return {
      update(dt) {
        if (done || !Number.isFinite(dt) || dt < 0) return;
        elapsed = Math.min(roundTime, elapsed + dt);
        if (roundTime - elapsed < 1e-8) {
          done = true;
          const scores = [...players.values()].map((player) => player.score);
          const best = Math.max(...scores);
          const leaders = ctx.players.filter((_, i) => scores[i] === best);
          game.say(leaders.length === 1 ? leaders[0].name + ' wins' : 'Draw');
          game.finish(scores);
          return;
        }
        dt = Math.min(dt, .05);
        const w = ctx.root.clientWidth, h = ctx.root.clientHeight;
        if (w && h) {
          aspect = w / h;
          visibleHeight = worldHeight * Math.max(1, 1.3 / aspect);
          marginX = clamp(22 / w, .026, .25);
          marginY = clamp(22 / h, .036, .25);
          bottomMargin = clamp(48 / h, .055, .3);
        }
        const nextWave = 1 + Math.floor(elapsed / waveTime);
        if (nextWave !== wave) {
          wave = nextWave;
          game.cue('countdown');
        }
        const remaining = Math.ceil(roundTime - elapsed);
        if (remaining !== lastSecond) {
          lastSecond = remaining;
          showRound();
        }
        if (elapsed >= nextSpawn) {
          spawn();
          nextSpawn = elapsed + Math.max(.42, .94 - wave * .09 - (ctx.players.length - 1) * .06);
        }
        for (let i = active.length - 1; i >= 0; i--) {
          const target = active[i];
          const step = dt * game.speed();
          target.age += step;
          target.x += target.direction * target.type.speed * (.16 + wave * .039) * step;
          target.y = target.baseY + Math.sin(target.age * 3.6 + target.lane) * .036;
          if (target.x < -.09 || target.x > 1.09) removeTarget(i);
          else placeTarget(target);
        }
        const blend = 1 - Math.exp(-dt * 18);
        let changed = false;
        for (const player of players.values()) {
          const axis = (positive, negative) => Number(player.keys.has(positive)) - Number(player.keys.has(negative));
          player.aimX = clamp(player.aimX + axis('right', 'left') * dt * .72, marginX, 1 - marginX);
          player.aimY = clamp(player.aimY + axis('down', 'up') * dt * .86, marginY, 1 - bottomMargin);
          player.x += (player.aimX - player.x) * blend;
          player.y += (player.aimY - player.y) * blend;
          player.x = clamp(player.x, marginX, 1 - marginX);
          player.y = clamp(player.y, marginY, 1 - bottomMargin);
          positionReticle(player);
          if (player.recoil > 0 && (player.recoil -= dt) <= 0) player.reticle.style.setProperty('--kick', '1');
          if (player.spark > 0) player.spark = Math.max(0, player.spark - dt);
          player.reticle.children[2].style.opacity = reduced.matches ? '0' : String(player.spark / .24);
          if (player.feedback > 0 && (player.feedback -= dt) <= 0) changed = true;
        }
        if (changed) rows();
        scenery.children.forEach((cloud, i) => {
          const position = cloud.userData;
          cloud.position.set((position.x + i * .025) * worldHeight * aspect * .59 - elapsed * .033,
            position.y * worldHeight * 1.16, -4 - i * .25);
        });
        game.draw(dt);
      },
      destroy: game.destroy,
    };
  },
};
