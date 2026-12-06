import { THREE, box, clamp, contestants, figure, mix, power, sphere, stage } from './_stage.js';

const howTo = ['Swing to punch. Faster swings hit harder.', 'Hold B to block incoming punches.', 'Win by knockout or have more health after 60 seconds.'];

export default {
  id: 'boxing', title: 'Boxing', minPlayers: 1, maxPlayers: 2, howTo,
  create(ctx) {
    const roster = contestants(ctx.players);
    const game = stage(ctx, { roster, sky: '#b6daee', target: [0, 1.1, 0], camera: [5.4, 4.2, 7.1] });
    const { scene } = game;
    box(scene, '#80b9c7', [68, .3, 68], [0, -.65, 0]);
    box(scene, '#1f5776', [7.2, .45, 6.5], [0, -.23, 0]);
    box(scene, '#eaf3c2', [6.9, .055, 6.24], [0, -.025, 0]);
    box(scene, '#c5dd9f', [3.2, .013, 2.35], [0, .01, 0]);
    for (const x of [-3.35, 3.35]) {
      for (const z of [-3, 3]) box(scene, '#df7754', [.17, 1.43, .17], [x, .715, z]);
      for (const y of [.56, .87, 1.19]) box(scene, '#f3fcda', [.06, .055, 6], [x, y, 0]);
    }
    for (const z of [-3, 3]) for (const y of [.56, .87, 1.19]) {
      box(scene, '#f3fcda', [6.7, .055, .06], [0, y, z]);
    }
    const fighters = roster.map((player, i) => {
      const body = figure(scene, player.color, i ? .91 : -.91, 0);
      body.group.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
      const glove = sphere(body.arm, player.color, .27, [0, -.2, .19]);
      glove.scale.set(1, 1, 1.22);
      body.other.scale.setScalar(1.38);
      return { ...body, health: 100, block: false, punchTime: 0, cooldown: 0, stun: 0, down: false };
    });
    let seconds = 60, start = 2, cpuClock = 1.25, signal = false, finishDelay = 0;
    let phase = 'start', winner, lastCount = 0;

    function rows() {
      fighters.forEach((fighter, i) => game.row(i, Math.ceil(fighter.health), fighter.health, fighter.block));
    }
    function finish(result, text) {
      phase = 'end';
      winner = result;
      finishDelay = 1.45;
      game.say(result == null ? 'Draw' : roster[result].name + ' wins', text);
    }

    function punch(index, strength) {
      const attacker = fighters[index], defender = fighters[1 - index];
      if (phase !== 'fight' || attacker.cooldown > 0 || attacker.stun > 0 || defender.stun > 0 || attacker.block) return;
      attacker.punchTime = .3;
      attacker.cooldown = .57;
      game.cue('swing');
      const blocked = defender.block;
      const damage = Math.round((5 + 16 * strength) * (blocked ? .24 : 1));
      defender.health = Math.max(0, defender.health - damage);
      const knockdown = !defender.down && defender.health > 0 && defender.health <= 26 && !blocked;
      const ko = defender.health === 0;
      game.cue('hit', roster[index], 28);
      if (ctx.players[1 - index]) ctx.vibrate(roster[1 - index].id, blocked ? 22 : 45);
      game.impact(new THREE.Vector3(defender.group.position.x * .7, 1.4, 0), roster[index].color,
        knockdown || ko || (!blocked && strength > .84), ko ? 'K.O.!' : knockdown ? 'KNOCKDOWN!' : blocked ? 'BLOCKED' : '');
      if (knockdown) {
        defender.down = true;
        defender.block = false;
        defender.stun = 1.65;
        game.cue('countdown');
      }
      if (ko) finish(index, 'Knockout');
      rows();
    }

    game.on('button', ({ playerId, button, pressed }) => {
      if (button !== 'B') return;
      const index = ctx.players.findIndex((player) => player.id === playerId);
      if (index < 0) return;
      const fighter = fighters[index];
      fighter.block = pressed && fighter.health > 0 && fighter.stun <= 0;
      rows();
    });
    game.on('swing', (event) => {
      const index = ctx.players.findIndex((player) => player.id === event.playerId);
      if (index >= 0) punch(index, power(event));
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
            fighters[1].block = cpuClock > .55 && cpuClock < .92 && fighters[1].stun <= 0;
            signal = cpuClock <= .35;
            if (cpuClock <= 0) {
              punch(1, .19 + Math.random() * .54);
              cpuClock = 1.24 + Math.random() * .67;
              signal = false;
            }
            rows();
          }
          game.say(Math.ceil(seconds) + 's remaining' + (signal ? ' · CPU winding up' : ''), 'Swing to punch · Hold B to block');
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
          fighter.punchTime = Math.max(0, fighter.punchTime - dt * game.speed());
          const extension = fighter.punchTime ? Math.sin(fighter.punchTime / .3 * Math.PI) : 0;
          const fall = fighter.health === 0 || fighter.stun > .24;
          fighter.group.rotation.z = mix(fighter.group.rotation.z, fall ? (i ? -1.36 : 1.36) : 0, 1 - Math.exp(-dt * 8));
          fighter.group.position.y = mix(fighter.group.position.y, fall ? .35 : 0, 1 - Math.exp(-dt * 8));
          fighter.group.position.x = (i ? .91 : -.91) * (1 - extension * .2);
          fighter.arm.rotation.x = fighter.block ? -1.8 : -.72 - 1.36 * extension + (i && signal ? .36 : 0);
          fighter.other.position.y = fighter.block ? 1.56 : 1.16;
        }
        const close = fighters.some((fighter) => fighter.health === 0 || fighter.stun > .24);
        game.camera(close ? [4.8, 3.75, 6.1] : [5.4, 4.2, 7.1]);
        game.draw(dt);
      },
      destroy: game.destroy,
    };
  },
};
