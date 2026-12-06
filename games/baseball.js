import { THREE, box, clamp, contestants, crowd, figure, mesh, mix, pose, power, sphere, stage } from './_stage.js';
import { fieldTexture, surface } from './_look.js';

const howTo = [
  'Tap A to pitch. The batter swings as the ball reaches the plate.',
  'Press D-pad Up to choose a fastball.',
  'Press Left or Right to choose a late-breaking curve in that direction.',
  'Press Down for a changeup that starts fast and arrives slow.',
  'Hold A through the windup to fake a pitch. Release before trying again.',
  'Each batter faces five pitches. Hits score one and home runs score three.',
];
const pitchTypes = {
  up: { duration: .78, curve: 0, change: false },
  left: { duration: 1.02, curve: -1, change: false },
  right: { duration: 1.02, curve: 1, change: false },
  down: { duration: 1.26, curve: 0, change: true },
};

export default {
  id: 'baseball', title: 'Baseball', minPlayers: 1, maxPlayers: 2, howTo,
  create(ctx) {
    const roster = contestants(ctx.players);
    const plateView = [4.65, 7.85, 10.65];
    const fieldFocus = [0, .65, -.65];
    const game = stage(ctx, { roster, sky: '#b1dfec', target: fieldFocus, camera: plateView, statusSide: 'right' });
    const { scene } = game;
    box(scene, '#69b380', [80, .25, 80], [0, -.22, 0]);
    // The canvas diamond aligns with the four physical bases.
    surface(scene, fieldTexture(), 31.65, 31.65, 0, -.027, -7.195);
    for (const [x, z] of [[0, 3.25], [-5.38, -2.1], [5.38, -2.1], [0, -7.48]]) {
      const base = box(scene, '#fffbe1', [.28, .09, .28], [x, .04, z]);
      base.rotation.y = Math.PI / 4;
    }
    mesh(new THREE.CylinderGeometry(.86, .9, .12, 30), '#e0ad72', 0, .05, -2.15, scene);
    box(scene, '#fffbe1', [.52, .04, .14], [0, .13, -2.15]);
    box(scene, '#368ba4', [28, 1.8, .29], [0, .86, -15]);
    box(scene, '#fff780', [28, .095, .33], [0, 1.75, -15]);
    crowd(scene, { z: -16.1, y: 1.25, width: 26 });
    const people = roster.map((player) => {
      const object = figure(scene, player.color, 0, 0);
      const bat = mesh(new THREE.CylinderGeometry(.082, .04, .98, 15), '#efbc6b', .02, -.65, 0, object.arm);
      return { ...object, bat };
    });
    const catcher = figure(scene, '#405b69', .3, 4.33);
    catcher.group.rotation.y = Math.PI;
    catcher.group.scale.set(.78, .59, .78);
    catcher.arm.rotation.x = -1.1;
    const mitt = sphere(catcher.arm, '#c18453', .23, [0, -.25, .16]);
    mitt.scale.set(1, .9, .62);
    const umpire = figure(scene, '#4e6278', 2.15, 4.96);
    umpire.group.rotation.y = 2.74;
    umpire.group.scale.setScalar(.9);
    box(umpire.head, '#344a62', [.56, .105, .38], [0, .23, .275]);
    const ball = sphere(scene, '#fffae7', .13, [0, 1.45, -1.8]);
    mesh(new THREE.TorusGeometry(.126, .008, 8, 25), '#e15e4b', 0, 0, 0, ball);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.38, .47, 34), new THREE.MeshBasicMaterial({ color: '#fff589', side: THREE.DoubleSide }));
    ring.position.set(0, 1.16, 3.21);
    scene.add(ring);
    game.watch(ball, catcher.group, umpire.group, ...people.map((player) => player.group));

    const scores = [0, 0], faced = [0, 0], selections = ['up', 'up'];
    let batter = 0, pitcher = 1, phase = 'ready', age = 0, pause = 0;
    let pitch = pitchTypes.up, aim = 0, ballOutside = false, duration = 1, cpuAt = 0, cpuPower = 0, cpuSwung = false;
    let swingAge = 0, batRecovery = 0, aHeld = false, released = false, officialCall = '';
    let launch = new THREE.Vector3(), landing = new THREE.Vector3(), flightArc = 0, flightDuration = 1, replayFlight = false;
    let celebration = false;

    function rows() {
      roster.forEach((_, i) => game.row(i, scores[i], faced[i] + ' / 5 pitches', batter === i));
    }
    function ready() {
      phase = 'ready';
      pitcher = 1 - batter;
      people[pitcher].group.position.set(0, .08, -2.2);
      people[pitcher].group.rotation.y = 0;
      people[batter].group.position.set(-1.03, 0, 3.08);
      people[batter].group.rotation.y = Math.PI / 2;
      people.forEach((person, i) => { person.bat.visible = i === batter; person.group.rotation.z = 0; });
      ball.position.set(.39, 1.37, -1.91);
      game.say(roster[pitcher].name + ' to pitch · ' + roster[batter].name + ' at bat', 'Tap A to pitch · Hold A to fake');
      pause = .88;
      age = swingAge = batRecovery = 0;
      officialCall = '';
      celebration = false;
      rows();
    }
    function windup() {
      if (phase !== 'ready') return;
      phase = 'windup';
      age = 0;
      released = pitcher >= ctx.players.length;
      game.say(roster[pitcher].name + ' winds up', 'Watch the pitcher');
      game.cue('swing');
    }
    function releasePitch() {
      phase = 'pitch';
      age = 0;
      if (pitcher >= ctx.players.length) selections[pitcher] = ['up', 'left', 'down', 'right'][Math.floor(Math.random() * 4)];
      pitch = pitchTypes[selections[pitcher]];
      duration = pitch.duration + (Math.random() - .5) * .09;
      ballOutside = !!pitch.curve && Math.random() < .28;
      aim = pitch.curve * (ballOutside ? .86 : .38) + (Math.random() - .5) * .12;
      cpuAt = duration + (Math.random() < .23 ? .27 : (Math.random() - .5) * .31);
      cpuPower = .48 + Math.random() * .49;
      cpuSwung = false;
      game.cue('whoosh', roster[pitcher], 24);
    }
    function call(label) {
      officialCall = label;
      game.say(label, roster[batter].name + ' at bat');
      game.cue(label === 'BALL!' ? 'click' : 'fail');
      game.impact(umpire.group.position.clone().add(new THREE.Vector3(0, 1.35, 0)), '#ffe79b', false, label);
    }
    function result(label, points, contact = false, error = 0) {
      faced[batter]++;
      scores[batter] += points;
      rows();
      const homer = points === 3;
      officialCall = '';
      celebration = points > 0;
      game.say(roster[batter].name + ' · ' + label);
      if (contact) {
        launch = ball.position.clone();
        const side = error < 0 ? -1 : 1;
        const out = label === 'OUT!';
        landing.set(side * (homer ? 4.5 : points ? 3.4 : out ? 1.8 : 8.4), .15,
          homer ? -18.4 : points ? -8.2 : out ? -3.5 : -1);
        flightArc = homer ? 7.7 : points ? 3.2 : out ? .58 : 2;
        flightDuration = homer ? 1.15 : .81;
        replayFlight = homer;
        game.cue(homer ? 'strike' : 'hit', roster[batter], homer ? 95 : 38);
        game.impact(ball.position, roster[batter].color, homer, homer ? 'HOME RUN!' : points ? 'HIT!' : out ? '' : 'FOUL');
      } else call(label);
      age = 0;
      phase = contact ? 'flight' : 'pause';
      pause = .98;
      if (label === 'OUT!') officialCall = 'OUT!';
    }
    function swing(strength) {
      if (!['windup', 'fake', 'pitch'].includes(phase) || batRecovery > 0) return;
      swingAge = .42;
      batRecovery = phase === 'pitch' ? .65 : 1.04;
      game.cue('swing');
      if (phase !== 'pitch') return;
      const error = age - duration;
      const offset = Math.abs(error);
      if (offset > .24 || (ballOutside && Math.abs(aim) > .76 && offset > .09)) result('STRIKE!', 0);
      else if (offset < .078 && strength >= .72 && !ballOutside) result('Home run', 3, true, error);
      else if (offset < .155 && strength >= .42 && !ballOutside) result('Hit', 1, true, error);
      else if (offset < .13 && strength > .19) result('OUT!', 0, true, error);
      else result('Foul', 0, true, error);
    }

    game.on('button', ({ playerId, button, pressed }) => {
      if (playerId !== roster[pitcher].id) return;
      if (pressed && phase === 'ready' && Object.hasOwn(pitchTypes, button)) {
        selections[pitcher] = button;
        ctx.vibrate(playerId, 20);
      }
      if (button !== 'A') return;
      if (pressed && !aHeld) windup();
      if (!pressed && phase === 'windup') released = true;
      aHeld = pressed;
    });
    game.on('swing', (event) => {
      if (event.playerId === roster[batter].id) swing(power(event));
    });

    ready();
    return {
      update(dt) {
        dt = clamp(dt, 0, .05);
        if (phase === 'ready' && pitcher >= ctx.players.length && (pause -= dt) <= 0) windup();
        if (phase === 'windup') {
          age += dt;
          if (age >= .38) {
            if (released) releasePitch();
            else {
              phase = 'fake';
              age = 0;
            }
          }
        } else if (phase === 'fake') {
          age += dt;
          if (age > .42 && !aHeld) ready();
        } else if (phase === 'pitch') {
          age += dt * game.speed();
          const t = clamp(age / duration, 0, 1.25);
          const travel = pitch.change && t < 1 ? 1 - (1 - t) ** 1.85 : t;
          const lateral = pitch.curve ? mix(.39, 0, t) + aim * Math.min(t, 1.15) ** 4 : mix(.39, aim, t);
          ball.position.set(lateral, mix(1.49, 1.16, travel) + Math.sin(travel * Math.PI) * .28, mix(-1.91, 3.22, travel));
          ball.rotation.x += dt * 17;
          const hot = Math.abs(age - duration) < .12;
          ring.material.color.set(hot ? '#eeff64' : '#fbf9dd');
          ring.scale.setScalar(hot ? 1.15 : 1);
          game.say(hot ? roster[batter].name + ' · SWING NOW' : roster[batter].name + ' · Watch the pitch');
          if (batter >= ctx.players.length && !cpuSwung && age >= cpuAt) {
            cpuSwung = true;
            if (!ballOutside || Math.random() < .25) swing(cpuPower);
          }
          if (phase === 'pitch' && age > duration + .25) result(ballOutside ? 'BALL!' : 'STRIKE!', 0);
        } else if (phase === 'flight') {
          age += dt * game.speed();
          const t = clamp(age / flightDuration);
          ball.position.copy(launch).lerp(landing, t);
          ball.position.y += Math.sin(t * Math.PI) * flightArc;
          ball.rotation.z += dt * 15;
          if (replayFlight && t > .35) {
            replayFlight = false;
            game.replay();
          }
          if (t === 1) {
            phase = 'pause';
            if (officialCall === 'OUT!') call(officialCall);
          }
        } else if (phase === 'pause' && (pause -= dt) <= 0) {
          if (faced.every((total) => total === 5)) {
            phase = 'done';
            game.finish(scores);
            return;
          }
          if (faced[batter] === 5) batter = 1 - batter;
          ready();
        }
        ring.visible = phase === 'pitch';
        batRecovery = Math.max(0, batRecovery - dt);
        swingAge = Math.max(0, swingAge - dt * game.speed());
        const wind = phase === 'windup' ? Math.sin(clamp(age / .38) * Math.PI / 2) :
          phase === 'fake' ? 1 - clamp(age / .35) : phase === 'pitch' ? 1 - clamp(age / .2) : 0;
        people[pitcher].arm.rotation.x = -.44 + wind * 2;
        people[pitcher].group.rotation.z = wind * -.17;
        people[batter].arm.rotation.z = -.45 - Math.sin(swingAge / .42 * Math.PI) * 1.85;
        people[batter].group.rotation.y = Math.PI / 2 - Math.sin(swingAge / .42 * Math.PI) * 1.25;
        people[batter].group.position.y = 0;
        if (celebration && phase === 'pause') pose(people[batter], 1 - pause / .98, 'cheer');
        else if (officialCall === 'OUT!' && phase === 'pause') pose(people[batter], 1 - pause / .98, 'fall', .5);
        const signal = officialCall && phase === 'pause' ? Math.sin((1 - pause / .98) * Math.PI * .82) : 0;
        umpire.arm.rotation.z = officialCall === 'BALL!' ? -1.8 * signal : -.25 - 2.55 * signal;
        umpire.arm.rotation.x = -.3 - signal * .48;
        umpire.other.position.y = 1.08 + (officialCall === 'BALL!' ? .52 : .2) * signal;
        umpire.group.rotation.z = officialCall === 'OUT!' ? -.33 * signal : .12 * signal;
        const receiving = phase === 'pitch' && ball.position.z > 2.3;
        catcher.arm.rotation.x = mix(catcher.arm.rotation.x, receiving ? -1.72 : -1.1, 1 - Math.exp(-dt * 9));
        game.camera(phase === 'flight' ? [5.5, 8.2, 10.9] : plateView,
          phase === 'flight' ? [0, 1.2, -4.8] : fieldFocus);
        game.draw(dt);
      },
      destroy: game.destroy,
    };
  },
};
