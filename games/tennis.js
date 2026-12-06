import { THREE, box, clamp, contestants, crowd, figure, lifts, mix, pose, power, sphere, stage, twistInput } from './_stage.js';
import { courtTexture, surface } from './_look.js';

const howTo = [
  'Swing at the return circle. Early sends left and late sends right.',
  'Make a tiny fake swing to wind up without hitting.',
  'Swing upward to send a high lob.',
  'Twist through your swing to curve a spin shot.',
  'Swing softly to drop the ball near the net.',
  'First to three points wins.',
];

export default {
  id: 'tennis', title: 'Tennis', minPlayers: 1, maxPlayers: 2, howTo,
  create(ctx) {
    const roster = contestants(ctx.players);
    const game = stage(ctx, { roster, sky: '#a9dfef', target: [0, .65, -.4], camera: [3.55, 5.65, 10.15], statusSide: 'right' });
    const { scene } = game;
    const twist = twistInput(game);
    box(scene, '#91ca8f', [75, .3, 75], [0, -.22, 0]);
    box(scene, '#287f9b', [8.5, .09, 13], [0, -.042, 0]);
    surface(scene, courtTexture(), 8.5, 13);
    crowd(scene, { z: -7.5, width: 14 });
    for (const x of [-4, 4]) box(scene, '#193b56', [.11, 1.25, .12], [x, .62, 0]);
    const net = box(scene, '#c2ebed', [8, .93, .035], [0, .53, 0]);
    net.material.transparent = true;
    net.material.opacity = .59;
    box(scene, '#fff8d1', [8, .07, .08], [0, 1.01, 0]);
    for (let i = -18; i <= 18; i++) box(scene, '#e1f6f3', [.022, .9, .045], [i * .22, .54, 0]);
    const z = [4.85, -4.85];
    const figures = roster.map((player, i) => {
      const character = figure(scene, player.color, 0, z[i]);
      character.group.scale.setScalar(1.1);
      character.group.rotation.y = i ? 0 : Math.PI;
      const racket = new THREE.Mesh(new THREE.TorusGeometry(.27, .048, 9, 26), new THREE.MeshStandardMaterial({ color: '#f8f486' }));
      racket.position.set(0, -.58, 0);
      character.arm.add(racket);
      box(character.arm, '#233e54', [.09, .29, .09], [0, -.4, 0]);
      return character;
    });
    const ball = sphere(scene, '#edfa59', .17, [0, 1.15, 0]);
    const zone = new THREE.Mesh(new THREE.RingGeometry(.52, .62, 36), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: '#fff89a' }));
    zone.rotation.x = -Math.PI / 2;
    scene.add(zone);
    game.watch(ball, ...figures.map((character) => character.group));
    const scores = [0, 0];
    const swingTime = [0, 0];
    let receiver = 0, targetX = 0, targetZ = z[0], age = 0, duration = 1.3, arc = 1.7, curve = 0;
    let cpuTiming = 0, cpuMiss = false, windowSize = .23, celebrate = -1, shot = '';
    let rally = 0, phase = 'pause', pause = .9, from = new THREE.Vector3(0, 1.15, z[1]);
    let missedEarly = false;
    let previousBall = new THREE.Vector3(0, 1.15, z[1]);

    function rows() {
      roster.forEach((_, i) => game.row(i, scores[i], 'First to 3', i === receiver && phase === 'rally'));
    }
    function send(to, x, speed, start, kind = '', spin = 0) {
      receiver = to;
      targetX = x;
      targetZ = kind === 'DROP SHOT!' ? z[to] * .36 : z[to];
      from = start.clone();
      previousBall.copy(start);
      age = 0;
      missedEarly = false;
      duration = clamp(1.42 - speed * .42 - rally * .018, .78, 1.48);
      arc = 1.55 + (1 - speed) * .4;
      curve = kind === 'SPIN SHOT!' ? spin * 3.1 : 0;
      shot = kind;
      windowSize = .23;
      if (kind === 'LOB!') {
        duration += .36;
        arc = 4.5;
      } else if (kind === 'DROP SHOT!') {
        duration = .86;
        arc = .9;
        windowSize = .165;
      }
      cpuTiming = duration + (Math.random() - .5) * windowSize * 1.15;
      cpuMiss = Math.random() < .15 + Math.min(.33, rally * .045 + Math.abs(x) * .04);
      phase = 'rally';
      rows();
    }

    function point(winner) {
      celebrate = winner;
      scores[winner]++;
      receiver = ctx.players.length === 1 ? 0 : 1 - winner;
      phase = 'pause';
      pause = 1.25;
      game.say(roster[winner].name + ' scores', scores[winner] === 3 ? 'Match point won' : 'Next serve coming up');
      game.cue('cheer', roster[winner], 55);
      game.impact(ball.position, roster[winner].color, true, 'POINT!');
      if (rally > 1 || scores[winner] === 3) game.replay();
      rows();
    }

    function swing(index, strength, rising = false, spin = 0) {
      if (phase !== 'rally' || swingTime[index] > .12) return;
      if (strength < .2) {
        swingTime[index] = .43;
        game.cue('whoosh');
        if (receiver >= ctx.players.length) cpuTiming -= .21;
        return;
      }
      if (index !== receiver) return;
      swingTime[index] = .43;
      game.cue('swing');
      const error = age - duration;
      if (Math.abs(error) > windowSize) {
        missedEarly = error < 0;
        return;
      }
      const side = clamp(error / windowSize, -1, 1);
      const x = side * 2.8;
      rally++;
      const kind = rising ? 'LOB!' : Math.abs(spin) > .35 ? 'SPIN SHOT!' : strength <= .38 ? 'DROP SHOT!' : '';
      const clean = Math.abs(error) < .08 && strength > .65;
      game.cue('hit', roster[index], clean ? 65 : 35);
      game.impact(ball.position, roster[index].color, clean, kind || (clean ? 'CLEAN HIT!' : ''));
      if (clean) game.replay();
      send(1 - index, x, strength, ball.position, kind, spin);
    }

    game.on('swing', (event) => {
      const index = ctx.players.findIndex((player) => player.id === event.playerId);
      if (index >= 0) swing(index, power(event), lifts(event), twist.take(event.playerId));
    });
    game.say('Get ready', 'Swing as the ball reaches your side');
    rows();
    return {
      update(dt) {
        dt = clamp(dt, 0, .05);
        twist.step(dt);
        if (phase === 'pause' && (pause -= dt) <= 0) {
          if (scores.includes(3)) {
            phase = 'done';
            game.finish(scores);
            return;
          }
          rally = 0;
          game.cue('countdown');
          send(receiver, 0, 0, new THREE.Vector3(0, 1.18, z[1 - receiver]));
        }
        if (phase === 'rally') {
          age += dt * game.speed();
          const t = clamp(age / duration, 0, 1.21);
          const landing = .78 + .42 * Math.sin(t * Math.PI) ** 2;
          ball.position.set(mix(from.x, targetX, t) + Math.sin(Math.min(t, 1) * Math.PI) * curve,
            mix(from.y, landing, Math.min(1, t)) + arc * Math.max(0, Math.sin(t * Math.PI)), mix(from.z, targetZ, t));
          previousBall.copy(ball.position);
          const hot = Math.abs(age - duration) <= windowSize;
          zone.position.set(targetX, .03, targetZ);
          zone.material.color.set(hot ? '#f7ff54' : '#f9f6d4');
          zone.scale.setScalar(hot ? 1.24 : 1);
          const isCpu = receiver >= ctx.players.length;
          game.say(hot && !isCpu ? roster[receiver].name + ' · SWING NOW' :
            missedEarly ? 'Too early · Wait for the circle' : roster[receiver].name + ' to return',
            shot ? shot.replace('!', '') + ' · Watch the return circle' : 'Early sends left · Late sends right');
          if (isCpu && !cpuMiss && age >= cpuTiming && age <= duration + windowSize) swing(receiver, .42 + Math.random() * .35);
          else if (age > duration + windowSize) point(1 - receiver);
        }
        zone.visible = phase === 'rally';
        figures.forEach((character, i) => {
          const target = i === receiver ? targetX + (i ? -.58 : .58) : 0;
          character.group.position.x = mix(character.group.position.x, target, 1 - Math.exp(-dt * 6));
          character.group.position.z = mix(character.group.position.z, phase === 'rally' && i === receiver ? targetZ : z[i], 1 - Math.exp(-dt * 5));
          swingTime[i] = Math.max(0, swingTime[i] - dt);
          character.group.position.y = 0;
          if (phase === 'pause' && celebrate >= 0) pose(character, 1 - pause / 1.25, i === celebrate ? 'cheer' : 'fall');
          else {
            character.group.rotation.z *= Math.exp(-dt * 8);
            pose(character, 1 - swingTime[i] / .43);
          }
        });
        game.camera([3.55 + previousBall.x * .29, 5.65, 10.15],
          [previousBall.x * .33, .65, -.4 + Math.max(0, previousBall.z) * .12]);
        game.draw(dt);
      },
      destroy: game.destroy,
    };
  },
};
