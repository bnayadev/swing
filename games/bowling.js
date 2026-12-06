import { LanePhysics, pinMesh } from './_bowling-physics.js';
import { BowlingScore } from './_bowling-score.js';
import { THREE, box, clamp, mesh, power, sphere, stage } from './_stage.js';

const howTo = ['Move left or right with the D-pad to aim.', 'Swing to roll. Tilt or swing across to curve the ball.', 'Play three frames each. Highest score wins.'];

export default {
  id: 'bowling', title: 'Bowling', minPlayers: 1, maxPlayers: 4, howTo,
  create(ctx) {
    const { players } = ctx;
    const game = stage(ctx, { sky: '#96d9dd', target: [0, .35, -5.5], camera: [0, 2.8, 4.7] });
    const { scene } = game;
    const physics = new LanePhysics();
    const scores = players.map(() => new BowlingScore());
    const tilt = new Map();
    const wood = ['#e9b87f', '#f2ca94', '#e3ac75', '#f9d2a0', '#ecc08e'];
    box(scene, '#3d9a91', [65, .3, 65], [0, -.39, 0]);
    for (let i = 0; i < 15; i++) {
      box(scene, wood[i % wood.length], [.147, .14, 13.7], [(i - 7) * .148, -.071, -4.35]);
    }
    for (const side of [-1, 1]) {
      box(scene, '#38736d', [.31, .12, 13.7], [side * 1.26, -.095, -4.35]);
      box(scene, '#e5fbbe', [.11, .18, 13.7], [side * 1.47, -.105, -4.35]);
      for (let j = 0; j < 3; j++) {
        box(scene, '#5c7766', [.03, .008, .19], [side * (.19 + j * .2), .002, -2.1 - j * .14]);
      }
    }
    box(scene, '#29646b', [3, 1.35, .3], [0, .55, -11.45]);
    box(scene, '#ffe178', [2.8, .06, .06], [0, .96, -11.27]);
    const ball = sphere(scene, players[0].color, .25, [0, .25, 1.1]);
    mesh(new THREE.TorusGeometry(.248, .012, 8, 40), '#fff5cb', 0, 0, 0, ball);
    const pins = physics.pins.map(() => {
      const pin = pinMesh();
      scene.add(pin);
      return pin;
    });
    const arrow = new THREE.Group();
    scene.add(arrow);
    box(arrow, '#16434a', [.055, .01, .95], [0, .008, .23]);
    const tip = mesh(new THREE.ConeGeometry(.14, .26, 3), '#16434a', 0, .018, -.36, arrow);
    tip.rotation.x = -Math.PI / 2;
    let turn = 0, aim = 0, phase = 'aim', pause = 0, nextFrame = false, needsRack = false, contacted = false;
    let left = false, right = false, aimRepeat = 0, shotPower = 0;

    function updateRows() {
      scores.forEach((score, index) => {
        const frames = Array.from({ length: 3 }, (_, frame) => score.marks(frame).join(' ') || '·');
        const provisional = score.frames.flat().reduce((sum, pinsHit) => sum + pinsHit, 0);
        const settled = score.totals().filter((value) => value !== null).at(-1) ?? 0;
        game.row(index, score.complete ? settled : Math.max(provisional, settled), frames.join('   |   '), index === turn);
      });
    }

    function ready() {
      if (needsRack) physics.reset();
      physics.place(aim);
      ball.material.color.set(players[turn].color);
      phase = 'aim';
      left = right = false;
      const score = scores[turn];
      game.say(players[turn].name + ' · Frame ' + score.current + ' · Roll ' + (score.frames.at(-1).length + 1),
        'D-pad left / right to aim · Swing to bowl');
      updateRows();
    }

    function move(amount) {
      aim = clamp(aim + amount * .1, -.98, .98);
      physics.place(aim);
    }

    game.on('button', ({ playerId, button, pressed }) => {
      if (playerId !== players[turn].id || phase !== 'aim' || !['left', 'right'].includes(button)) return;
      if (button === 'left') left = pressed;
      else right = pressed;
      if (pressed) {
        aimRepeat = .24;
        move(button === 'left' ? -1 : 1);
        game.cue('click');
      }
    });
    game.on('motion', ({ playerId, gamma }) => {
      if (Number.isFinite(gamma)) tilt.set(playerId, gamma);
    });
    game.on('swing', (event) => {
      const player = players[turn];
      if (phase !== 'aim' || event.playerId !== player.id) return;
      const spin = clamp(((tilt.get(player.id) || 0) / 70) + (Number(event.direction?.x) || 0) * .65, -1, 1);
      shotPower = power(event);
      physics.throw(aim, shotPower, spin);
      phase = 'roll';
      contacted = false;
      game.say(player.name + ' · Ball in play');
      game.cue('whoosh', player, 20);
    });

    ready();
    return {
      update(dt) {
        dt = clamp(dt, 0, .05);
        if (phase === 'aim' && left !== right && (aimRepeat -= dt) <= 0) {
          move(left ? -1 : 1);
          aimRepeat = .085;
        }
        if (phase === 'roll' && dt > 0) {
          const fallen = physics.step(dt * game.speed());
          if (!contacted && Math.abs(physics.ball.position.x) < .81 && physics.ball.position.z <= -8.2) {
            contacted = true;
            game.cue('hit', players[turn], 32);
            game.impact(new THREE.Vector3(physics.ball.position.x, .4, -8.6), players[turn].color,
              shotPower > .8 && Math.abs(physics.ball.position.x) < .42);
          }
          if (fallen !== null) {
            const score = scores[turn];
            const frame = score.current - 1;
            const result = score.record(fallen);
            const mark = score.marks(frame).at(-1);
            nextFrame = result.frameEnded;
            needsRack = result.reset;
            if (mark === 'X' || mark === '/') {
              const strike = mark === 'X';
              game.cue(strike ? 'strike' : 'cheer', players[turn], strike ? 90 : 45);
              game.impact(new THREE.Vector3(0, .6, -8.8), players[turn].color, true, strike ? 'STRIKE!' : 'SPARE!');
            } else if (!fallen) game.cue('fail');
            game.say(fallen === 1 ? '1 pin down' : fallen + ' pins down');
            updateRows();
            pause = mark === 'X' || mark === '/' ? 1.28 : .86;
            phase = 'settle';
          }
        } else if (phase === 'settle' && (pause -= dt) <= 0) {
          if (scores.every((score) => score.complete)) {
            phase = 'done';
            game.finish(scores.map((score) => score.totals().at(-1)));
            return;
          }
          if (nextFrame) {
            do { turn = (turn + 1) % players.length; } while (scores[turn].complete);
            needsRack = true;
            aim = 0;
          }
          ready();
        }

        ball.position.copy(physics.ball.position);
        if (physics.gutter && phase !== 'aim') ball.position.y -= .1;
        ball.quaternion.copy(physics.ball.quaternion);
        ball.visible = ball.position.z > -10.7;
        arrow.position.x = aim;
        arrow.visible = phase === 'aim';
        physics.pins.forEach(({ body, cleared }, i) => {
          pins[i].visible = !cleared;
          pins[i].position.copy(body.position);
          pins[i].quaternion.copy(body.quaternion);
        });
        const follow = phase === 'aim' ? 0 : clamp(-physics.ball.position.z - 1, 0, 5);
        game.camera([0, 2.8 + follow * .07, 4.7 - follow], [0, .35, -5.5 - follow * .5]);
        game.draw(dt);
      },
      destroy: game.destroy,
    };
  },
};
