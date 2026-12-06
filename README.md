# SWING

SWING is a motion-controlled party arcade that runs in the browser. Open the console on a laptop or
TV, scan the QR code with up to four phones, and every phone becomes a Wii-style motion controller.
Pick a game, swing, and play. No install, no server, no API keys.

## Play

1. Open the published site on the laptop or TV and choose **Fullscreen**. Click once anywhere to turn on sound.
2. Scan the QR code with your phone camera (Safari on iPhone, Chrome on Android). Tap **Tap to start**
   and allow motion access. Each phone gets a color and a name: P1 red, P2 blue, P3 green, P4 yellow.
3. When everyone is in, press **A** on any phone to open the game library.
4. Move with the D-pad, press **A** to start. Each game shows how to play for 3 seconds, then begins.
5. **Home** on a phone pauses the game. Press Home again to quit to the library, or **A** to resume.

No phone? Keyboard players: **P1** uses Space and the arrow keys, **P2** uses Enter and W A S D.
Press one of your keys in the lobby to sit down. A short tap on Space or Enter counts as a medium swing.
Full key list in [PLATFORM.md](PLATFORM.md).

## The controller

Hold the phone upright. It has a D-pad, a big **A**, **B**, plus, minus and home. Every press clicks and
vibrates for 15 ms on phones that support vibration (iPhone does not). Swing detection runs on the phone
and the console receives one clean swing event with a speed and direction per swing.

## Test locally

Serve the folder with any static server, for example:

    python -m http.server 8000

Open http://localhost:8000 for the console. Two more browser windows can act as phones: open the room
link shown under the QR code. `?demo` adds a Swing Test game that displays every event live.

Motion sensors need HTTPS, so a real phone test needs the deployed site (or a tunnel). The QR code points
at whatever address the console was opened from.

## Publish on GitHub Pages

Publish the repository root. Everything uses relative paths, so it works on a repository subpath, and there
is no build step. Internet access is needed for the pinned CDN modules (three.js, cannon-es, PeerJS, QRCode).
Pairing uses PeerJS Cloud for signaling and a WebRTC data channel for controls. Motion data goes straight to
the console during the session and is never stored.

## Files

| | |
|---|---|
| `index.html`, `console.js` | The console: lobby, library, how-to countdown, game runner, pause, results |
| `remote.html`, `remote.js` | The phone controller: buttons, D-pad, motion, feedback, reconnecting |
| `net.js` | The room: PeerJS pairing, four player slots, reconnecting phones to the same slot |
| `input.js` | Phones and keyboard become `button`, `swing` and `motion` events; scoped per game |
| `swing.js` | Swing detection: raw motion in, one `{ speed, direction }` event per swing out |
| `sfx.js` | Sound effects synthesized with Web Audio (no audio files) |
| `library.js` | Loads `games/index.js` and checks each game against the contract |
| `shared.js`, `style.css` | Constants and the platform styles |
| `demo/swing-test.js` | Built-in test game |
| `games/` | The games. Contract in [PLATFORM.md](PLATFORM.md) |
