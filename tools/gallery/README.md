# The gallery room

How `assets/models/gallery.glb`, `assets/tex/gallery_light.webp` and `assets/env/gallery.hdr` were made. Not loaded by the site.

- `room.py` the room, `light.py` the light, `bake.py` renders the daylight in Blender (Python module `bpy`), `export.py <walls> <vertices>` cleans it up (needs `numpy`, `scipy`, `Pillow`, `pyoidn`) and writes `gallery_raw.glb` and `scale.json`
- then `gltf-transform weld` and `gltf-transform meshopt --level high --quantize-position 16 --quantize-texcoord 14 --quantize-normal 10` into `assets/models/gallery.glb`
- `LIGHT` in `js/gallery.js` is the number in `scale.json`. Last run: `export.py .55 .82`
