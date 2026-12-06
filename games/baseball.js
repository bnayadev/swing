import { THREE, box, clamp, contestants, figure, mesh, mix, power, sphere, stage } from './_stage.js';

const howTo = ['Pitch with A. The batter swings as the ball reaches the plate.', 'A clean, fast swing goes yard. Hits score one and home runs score three.', 'Each player faces five pitches. Fouls use a pitch.'];

export default {
  id: 'baseball', title: 'Baseball', minPlayers: 1, maxPlayers: 2, howTo,
  create(ctx) {
    const roster = contestants(ctx.players);
    const game = stage(ctx, { roster, sky: '#a9dff5', target: [0, .4, -2.3], camera: [5.7, 5.7, 9.4] });
    const { scene } = game;
    box(scene, '#69b380', [80, .25, 80], [0, -.19, 0]);
    for (let i = 0; i < 12; i++) {
      box(scene, i % 2 ? '#77bd88' : '#8cc78f', [25, .03, 1.35], [0, -.055, -3.4 - i * 1.35]);
    }
    const dirt = box(scene, '#eac287', [8.5, .035, 8.5], [0, -.016, -2.1]);
    dirt.rotation.y = Math.PI / 4;
    const inner = box(scene, '#86bf84', [5.3, .04, 5.3], [0, .001, -2.1]);
    inner.rotation.y = Math.PI / 4;
    for (const [x, z] of [[0, 3.25], [-5.38, -2.1], [5.38, -2.1], [0, -7.48]]) {
      const base = box(scene, '#fffbe1', [.28, .09, .28], [x, .05, z]);
      base.rotation.y = Math.PI / 4;
    }
    for (const side of [-1, 1]) {
      const line = box(scene, '#fffbe1', [.055, .01, 17], [side * 6, .033, -2.75]);
      line.rotation.y = -side * Math.PI / 4;
    }
    mesh(new THREE.CylinderGeometry(.86, .9, .12, 30), '#e0ad72', 0, .05, -2.15, scene);
    box(scene, '#fffbe1', [.52, .04, .14], [0, .13, -2.15]);
    box(scene, '#368ba4', [28, 1.8, .29], [0, .86, -15]);
    box(scene, '#fff780', [28, .095, .33], [0, 1.75, -15]);
    const people = roster.map((player) => {
      const object = figure(scene, player.color, 0, 0);
      const bat = mesh(new THREE.CylinderGeometry(.08, .042, .98, 13), '#f1be64', .02, -.65, 0, object.arm);
      return { ...object, bat };
    });
    const ball = sphere(scene, '#fffae7', .13, [0, 1.45, -1.8]);
    mesh(new THREE.TorusGeometry(.126, .008, 8, 25), '#e15e4b', 0, 0, 0, ball);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.38, .47, 34), new THREE.MeshBasicMaterial({ color: '#fff589', side: THREE.DoubleSide }));
    ring.position.set(0, 1.16, 3.21);
    scene.add(ring);
    const scores = [0, 0];
    const faced = [0, 0];
    let batter = 0, pitcher = 1, phase = 'ready', age = 0, duration = 1.15, pause = 0;
    let aim = 0, cpuAt = 0, cpuPower = 0, start = new THREE.Vector3(), landing = new THREE.Vector3();
    let flightArc = 0, flightDuration = 1, swingAge = 0, pitchAge = 0, early = false;

    function rows() {
      roster.forEach((_, i) => game.row(i, scores[i], faced[i] + ' / 5 pitches', batter === i));
    }
    function ready() {
      phase = 'ready';
      pitcher = 1 - batter;
      people[pitcher].group.position.set(0, .08, -2.2);
      people[pitcher].group.rotation.y = 0;
      people[batter].group.position.set(-.79, 0, 3.3);
      people[batter].group.rotation.y = Math.PI / 2;
      people.forEach((person, i) => { person.bat.visible = i === batter; });
      ball.position.set(.39, 1.37, -1.91);
      game.say(roster[pitcher].name + ' to pitch · ' + roster[batter].name + ' at bat', 'Pitch with A · Swing at the plate');
      pause = .88;
      early = false;
      pitchAge = swingAge = 0;
      rows();
    }
    function pitch() {
      if (phase !== 'ready') return;
      phase = 'pitch';
      age = 0;
      pitchAge = .3;
      duration = 1.02 + Math.random() * .24;
      aim = (Math.random() - .5) * .36;
      const sample = Math.random();
      cpuAt = duration + (sample < .28 ? .26 : (Math.random() - .5) * .35);
      cpuPower = .48 + Math.random() * .49;
      game.cue('whoosh', roster[pitcher], 24);
    }

    function result(label, points, hit = false, error = 0) {
      faced[batter]++;
      scores[batter] += points;
      rows();
      const homer = points === 3;
      game.say(roster[batter].name + ' · ' + label);
      if (hit) {
        start = ball.position.clone();
        const side = error < 0 ? -1 : 1;
        landing.set(points ? side * (homer ? 4.5 : 3.4) : side * 8.4, .15, homer ? -18.4 : points ? -8.2 : -1);
        flightArc = homer ? 7.7 : points ? 3.2 : 2;
        flightDuration = homer ? 1.12 : .81;
        game.cue(homer ? 'strike' : 'hit', roster[batter], homer ? 95 : 38);
        game.impact(ball.position, roster[batter].color, homer, homer ? 'HOME RUN!' : points ? 'HIT!' : 'FOUL');
      } else game.cue('fail');
      age = 0;
      phase = hit ? 'flight' : 'pause';
      pause = .92;
    }

    function swing(strength) {
      if (phase !== 'pitch' || swingAge > 0 || early) return;
      swingAge = .32;
      game.cue('swing');
      const error = age - duration;
      const offset = Math.abs(error);
      if (offset > .27) {
        early = true;
        game.say('Too early', 'Swing as the ball reaches the plate');
      } else if (offset <= .087 && strength >= .72) result('Home run', 3, true, error);
      else if (offset <= .17 && strength >= .27) result('Hit', 1, true, error);
      else result('Foul', 0, true, error);
    }

    game.on('button', ({ playerId, button, pressed }) => {
      if (button === 'A' && pressed && playerId === roster[pitcher].id) pitch();
    });
    game.on('swing', (event) => {
      if (event.playerId === roster[batter].id) swing(power(event));
    });

    ready();
    return {
      update(dt) {
        dt = clamp(dt, 0, .05);
        if (phase === 'ready' && pitcher >= ctx.players.length && (pause -= dt) <= 0) pitch();
        if (phase === 'pitch') {
          age += dt * game.speed();
          const t = clamp(age / duration, 0, 1.24);
          ball.position.set(mix(.39, aim, t), mix(1.49, 1.16, t) + Math.sin(t * Math.PI) * .49, mix(-1.91, 3.22, t));
          ball.rotation.x += dt * 17;
          const hot = Math.abs(age - duration) <= .17;
          ring.material.color.set(hot ? '#eeff64' : '#fbf9dd');
          ring.scale.setScalar(hot ? 1.25 : 1);
          if (!early) game.say(hot ? roster[batter].name + ' · SWING NOW' : roster[batter].name + ' · Watch the pitch');
          if (batter >= ctx.players.length && age >= cpuAt && age - dt < cpuAt) swing(cpuPower);
          if (phase === 'pitch' && age > duration + .27) result('Strike', 0);
        } else if (phase === 'flight') {
          age += dt * game.speed();
          const t = clamp(age / flightDuration);
          ball.position.copy(start).lerp(landing, t);
          ball.position.y += Math.sin(t * Math.PI) * flightArc;
          ball.rotation.z += dt * 15;
          if (t === 1) phase = 'pause';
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
        pitchAge = Math.max(0, pitchAge - dt);
        swingAge = Math.max(0, swingAge - dt * game.speed());
        people[pitcher].arm.rotation.x = -.55 - Math.sin(pitchAge / .3 * Math.PI) * 1.95;
        people[batter].arm.rotation.z = -.45 - Math.sin(swingAge / .32 * Math.PI) * 1.8;
        people[batter].group.rotation.y = Math.PI / 2 - Math.sin(swingAge / .32 * Math.PI) * 1.25;
        game.camera(phase === 'flight' ? [5.7, 7.55, 10.4] : [5.7, 5.7, 9.4],
          [0, phase === 'flight' ? 1.2 : .4, phase === 'flight' ? -5.4 : -2.3]);
        game.draw(dt);
      },
      destroy: game.destroy,
    };
  },
};
