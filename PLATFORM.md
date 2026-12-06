# SWING platform: the game contract

The platform owns everything outside `games/`: pairing, players, input, sound, the lobby, the
library, the how-to countdown, pause and the results screen. A game only renders itself and reacts
to input.

## Writing a game

Each game is `games/<id>.js` and default-exports:

```js
export default {
  id: 'bowling',
  title: 'Bowling',
  minPlayers: 1,
  maxPlayers: 4,
  howTo: ['Short line one.', 'Short line two.'],   // shown for 3 seconds before the game
  create(ctx) {
    // build the game inside ctx.root
    return {
      update(dt) {},   // every frame, dt in seconds (never more than 0.05)
      destroy() {},    // called once when the game ends or is quit; clean up here
    };
  },
};
```

Optional extras the library understands: `icon` (an emoji or short text for the tile).

`games/index.js` default-exports (or exports as `games`) an array of game objects. The loader also
accepts modules, `() => import(...)` loaders and plain id strings, and it skips any game that fails
the contract (a warning goes to the browser console) so one broken game never hides the others.

## `ctx`

| | |
|---|---|
| `ctx.root` | A full-screen, already-visible `div` (`position:absolute; inset:0`). Render into it. It is removed after `destroy()`. |
| `ctx.players` | `[{ id, name, color }]` for the players in this game, e.g. `{ id: 'p2', name: 'P2', color: '#3d8bff' }`. The objects are stable: `ctx.players.includes(player)` works. If more people are connected than `maxPlayers`, the first ones by slot play. |
| `ctx.input.on(event, fn)` | Subscribe. Returns an unsubscribe function. Every listener is removed when the game is destroyed, whether or not you unsubscribe. |
| `ctx.sfx.play(name)` | `click` `whoosh` `swing` `hit` `strike` `cheer` `countdown` `win` `fail`. Unknown names are ignored. |
| `ctx.vibrate(playerId, ms)` | Buzz that player's phone. Silently ignored on keyboard players and on phones without vibration (iPhone). |
| `ctx.finish({ scores, winnerId })` | End the game. `scores` is `{ playerId: number }`. `winnerId` may be `null` (tie, or a CPU won). Leave it out entirely to let the platform pick the highest score. Only the first call counts. |

Player ids and colors: `p1` red `#ff4b4b`, `p2` blue `#3d8bff`, `p3` green `#2fcf6b`, `p4` yellow `#ffd426`.

## Input events

```
"button"  { playerId, button, pressed }
          button: "A" | "B" | "up" | "down" | "left" | "right" | "plus" | "minus"
          Fired on press (pressed: true) AND release (pressed: false).
          A release you never saw the press for (for example the A that started the game) is dropped.
"swing"   { playerId, speed, direction: { x, y, z } }
          One event per swing. speed is 0..1. direction is a unit vector of the push at the
          swing's peak, in the phone's own axes: x = right edge, y = top edge, z = out of the screen.
"motion"  { playerId, alpha, beta, gamma, ax, ay, az }
          About 30 per second per phone. alpha/beta/gamma are device orientation in degrees.
          ax/ay/az are linear acceleration in m/s² with gravity removed.
```

Only events from the players in `ctx.players` are delivered. The Home button is reserved for the
platform (pause, then quit) and never reaches a game. Held buttons are released automatically when a
phone disconnects and when the game is paused, so a game never sees a button stuck down.

## Keyboard fallback (for testing without phones)

| | P1 | P2 |
|---|---|---|
| A | Space | Enter |
| D-pad | arrow keys | W A S D |
| B | `/` | F |
| plus / minus | `=` / `-` | E / Q |

A short tap (under 250 ms) on an A key also fires a medium `swing` (speed 0.55, direction `{0,0,-1}`).
Pressing one of a player's keys in the lobby or library seats that player. `Escape` or `H` is Home.
`M` mutes the console. `L` locks or unlocks the room (a locked room turns away new phones).

## Platform behaviour to know about

- Between the library and your `create()` there is a 3 second how-to screen with a countdown.
- `update(dt)` stops while the game is paused. Timers based on `performance.now()` or `setTimeout`
  keep running, so prefer counting `dt`.
- If `create()`, `update()` or one of your input listeners throws, the platform closes the game, plays
  the fail sound and returns to the library.
- After `finish`, input to the game stops, `update` keeps running for about 0.9 seconds so a final
  flourish can play, then the results screen appears. `destroy()` runs when the players leave results.
- Libraries are resolved by the console's import map (`index.html`): `three`, `cannon-es`, `peerjs`
  and `qrcode` are available, served from `vendor/`. A game may import only those and its own files:
  the page's Content-Security-Policy blocks every other origin (no CDN imports, no `fetch` to other sites).
  To add a library, vendor it and follow `vendor/VENDOR.md` (the import map is allowed by hash, so
  changing it needs a new hash in the CSP).
- Never put player names or any other text from phones into `innerHTML`; use `textContent`. Names and
  colors come from the platform (`ctx.players`) and are fixed, but the habit keeps games safe.

## Testing

- `?demo` on the console URL adds a built-in "Swing Test" game that shows every event live.
- `?games=bowling,tennis` loads exactly those `games/<id>.js` files and ignores `games/index.js`.
- Two browser windows work as two phones. In a phone window, `Space` is A, arrows are the D-pad, `B` is B.
  To fake a swing, run this in the phone window's console:

```js
for (let i = -6; i <= 6; i++) window.dispatchEvent(new DeviceMotionEvent('devicemotion', {
  acceleration: { x: 0, y: 0, z: -25 * Math.exp(-(i * i) / 8) }, rotationRate: { alpha: 0, beta: 0, gamma: 0 } }));
```
