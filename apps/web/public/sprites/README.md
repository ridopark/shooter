# Sprites

Drop a `manifest.json` in this folder to replace the procedural sprites with pre-rendered 3D sheets.

When `manifest.json` is present, `lib/assets.ts` loads it on startup instead of generating placeholders.

## Manifest format

```json
{
  "zombie": {
    "url": "/sprites/zombie_walk.png",
    "frameW": 128,
    "frameH": 192,
    "frameCount": 8,
    "fps": 12,
    "anchorY": 0.82
  },
  "soldier": {
    "url": "/sprites/soldier_idle.png",
    "frameW": 128,
    "frameH": 192,
    "frameCount": 8,
    "fps": 10,
    "anchorY": 0.82
  }
}
```

Fields:
- `url` - path to the horizontal sprite strip (frames laid out left-to-right, single row).
- `frameW`/`frameH` - dimensions of one frame in pixels.
- `frameCount` - number of frames in the strip.
- `fps` - playback rate. Engine advances based on `t * fps`.
- `anchorY` - vertical alignment (0 = top of frame at y, 1 = bottom at y). 0.8 puts the feet near y.

## Recipes

### Mixamo (free, requires account)

1. Sign in at mixamo.com.
2. Pick a character ("Zombie", "Soldier E", etc.).
3. Pick an animation ("Zombie Walk", "Rifle Aiming Idle").
4. Download as FBX for Blender.
5. In Blender:
   - Import the FBX.
   - Set the camera to top-down at 70 degrees, orthographic.
   - Add a sun light + HDRI for volumetric fill.
   - In Output Properties: resolution 128x192, frame range to cover one loop.
   - Render as PNG sequence.
   - Use ImageMagick to stitch: `convert frame_*.png +append zombie_walk.png`.
6. Drop the PNG here, update `manifest.json`.

### Kenney (free, CC0, no account)

1. Download "Top-Down Shooter" pack at kenney.nl.
2. Strips are already provided.
3. Place directly here, update manifest.

### itch.io packs ($5-20)

Most top-down shooter packs ship as sprite strips already. Look for "8-directional" or "top-down" tags. Drop-in compatible.

### AI-generated

Tools like Scenario or Rosebud can output sprite sheets. Verify transparent background + consistent framing.

## Dev tip

Generated procedural atlases are visible in devtools: `globalThis.__shooter_assets__.assets.zombie.image`. You can right-click > "Open image in new tab" to inspect the atlas.
