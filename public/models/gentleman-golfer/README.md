# Gentleman Golfer

A standalone 3D character built from the supplied reference, with individually named, editable parts. The game's main menu uses him beside the golf bag, with hands floating clear of the body, the hat hidden for now, and a slow breathing idle. The hat remains a separate accessory in the source model.

- `gentleman-golfer.blend` — editable Blender scene, with the character and a separate studio collection. Textures are packed into the file.
- `gentleman-golfer.glb` — portable character with embedded textures, suitable for Blender, Three.js and other glTF-compatible tools.
- `front.png`, `three-quarter.png`, `side.png`, `back.png` — rendered views of the exported model.

Open [the interactive preview](http://127.0.0.1:5173/gentleman-golfer-preview.html) while the project's Vite server is running. Rotate the character, hide individual parts, or use **Separate the parts** to spread them apart.

## Separate parts

The hierarchy has 17 groups: body skin, brown base, knitted vest, shirt collar, vest neckline trim, hat, left/right eyebrows, left/right eyes, left/right moustache lobes, left/right hands, nose, bow tie and shirt button.

The hat crown, rolled hat band and brim are individual meshes inside the Hat group. The bow tie wings and knot are individual meshes inside the Bow tie group. The button rim and centre are also separate meshes. Materials are named and can be recolored independently.

The model is approximately 2.525 units tall. GLB uses metres, Y up and +Z forward. Blender imports it with Z up. There is no skeletal rig; the separate objects are suitable for accessory swaps and simple object animation.

## Source and rebuilding

- `src/characters/gentleman-golfer.js` constructs the character and exposes `parts` and `setExploded(amount)`.
- `scripts/generate-gentleman-textures.py` creates the fabric maps (Python, Pillow and NumPy).
- `node scripts/export-gentleman-golfer.mjs` rebuilds the self-contained GLB.
- Run `scripts/render-gentleman-golfer.py` with Blender in background mode to rebuild the `.blend` scene and renders.
