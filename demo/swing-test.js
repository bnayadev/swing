// Built-in test game. It exercises the whole game contract (buttons, swings, motion, sfx,
// vibrate, finish) and shows what each phone is sending. It is shown only when games/ has
// no games yet, or when the console URL has ?demo.

const ROUND_SECONDS = 12;

export default {
  id: 'swing-test',
  title: 'Swing Test',
  minPlayers: 1,
  maxPlayers: 4,
  icon: '🧪',
  howTo: [
    'Swing your phone as hard as you can. Harder swings score more.',
    'Tap A for a quick bonus point.',
    `${ROUND_SECONDS} seconds. Highest score wins.`,
  ],
  create(ctx) {
    const root = ctx.root;
    root.style.cssText = 'background:#0b2523;color:#f4f1e8;font-family:system-ui,sans-serif;display:grid;place-items:center;';
    const wrap = document.createElement('div');
    wrap.style.cssText = 'width:min(1100px,92vw);display:grid;gap:18px;';
    const clock = document.createElement('div');
    clock.style.cssText = 'font:900 clamp(48px,9vw,120px)/1 system-ui;text-align:center;letter-spacing:-.05em;';
    const lanes = document.createElement('div');
    lanes.style.cssText = `display:grid;grid-template-columns:repeat(${ctx.players.length},1fr);gap:14px;`;
    wrap.append(clock, lanes);
    root.append(wrap);

    const state = new Map();
    for (const player of ctx.players) {
      const card = document.createElement('div');
      card.style.cssText = `border-radius:20px;padding:16px;background:#12332f;border-top:8px solid ${player.color};display:grid;gap:8px;`;
      const title = document.createElement('strong');
      title.textContent = player.name;
      title.style.cssText = `color:${player.color};font-size:28px;`;
      const score = document.createElement('div');
      score.style.cssText = 'font:900 64px/1 system-ui;';
      const bar = document.createElement('div');
      bar.style.cssText = 'height:14px;border-radius:9px;background:#0b2523;overflow:hidden;';
      const fill = document.createElement('div');
      fill.style.cssText = `height:100%;width:0;background:${player.color};transition:width .08s;`;
      bar.append(fill);
      const detail = document.createElement('pre');
      detail.style.cssText = 'margin:0;font:12px/1.5 ui-monospace,monospace;color:#bfd0c8;white-space:pre-wrap;';
      card.append(title, score, bar, detail);
      lanes.append(card);
      state.set(player.id, { score: 0, swings: 0, last: null, buttons: new Set(), motion: null, fill, scoreEl: score, detail });
    }

    let remaining = ROUND_SECONDS;
    let finished = false;
    let flash = 0;

    function paint(player) {
      const s = state.get(player.id);
      s.scoreEl.textContent = Math.round(s.score);
      const lines = [
        `swings: ${s.swings}`,
        s.last ? `last: speed ${s.last.speed.toFixed(2)} dir ${['x', 'y', 'z'].map((k) => s.last.direction[k].toFixed(1)).join(' ')}` : 'last: —',
        `buttons: ${[...s.buttons].join(' ') || '—'}`,
        s.motion ? `tilt a/b/g: ${s.motion.alpha.toFixed(0)} ${s.motion.beta.toFixed(0)} ${s.motion.gamma.toFixed(0)}` : 'motion: —',
      ];
      s.detail.textContent = lines.join('\n');
    }
    ctx.players.forEach(paint);

    const offs = [
      ctx.input.on('button', ({ playerId, button, pressed }) => {
        const s = state.get(playerId);
        if (!s) return;
        if (pressed) s.buttons.add(button); else s.buttons.delete(button);
        if (pressed && button === 'A' && !finished) {
          s.score += 1;
          ctx.sfx.play('click');
        }
        paint(ctx.players.find((p) => p.id === playerId));
      }),
      ctx.input.on('swing', ({ playerId, speed, direction }) => {
        const s = state.get(playerId);
        if (!s || finished) return;
        s.swings += 1;
        s.score += speed * 10;
        s.last = { speed, direction };
        s.fill.style.width = `${Math.round(speed * 100)}%`;
        ctx.sfx.play(speed > 0.75 ? 'strike' : speed > 0.4 ? 'hit' : 'swing');
        ctx.vibrate(playerId, Math.round(20 + speed * 60));
        flash = 0.25;
        paint(ctx.players.find((p) => p.id === playerId));
      }),
      ctx.input.on('motion', (m) => {
        const s = state.get(m.playerId);
        if (s) s.motion = m;
      }),
    ];

    let lastPaint = 0;
    return {
      update(dt) {
        if (finished) return;
        remaining -= dt;
        flash = Math.max(0, flash - dt);
        clock.textContent = Math.max(0, Math.ceil(remaining));
        clock.style.color = flash > 0 ? '#dcfa65' : '#f4f1e8';
        lastPaint += dt;
        if (lastPaint > 0.2) {
          lastPaint = 0;
          ctx.players.forEach(paint);
          for (const s of state.values()) s.fill.style.width = `${Math.max(0, parseFloat(s.fill.style.width) - 8)}%`;
        }
        if (remaining <= 0) {
          finished = true;
          const scores = {};
          let best = -1;
          let winners = [];
          for (const player of ctx.players) {
            const value = Math.round(state.get(player.id).score);
            scores[player.id] = value;
            if (value > best) { best = value; winners = [player.id]; } else if (value === best) winners.push(player.id);
          }
          ctx.finish({ scores, winnerId: winners.length === 1 ? winners[0] : null });
        }
      },
      destroy() {
        for (const off of offs) off();
        root.replaceChildren();
      },
    };
  },
};
