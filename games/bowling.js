import { LanePhysics, pinMesh } from './_bowling-physics.js';
import { BowlingScore } from './_bowling-score.js';
import { THREE, box, clamp, crowd, figure, mesh, mix, pose, power, sphere, stage, twistInput } from './_stage.js';
import { surface, woodTexture } from './_look.js';

const howTo = ['Move left or right with the D-pad to aim.', 'Swing to roll.', 'Twist the phone through release to hook the ball.', 'Play three frames each. Highest score wins.'];

export default {
  id: 'bowling', title: 'Bowling', minPlayers: 1, maxPlayers: 4, howTo,
  create(ctx) {
    const { players } = ctx;
    const game = stage(ctx, { sky: '#96d9dd', target: [0, .35, -4.2], camera: [0, 2.75, 5.65], statusSide: 'left' });
    const { scene } = game;
    const twist = twistInput(game);
    const physics = new LanePhysics();
    const scores = players.map(() => new BowlingScore());
    const tilt = new Map();
    box(scene, '#3d9a91', [65, .3, 65], [0, -.39, 0]);
    box(scene, '#d7a472', [2.22, .14, 13.7], [0, -.071, -4.35]);
    surface(scene, woodTexture(), 2.22, 13.7, 0, .006, -4.35);
    crowd(scene, { x: 1, y: -.12, z: -12.7, width: 12 });
    box(scene, '#84c5ae', [2.3, .23, 3], [2.78, -.16, -.1]);
    const team = players.map((player, i) => {
      const character = figure(scene, player.color, 2.5 + (i % 2) * .9, -.85 - Math.floor(i / 2) * 1.05);
      character.group.scale.setScalar(.68);
      return character;
    });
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
    game.watch(ball, ...pins, ...team.map((character) => character.group));
    const arrow = new THREE.Group();
    scene.add(arrow);
    box(arrow, '#16434a', [.055, .01, .95], [0, .008, .23]);
    const tip = mesh(new THREE.ConeGeometry(.14, .26, 3), '#16434a', 0, .018, -.36, arrow);
    tip.rotation.x = -Math.PI / 2;
    let turn = 0, aim = 0, phase = 'aim', pause = 0, nextFrame = false, needsRack = false, contacted = false;
    let left = false, right = false, aimRepeat = 0, shotPower = 0;
    let animation = 0, celebration = false, missed = false, captured = false;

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
      celebration = false;
      missed = false;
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
      const turnSpin = twist.take(player.id);
      const spin = clamp(Math.abs(turnSpin) > .12 ? turnSpin : ((tilt.get(player.id) || 0) / 70) + (Number(event.direction?.x) || 0) * .65, -1, 1);
      shotPower = power(event);
      physics.throw(aim, shotPower, spin);
      phase = 'roll';
      contacted = false;
      animation = 0;
      captured = false;
      game.say(player.name + ' · Ball in play');
      if (Math.abs(turnSpin) > .27) game.say(player.name + ' · Hook shot');
      game.cue('whoosh', player, 20);
    });

    ready();
    return {
      update(dt) {
        dt = clamp(dt, 0, .05);
        twist.step(dt);
        animation += dt;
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
            if (shotPower > .67 && Math.abs(physics.ball.position.x) < .43) {
              captured = true;
              game.replay();
            }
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
              celebration = true;
              game.cue(strike ? 'strike' : 'cheer', players[turn], strike ? 90 : 45);
              game.impact(new THREE.Vector3(0, .6, -8.8), players[turn].color, true, strike ? 'STRIKE!' : 'SPARE!');
              if (strike && !captured) game.replay();
            } else if (!fallen) {
              missed = true;
              game.cue('fail');
            }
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
        team.forEach((character, i) => {
          const actor = i === turn, blend = 1 - Math.exp(-dt * 7);
          character.group.position.x = mix(character.group.position.x,
            actor ? 1.64 + aim * .13 : 2.5 + (i % 2) * .9, blend);
          character.group.position.z = mix(character.group.position.z,
            actor ? .55 : -.85 - Math.floor(i / 2) * 1.05, blend);
          character.group.rotation.y = mix(character.group.rotation.y, actor ? 2.5 : -.46, blend);
          character.group.rotation.z *= Math.exp(-dt * 8);
          character.group.position.y = 0;
          if (actor && celebration && phase === 'settle') pose(character, 1 - pause / 1.28, 'cheer');
          else if (actor && missed && phase === 'settle') pose(character, 1 - pause / .86, 'fall', .55);
          else pose(character, actor && phase === 'roll' ? Math.min(1, animation * 1.9) : 0);
        });
        physics.pins.forEach(({ body, cleared }, i) => {
          pins[i].visible = !cleared;
          pins[i].position.copy(body.position);
          pins[i].quaternion.copy(body.quaternion);
        });
        const follow = phase === 'aim' ? 0 : clamp(-physics.ball.position.z - 1, 0, 5);
        game.camera([0, 2.75 + follow * .07, 5.65 - follow], [0, .35, -4.2 - follow * .6]);
        game.draw(dt);
      },
      destroy: game.destroy,
    };
  },
};
