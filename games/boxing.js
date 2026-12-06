import { THREE, box, clamp, contestants, crowd, figure, lifts, mesh, mix, pose, power, sphere, stage } from './_stage.js';
import { ringTexture, surface } from './_look.js';

const howTo = [
  'Swing to punch. Faster swings hit harder.',
  'Hold B to block incoming punches.',
  'Make a tiny swing to feint without dealing damage.',
  'Tilt left or right to dodge, then return upright to dodge again.',
  'Swing up for a harder uppercut that leaves you open.',
  'Win by knockout or have more health after 60 seconds.',
];

export default {
  id: 'boxing', title: 'Boxing', minPlayers: 1, maxPlayers: 2, howTo,
  create(ctx) {
    const roster = contestants(ctx.players);
    const game = stage(ctx, { roster, sky: '#b6daee', target: [0, 1.1, 0], camera: [5.4, 4.2, 7.1], compactCallouts: true });
    const { scene } = game;
    box(scene, '#80b9c7', [68, .3, 68], [0, -.65, 0]);
    box(scene, '#1f5776', [7.2, .45, 6.5], [0, -.23, 0]);
    surface(scene, ringTexture(), 6.9, 6.24, 0, .01);
    crowd(scene, { z: -4.6, y: -.25, width: 12 });
    function rope(x, y, z, length, alongZ, color) {
      const strand = mesh(new THREE.CylinderGeometry(.037, .037, length, 10), color, x, y, z, scene);
      if (alongZ) strand.rotation.x = Math.PI / 2;
      else strand.rotation.z = Math.PI / 2;
      if (z > 0 || x > 0) {
        strand.material.transparent = true;
        strand.material.opacity = .32;
        strand.material.depthWrite = false;
        strand.castShadow = false;
      }
    }
    for (const x of [-3.35, 3.35]) for (const z of [-3, 3]) {
      const post = mesh(new THREE.CapsuleGeometry(.12, 1.23, 5, 14), '#d86955', x, .715, z, scene);
      post.scale.z = .92;
    }
    for (const [i, y] of [.56, .87, 1.19].entries()) {
      const color = i === 1 ? '#f5dc86' : '#fff6da';
      for (const x of [-3.35, 3.35]) rope(x, y, 0, 6, true, color);
      for (const z of [-3, 3]) rope(0, y, z, 6.7, false, color);
    }
    const fighters = roster.map((player, i) => {
      const body = figure(scene, player.color, i ? .94 : -.94, 0);
      body.group.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
      sphere(body.arm, player.color, .255, [0, -.28, .19]).scale.z = 1.23;
      body.other.scale.setScalar(1.34);
      return { ...body, health: 100, block: false, windup: 0, animation: 0, cooldown: 0, stun: 0,
        down: false, attack: null, dodge: 0, dodgeSide: 0, dodgeGap: 0, tiltReady: true };
    });
    game.watch(...fighters.map((fighter) => fighter.group));
    let seconds = 60, start = 2, cpuClock = 1.25, finishDelay = 0;
    let phase = 'start', winner, lastCount = 0;

    function rows() {
      fighters.forEach((fighter, i) => game.row(i, Math.ceil(fighter.health), fighter.health, fighter.block));
    }
    function finish(result, text) {
      phase = 'end';
      winner = result;
      finishDelay = 1.55;
      game.say(result == null ? 'Draw' : roster[result].name + ' wins', text);
    }
    function dodge(index, side) {
      const fighter = fighters[index];
      if (phase !== 'fight' || fighter.stun > 0 || fighter.dodgeGap > 0 || fighter.attack?.upper) return;
      fighter.dodge = .34;
      fighter.dodgeGap = .62;
      fighter.dodgeSide = side;
      game.cue('whoosh');
    }
    function punch(index, strength, upper = false) {
      const fighter = fighters[index], defender = fighters[1 - index];
      if (phase !== 'fight' || fighter.cooldown > 0 || fighter.stun > 0 || defender.stun > 0 || fighter.block) return;
      const feint = strength < .2;
      upper = upper && !feint;
      fighter.attack = { strength, upper, feint, open: upper ? .87 : 0 };
      fighter.windup = upper ? .26 : .21;
      fighter.animation = .43;
      fighter.cooldown = upper ? .85 : feint ? .39 : .57;
      game.cue('swing');
      if (feint && index === 0 && ctx.players.length === 1) dodge(1, -1);
    }
    function land(index, attack) {
      const defender = fighters[1 - index];
      if (attack.feint || defender.stun > 0 || phase !== 'fight') return;
      if (defender.dodge > 0) {
        game.impact(defender.group.position.clone().add(new THREE.Vector3(0, 1.3, 0)), roster[1 - index].color, false, 'DODGED!');
        return;
      }
      const exposed = (defender.attack?.open ?? 0) > 0;
      const blocked = defender.block && !exposed;
      const damage = Math.round((5 + attack.strength * 16 + (attack.upper ? 9 : 0)) * (blocked ? .24 : exposed ? 1.36 : 1));
      defender.health = Math.max(0, defender.health - damage);
      const knockdown = !defender.down && defender.health > 0 && defender.health <= 26 && !blocked;
      const ko = defender.health === 0;
      game.cue('hit', roster[index], blocked ? 21 : 32);
      if (ctx.players[1 - index]) ctx.vibrate(roster[1 - index].id, blocked ? 22 : 45);
      const text = ko ? 'K.O.!' : knockdown ? 'KNOCKDOWN!' : blocked ? 'BLOCKED' : attack.upper ? 'UPPERCUT!' : exposed ? 'COUNTER!' : '';
      const big = knockdown || ko || (!blocked && attack.upper);
      game.impact(new THREE.Vector3(defender.group.position.x * .7, 1.4, 0), roster[index].color, big, text);
      if (big) game.replay();
      if (knockdown) {
        defender.down = true;
        defender.block = false;
        defender.attack = null;
        defender.stun = 1.65;
        game.cue('countdown');
      }
      if (ko) finish(index, 'Knockout');
      rows();
    }

    const indexFor = (id) => ctx.players.findIndex((player) => player.id === id);
    game.on('button', ({ playerId, button, pressed }) => {
      const index = indexFor(playerId);
      if (index < 0) return;
      const fighter = fighters[index];
      if (button === 'B') {
        fighter.block = pressed && fighter.health > 0 && fighter.stun <= 0 && !(fighter.attack?.open > 0);
        rows();
      } else if (pressed && (button === 'left' || button === 'right')) dodge(index, button === 'left' ? -1 : 1);
    });
    game.on('motion', ({ playerId, gamma }) => {
      const index = indexFor(playerId);
      if (index < 0 || !Number.isFinite(gamma)) return;
      const fighter = fighters[index];
      if (Math.abs(gamma) < 12) fighter.tiltReady = true;
      if (Math.abs(gamma) > 24 && fighter.tiltReady) {
        fighter.tiltReady = false;
        dodge(index, Math.sign(gamma));
      }
    });
    game.on('swing', (event) => {
      const index = indexFor(event.playerId);
      if (index >= 0) punch(index, power(event), lifts(event));
    });

    rows();
    game.say('Get ready');
    return {
      update(dt) {
        dt = clamp(dt, 0, .05);
        if (phase === 'start') {
          start -= dt;
          const count = Math.ceil(start);
          if (count > 0 && count !== lastCount) {
            game.cue('countdown');
            game.say('Round starts in ' + count);
            lastCount = count;
          }
          if (start <= 0) phase = 'fight';
        } else if (phase === 'fight') {
          seconds = Math.max(0, seconds - dt);
          if (ctx.players.length === 1) {
            cpuClock -= dt;
            fighters[1].block = cpuClock > .59 && cpuClock < .92 && fighters[1].stun <= 0 && !(fighters[1].attack?.open > 0);
            if (cpuClock <= 0) {
              punch(1, .16 + Math.random() * .61, Math.random() < .19);
              cpuClock = 1.24 + Math.random() * .67;
            }
            rows();
          }
          game.say(Math.ceil(seconds) + 's remaining', 'Swing to punch · Tilt to dodge · Hold B to block');
          if (seconds <= 0) {
            const [a, b] = fighters.map((fighter) => fighter.health);
            finish(a === b ? null : a > b ? 0 : 1, 'Time is up');
          }
        } else if (phase === 'end' && (finishDelay -= dt) <= 0) {
          phase = 'done';
          game.finish(fighters.map((fighter) => Math.ceil(fighter.health)), winner == null ? null : roster[winner]);
          return;
        }

        for (const [i, fighter] of fighters.entries()) {
          fighter.stun = Math.max(0, fighter.stun - dt);
          fighter.cooldown = Math.max(0, fighter.cooldown - dt);
          fighter.dodge = Math.max(0, fighter.dodge - dt);
          fighter.dodgeGap = Math.max(0, fighter.dodgeGap - dt);
          fighter.animation = Math.max(0, fighter.animation - dt * game.speed());
          if (fighter.attack) {
            fighter.attack.open -= dt;
            if (fighter.windup > 0 && (fighter.windup -= dt) <= 0) land(i, fighter.attack);
            if (fighter.attack && fighter.animation <= 0 && fighter.attack.open <= 0) fighter.attack = null;
          }
          const extension = Math.sin(fighter.animation / .43 * Math.PI);
          const lean = Math.sin(Math.PI * fighter.dodge / .34) * fighter.dodgeSide;
          const fall = fighter.health === 0 || fighter.stun > .24;
          fighter.group.rotation.z = mix(fighter.group.rotation.z, fall ? (i ? -1.36 : 1.36) : lean * .35, 1 - Math.exp(-dt * 10));
          fighter.group.position.y = mix(fighter.group.position.y, fall ? .35 : 0, 1 - Math.exp(-dt * 8));
          fighter.group.position.x = (i ? .94 : -.94) * (1 - extension * .2);
          fighter.group.position.z = lean * .8;
          fighter.arm.rotation.x = fighter.block ? -1.8 : -.65 - (fighter.attack?.upper ? 2.15 : 1.48) * extension;
          fighter.other.position.y = fighter.block ? 1.56 : 1.16;
          if (phase === 'end' && i === winner) pose(fighter, 1 - finishDelay / 1.55, 'cheer');
        }
        const close = fighters.some((fighter) => fighter.health === 0 || fighter.stun > .24);
        game.camera(close ? [4.8, 3.75, 6.1] : [5.4, 4.2, 7.1]);
        game.draw(dt);
      },
      destroy: game.destroy,
    };
  },
};
