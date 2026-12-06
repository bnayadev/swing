# SWING

SWING is a motion-controlled bowling arcade for one player. Open the console on a laptop or monitor and use a phone as the controller, or play with a keyboard and mouse.

## Play

1. Open the published GitHub Pages site on the laptop. Choose **Fullscreen** to fill the monitor.
2. Scan the console QR code with your phone camera. Open the link in Safari on iPhone or Chrome on Android, then tap **Enable motion** and allow access when prompted.
3. Select **Play bowling** on the console. Hold **A** on the phone, swing underhand, and release **A** to roll. A faster swing sends the ball faster. Tilt the phone left or right relative to how you held it when you pressed **A** to curve the shot. Keep a firm grip on the phone.
4. Use the console arrow buttons or keyboard arrows to move the ball left or right before a shot. Play ten frames and select **Play again** for a fresh game.

For keyboard and mouse play, skip pairing. Aim with **← / →** or the on-screen arrows, then hold and release **Space** or **Hold to bowl**. Holding for about one second charges a full-power roll. The scoreboard shows strikes as **X**, spares as **/**, and cumulative scores once their bonus rolls are known.

## Test locally

From this folder, serve the files with any static HTTP server. For example, with Python installed:

    python -m http.server 8000

Open http://localhost:8000 on the laptop. Test aiming, a held mouse release, a keyboard release, a second roll at the remaining pins, the tenth frame, and **Play again**. HTML modules require an HTTP origin, so serve the files instead of opening index.html directly.

For a physical controller test, use the deployed HTTPS URL. The QR code points back to the console's current origin, so a laptop localhost URL will also say localhost on the phone. Confirm that the console says **Controller connected** and the phone says **Motion is ready**. Try an easy swing, a faster swing, and a tilted release. Close the phone tab and rescan to check reconnection.

## Publish on GitHub Pages

Publish the repository root through GitHub Pages and open the resulting HTTPS URL. All files are served directly with relative paths, including on a repository subpath. There is no build step, application server, or API key.

Internet access is required for the pinned CDN modules. Phone pairing uses PeerJS Cloud for signaling and a WebRTC data channel for controls. If room creation fails, use **Retry pairing**. If a network blocks the controller connection, try putting both devices on the same Wi-Fi or use the desktop controls. Motion data is sent to the console during the session and is never stored by SWING.

## Files

- index.html and console.js provide the game menu, pairing, scoreboard, and console controls.
- remote.html and remote.js provide phone pairing, motion capture, and the A button.
- lane.js contains the original Three.js scenes and cannon-es simulation.
- scoring.js handles ten-pin scoring, including tenth-frame bonus rolls.
- shared.js and style.css contain shared input, room helpers, and styling.
