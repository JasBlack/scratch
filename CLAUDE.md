# Scratch

Part of the JAS.BLACK tool family. Static site, no build, no dependencies to install. three.js is in `vendor/`.

- `js/main.js` scene, camera, input, the frame loop, what tools can ask for (`A.ctx`)
- `js/sim.js` the wall on the GPU: height in mm and the coat number at every point, undo tiles
- `js/tools.js` the 18 tools: what each one does to the wall
- `js/wall.js` the wall material: parallax, broken edges, cracks, brick
- `js/carve.js`, `js/carve.glsl.js` sculptures: `Solid` is one shape, `Bricks` the shared memory for what was cut away. `Solid` takes the same `op()` calls as `Sim`, on a flat chart laid over the spot being worked (`chart`, `lay`), so tools need not know which one they cut
- `js/marble.js` draws a sculpture: marches each view ray through the solid. Where several coats share a pixel, every 2nd, 4th or 8th one stands for its neighbours (`gBand`). `uFull` says how full each coarse cell is, for the shade in hollows
- `js/shapes.js`, `js/shape.worker.js`, `js/field.js`, `js/forms.js` the five shapes and 3D models turned into a distance in mm at every voxel. `js/stands.js` which of them float where
- `js/layers.js`, `js/bc1.worker.js` photos packed into one compressed texture array
- `js/hand.js`, `js/grip.js`, `js/held.js`, `js/sleeve.js` the hand, how it grips, what it holds
- `js/arm.js` how the hand and arm reach a spot without going through anything: `find` picks how far the hand turns, leans and holds off, `chain` lets elbow and shoulder give way. Per tool freedom is in `FREE`
- After a cut, `Solid.settle` reads the shape back and `crumble` drops whatever is no longer attached. The brick store doubles when it runs low (`grow`); a cut that does not fit is refused whole, never half made
- `js/start.js` getting 3D and keeping it: honest messages with "try again", the reload after a lost card, the memory plan for phones (`POCKET`, three steps; stored as `lean`), `fit()` and `models()` which shrink pictures to the plan. Chromium refuses a site 3D for two minutes after two losses; Brave with strict fingerprinting gives a context that answers nothing. Phones must stay under about 450 MB of graphics memory with everything damaged, so load models through `models()` and size new textures by `A.quality`
- `js/places.js` the five places: building, light, things in them (`PLACES`)
- `js/gallery.js` the gallery's surfaces and mirror floor. The room is `assets/models/gallery.glb`, its daylight is baked (`assets/tex/gallery_light.webp`, vertices, `assets/env/gallery.hdr`), so moving a wall there means baking again
- `js/body.js` damage on anything that is not the painted wall: scratches, dents, burns, paint, water, broken glass, kept in maps projected flat onto its front, undo by changed rectangles. `Body.under(p)` says what is under the tip
- `js/stuff.js` what things are made of: `STUFF` the materials, `MADE` which part of which model is which (a rule in GLSL where one mesh has several), `LOOK` how each family breaks, in the shader. `js/touch.js` what every tool does to each family: marks, crumbs, sound, jolt
- `js/debris.js`, `js/peel.js` flakes, dust, sparks, peeled sheets
- `js/ui.js`, `js/audio.js` panels, sounds
- `js/record.js`, `js/tap.worklet.js` video. Live, only what you do is logged and the sound kept; on stop the state goes back to the start and the take is replayed in steps of 1/60 s, every one drawn and encoded. `A.take` in `js/main.js` is the snapshot and the replay

Rules
- Wall units are mm, origin bottom left. World units are metres. The wall is 1920, 3840 or 5760 mm wide: read `MM_W`, `MM_H`, `WALL_Y` from `js/space.js` when you use them, never copy them at load.
- A tool's `size` is half the width of its real edge in mm. The mark, the model and the number in the panel must agree.
- `js/poses.js` has the solved grip of most tools and wins over `HOLD` in `js/held.js`. To change one, edit `tools/grips/spec.js`, run the solver there, paste the result, and look at it from four sides. Peel, key, coin and claws still close by themselves:
- A grip in `js/held.js` is where the handle lies in the hand (`dir`, `x`, `c`, `at`) and where each finger goes (`fingers`, `thumb`). `js/grip.js` presses the tool out of the palm and closes the fingers on the real surface, so check it by looking, from the side too. `to2` is where a finger goes when it presses a trigger or nozzle, `bore` is where the spray comes out.
- `c.surface()` is a frame or two old and only knows the wall round the hand. Depth that matters is measured in the shader.
- `css/family.css` and `js/family.js` come from the family kit. Change them there, not here.
- A place has `stands` (where sculptures float), `walk` (how far you may go) and `all` (look round freely). `on.vol` means the hand is on a sculpture: positions there are 2D on its chart, `on.world(on.lay(p))` puts them in the room.
- Plain words in the interface. No em dashes, no emoji, no marketing.
- Every photo, model and sound needs an entry in its JSON file, or it can't ship.
- Anything new that changes the picture has to be in the take: in `A.take.hold()` and `back()` if it is state, a `A.rec?.note()` if it is something the user does. Use `rnd` for chance and `sim.clock` for time, not `Math.random` and `performance.now()`.
- After raw WebGL calls, call `renderer.resetState()`.
- Test addresses: `?q=light|high|ultra&photo=1024|2048&sim=2048&tool=key&place=street|underpass|yard|room|gallery&wall=small|full|mural`. For video: `codec=vp09.00.51.08` where H.264 is missing, `long=640` for a small one
- The bare rim round the paint is see-through (`W.open` in `js/wall.js`): you see the building's own wall with the crust's shadow on it, so no rectangle shows. Marks on the rim must fade out before the panel's edge.
