# Scratch

Part of the JAS.BLACK tool family. Static site, no build, no dependencies to install. three.js is in `vendor/`.

- `js/main.js` scene, camera, input, the frame loop, what tools can ask for (`A.ctx`)
- `js/sim.js` the wall on the GPU: height in mm and the coat number at every point, undo tiles
- `js/tools.js` the 18 tools: what each one does to the wall
- `js/wall.js` the wall material: parallax, broken edges, cracks, brick
- `js/layers.js`, `js/bc1.worker.js` photos packed into one compressed texture array
- `js/hand.js`, `js/grip.js`, `js/held.js`, `js/sleeve.js` the hand, how it grips, what it holds
- `js/van.js`, `js/street.js` the van that takes damage, the props
- `js/debris.js`, `js/peel.js` flakes, dust, sparks, peeled sheets
- `js/ui.js`, `js/record.js`, `js/audio.js` panels, MP4 export, sounds

Rules
- Wall units are mm, 1920 x 1200, origin bottom left. World units are metres.
- `css/family.css` and `js/family.js` come from the family kit. Change them there, not here.
- Plain words in the interface. No em dashes, no emoji, no marketing.
- Every photo, model and sound needs an entry in its JSON file, or it can't ship.
- After raw WebGL calls, call `renderer.resetState()`.
- Test addresses: `?q=light|high|ultra&photo=1024|2048&sim=2048&tool=key`
