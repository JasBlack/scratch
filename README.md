# Scratch

A wall with 114 coats of real graffiti photos. Scrape, sand, peel, cut, burn and blast through them. Or carve a floating sculpture: the same coats of paint, all the way round, over a block of marble. Five places: a street, an underpass, a train yard, an empty flat and a gallery. The cars, drums, doors and everything else in them take damage too. Add your own photos as the top coats.

Address: https://scratch.jas.black

## Use

- Drag to work the tool. `W` `A` `S` `D` or the arrow keys walk, shift walks faster. Next to a sculpture, `A` and `D` go round it. Wheel zooms, right drag looks round, space drag moves. On a phone, two fingers move and zoom, and go round a sculpture.
- Tool sizes are the real size of the blade, bit or fingers, and the mark is as wide as the tool.
- The wall is 1.9, 3.8 or 5.8 m wide.
- Sculptures: pick one of five shapes, or add your own 3D model (GLB, glTF, OBJ, STL, PLY or FBX, or drop it on the page). It is made solid, about 70 cm tall, and painted like the wall. Its colours and textures are not used. In the gallery all five float at once.
- Right click a slider to reset it.
- `Z` undo, `R` new wall, `X` next thing to work on, `P` next place, `0` the whole wall, `V` record, `I` save a picture, `H` hide the panels.
- Save makes a PNG without the hand. Record makes an MP4 (H.264) and needs a current Chrome, Edge or Safari.
- A recording keeps what you do, up to two minutes. When you stop, the take is done over and drawn frame by frame, so the video is a steady 60 frames a second even if the page ran slower. Writing takes a while; press `V` or `Escape` to cancel it.
- Your photos and models never leave the browser.

## Run

No build step. Serve the folder and open it:

```
python3 -m http.server
```

Needs WebGL 2. Phones get a lighter plan of their own, and step down by themselves if the browser runs out of graphics memory. Under "more", detail can be set to light, high or ultra.

## Credits

Photos, models and sounds are by other people, under CC BY and CC0, apart from a few models and the breaking glass, made here. The full list is under more, credits. The code is MIT.
