# Scratch

Part of the JAS.BLACK tool family. Static site, no build, no dependencies to install. three.js is in `vendor/`.

- `js/main.js` scene, camera, input, the frame loop, what tools can ask for (`A.ctx`)
- `js/sim.js` the wall on the GPU: height in mm and the coat number at every point, undo tiles
- `js/tools.js` the 18 tools: what each one does to the wall
- `js/wall.js` the wall material: parallax, broken edges, cracks, brick
- `js/layers.js`, `js/bc1.worker.js` photos packed into one compressed texture array
- `js/hand.js`, `js/grip.js`, `js/held.js`, `js/sleeve.js` the hand, how it grips, what it holds
- `js/places.js` the four places: building, light, things in them (`PLACES`)
- `js/body.js` damage on anything that is not the painted wall: scratches, dents, burns, paint, broken glass (`STUFF` is what a thing is made of)
- `js/debris.js`, `js/peel.js` flakes, dust, sparks, peeled sheets
- `js/ui.js`, `js/audio.js` panels, sounds
- `js/record.js`, `js/tap.worklet.js` video. Live, only what you do is logged and the sound kept; on stop the state goes back to the start and the take is replayed in steps of 1/60 s, every one drawn and encoded. `A.take` in `js/main.js` is the snapshot and the replay

Rules
- Wall units are mm, origin bottom left. World units are metres. The wall is 1920, 3840 or 5760 mm wide: read `MM_W`, `MM_H`, `WALL_Y` from `js/space.js` when you use them, never copy them at load.
- A tool's `size` is half the width of its real edge in mm. The mark, the model and the number in the panel must agree.
- `css/family.css` and `js/family.js` come from the family kit. Change them there, not here.
- Plain words in the interface. No em dashes, no emoji, no marketing.
- Every photo, model and sound needs an entry in its JSON file, or it can't ship.
- Anything new that changes the picture has to be in the take: in `A.take.hold()` and `back()` if it is state, a `A.rec?.note()` if it is something the user does. Use `rnd` for chance and `sim.clock` for time, not `Math.random` and `performance.now()`.
- After raw WebGL calls, call `renderer.resetState()`.
- Test addresses: `?q=light|high|ultra&photo=1024|2048&sim=2048&tool=key&place=street|underpass|yard|room&wall=small|full|mural`. For video: `codec=vp09.00.51.08` where H.264 is missing, `long=640` for a small one
