# 3Dfx City (Voodoo Downtown, 1998) – browser port


https://3dfxcity-webgl.exoplanet.workers.dev/

Open `web\index.html` in any modern browser (double-click it). No install, no server, no plug-in.
Needs WebGL2 (Chrome, Edge, Firefox, Safari all have it).

## What this is
The original `3dfxcity.exe` was only a self-extracting ZIP of content for the Newfire Torch browser
plug-in (VRML 2.0 world + a small Java scene script). Nothing in it is native code, so this is a
re-implementation of the *runtime*, using the original assets and logic unchanged:

| Original | Here |
|---|---|
| `bin/*.wrl` (VRML 2.0, PROTOs, Newfire extensions) | `web/js/vrml.js` parser + PROTO/EXTERNPROTO instancing; Newfire nodes mapped to plain equivalents |
| `maps2/*` textures | packed as data URIs in `web/data/tex.js` |
| Torch software/Glide rasterizer | `web/js/main.js` WebGL2 renderer (fog, lights, alpha, billboards) |
| `nfg/scene_manager.java` | ported 1:1 in `runManager()` (building interior/exterior switching) |
| ProximitySensor / TimeSensor / Interpolator routes | automatic doors and animations |
| TouchSensor | click or press Enter at the crosshair |

## Controls
**Keyboard + mouse:** click view to capture mouse · WASD/arrows · Shift run · Click/Enter use doors ·
**M** (or the ☰ button) opens the Options menu · H hides the help. Every option in the menu also has a shortcut key (shown on its row).

**Touch (phones/tablets):** the touch UI appears automatically on touch devices.
- Left side of the screen: put a thumb down for a floating joystick (push to the rim to run).
- Anywhere else: drag to look around.
- Quick tap on a door/counter: use it.
- ☰ button (top right): the Options menu (see below). Tapping the game view closes it.
- Tip: iPhone Safari has no fullscreen API; use Share → Add to Home Screen for a full-screen launch.

## Options menu (☰ / M) – works with touch, mouse and keyboard
Switches are generated from one table in `main.js`, so menu and keys always agree. Settings are remembered (browser `localStorage`).
- **Voodoo2 authenticity** – the master **Voodoo2 mode** switch turns on everything below at once (and back to the defaults when switched off):
  per-vertex lighting (V) · 256-colour palettes (P) · 16-bit textures RGB565/ARGB1555/ARGB4444 (T; palettized textures stay 8-bit, as P8/AP88 on the card) ·
  800x600 4:3 without anti-aliasing (R) · 16-bit dithered output with a 4x4 ordered dither (B) ·
  video-out filter, the Voodoo2's 4x1 horizontal RAMDAC filter (X; the 2x2 "22-bit" filter is a Voodoo3 feature) · depth-based fog (Z).
  By default only per-vertex lighting and palettes are on (they affect the colours, not the sharpness).
- **World**: collision / fly (C; fly with Q/E on keyboard, look + walk on touch) · lighting (L) · fog (G).
- **Display**: render scale (lower = faster on older phones) · fullscreen (F) · keyboard help (H) · reset all options.

## Behaviour fixes over the original scene script
- **Building exteriors are always solid.** The streaming zones that switch a building's interior on/off reach past its outer walls, and the
  original logic hid the exterior inside them; collision followed that, so you could walk through e.g. the angled walls beside the theater doors.
  Collision now ignores the exterior switch (interiors still only collide while loaded). A 24-run walking test into those walls went from 9 clip-throughs to 0.
- **The exterior of the building you are at is never hidden.** For the same reason those walls used to *disappear visually* (you could see straight
  into the lobby) as you walked up to them. Other buildings still stream out as before; from inside each of the six interiors the picture is unchanged.
- **Interiors stay loaded while their door is open.** The original unloaded an interior when you left its proximity zone even if the door was still
  open and showing the inside. The manager now holds the building loaded until that entrance's door cycle (about 7.5 s) has finished.
- **Building lights stay on while the building is streamed out.** Some lights filed under an interior light the outside (the station's front
  spotlight), so the facade and pavement changed brightness as you approached. Their lights are now kept even when the geometry is not drawn.
  Each object takes up to 16 point/spot lights (was 8), and spotlights whose cone misses it are skipped.
- **Mirrored shapes are lit from the correct side.** Their normals pointed inward, so lamps in front of a mirrored wall did not light it
  (the station front was nearly black instead of the yellow seen on the Voodoo2).

## Rebuilding the data files
`build-pack.ps1` regenerates `web/data/*.js` from `extracted/` (PowerShell 5.1, nothing to install).
`extracted/` is the unpacked content of `3dfxcity.exe`.

## Rendering accuracy (calibrated against a Voodoo2 VGA capture)
The look was tuned against a 960x720 capture of the original running on a 3dfx Voodoo2 (analog VGA -> video -> YouTube
compression, so softness, slight colour noise and macroblocking in the capture are not properties of the game).
What was matched, and how it was verified (pixel sampling of capture vs. this viewer at matching spots):
- **VRML97 lighting model**: no global ambient; scoped `DirectionalLight`s plus *global* `PointLight`/`SpotLight`s
  (per spec only directional lights are scoped to their group). Near sidewalks measure ~(86,85,78) here vs ~(95,94,82) in the capture,
  including the warm tint from the park-lamp PointLights. Black level and fog colour (26,26,26) match the capture exactly.
- **Directional lights also act outside their group (at 25 %)**. A second pass over the capture's plaza view showed the buildings
  clearly lit (visible window frames, brick, a pinkish-white statue pedestal) while strict VRML scoping left them nearly black. Letting every
  directional light also reach everything at `tune.farGain = 0.25` brings them in line: building wall 28 here vs 30 in the capture,
  statue pedestal ~99 vs 92, with the lamp-lit ground unchanged. Up to 4 directional + 8 point/spot lights are used per object.
- **Second pass against matched frames (statue plaza, camera pose recovered from the three lamp globes' positions and sizes).** Changes it produced:
  - *Field of view:* `fieldOfView` 0.785 behaves as the **horizontal** angle on a 4:3 view (0.603 rad vertical); treating it as vertical made lamps/statue too small.
  - *Light falloff:* the VRML attenuation polynomial with distances scaled by 0.35 (`tune.attScale`). Per spec, the park lamps (attenuation 1 0.5 0) left grass/pavement at
    about half the capture's brightness (grass 49 vs 85, pavement 63 vs 117); at 0.35 they read 84 and 103-123. Interior ceiling lights (attenuation 1 0.01 0) are unaffected,
    and interior mean brightness (65-100) stays in the capture's 57-78 range. This is an empirical fit, not something recovered from Torch.
  - *Directional lights acting everywhere:* `farGain` 0.25 -> 0.1 (the stronger point lights make up the difference).
  - *Lamp glows:* the sprite's emissive (1,1,1) was being added on top of the texture, turning the pale-yellow halo white; glows/light shafts now keep the texture colour,
    and the halo alpha is scaled to 0.85 (`tune.glowGain`) to match the capture's halo.
  - *One-sided lighting* (like fixed-function hardware lighting) for all meshes: trees come out darker (green 72 -> 44; capture ~18).
- **Per-vertex (Gouraud) lighting** like the Voodoo2 path: reproduces the soft diagonal light/shadow gradients across large polygons (key **V** toggles per-pixel).
- **256-colour texture palettes** (`NfTexturePalette`) applied to textures (key **P** toggles): grass is pure green as in the capture.
- Search-light beams and lamp glows are full-bright sprites; the sweeping beams animate.
- Optional hardware look (all in the Options menu, or via the Voodoo2 mode master switch): 800x600 locked to 4:3 and rendered
  without anti-aliasing, 16-bit textures (ordered-dithered conversion; an assumption, since it is unknown whether Torch dithered), RGB565 output
  with 4x4 ordered dither, the 4x1 video-out filter and depth (W) based fog. These are modelled on documented Voodoo2 behaviour, not measured
  from the capture. The 16-bit output option emulates the framebuffer itself: the buffer clear is dithered too, and every alpha-blended draw reads
  the 565 pixel back, blends in 8-bit, dithers and writes 565 (the shader does the blend; the framebuffer is snapshotted before each blended draw),
  so quantisation compounds per layer as on the card. Check: with it on, 100 % of output pixels sit on the RGB565 grid (it was 53-96 % when
  blending was done after dithering). Not emulated: 16-bit Z-buffer precision, dither subtraction on blend reads, the 256x256 texture cap (no texture here exceeds it).

## Known gaps
- Still different in the plaza comparison: the capture's lamp posts are almost black (ours dark green), its trees are darker/flatter, its brick band behind the statue is
  lighter, and its textures are slightly crisper. Interiors were only compared by overall brightness (poses could not be matched), not pixel by pixel.
- The capture is lossy video, so its smoothing, blocking and crushed shadows are not "authentic" and are deliberately not imitated. Only properties of
  the game's own rendering (levels, fog, lighting, palettes, glow colour) were matched.
- The capture and this viewer could not be compared pixel-for-pixel: the plaza pose was recovered from three lamp globes (position and size), which leaves
  field of view, eye height and distance partly interchangeable, so comparisons are per surface (lawn, pavement, wall, sky) rather than per pixel.
- Torch's exact lighting maths are closed-source; calibration was done visually and by sampling, not by reverse-engineering `NfPlayer.dll`.
- The 1998 web links on `Anchor` nodes are not followed.
- Original sound/DirectInput/Glide paths are not reproduced (the world has no audio).
- Not tested: a real phone or tablet, a real `file://` double-click, browsers other than the one in the development preview, other GPUs.

## Notes on the original format and engine
- **Package:** `3dfxcity.exe` is a PKWARE self-extracting ZIP (1997; ~110 KB stub + ~2.3 MB archive). `3dfxcity torchonly.zip` holds the Torch plug-in installer.
  The world is content for **Newfire Torch**, a late-90s VRML browser plug-in with software and Glide/Voodoo rasterizers; its engine (`NfPlayer.dll`) is closed-source.
- **Proprietary extensions** (`urn:inet:newfire.com:*`): `NfImageTextureEx` (palettized textures), `NfTexturePalette` (five 256-colour palettes; 78 of the 135
  textures use one), `ColliderTransform`, and a `Group` PROTO. The `NFProtos.wrl` fallback they name is not shipped, so ordinary VRML viewers skip or fail on them.
  Here they map to plain textures/groups; colliders are rebuilt from the geometry.
- **Java glue:** `newfire.bonfire` / `newfire.vrml` / `newfire.api` classes (in the Torch installer as `NEWFIRECLASSES.ZIP`). The only logic that matters is
  `scene_manager`: each building PROTO exposes `interior`/`exterior` Switch choices and an `isActive` eventOut from an interior ProximitySensor; the manager combines
  that with the door-zone sensor (`ProximitySensor05-SENSOR` for the theater) to pick one of 15 states x 7 buildings (`LOCS`). State 2 hides the exterior entirely.
- **Doors** are `_anim` Transforms driven by TimeSensor/Interpolator ROUTEs fired by ProximitySensor `enterTime` (automatic) or TouchSensor `touchTime` (click).
  They have no collision, open or closed.
- **Scene facts:** park lamps sit on a 3.5 m / 11.5 m grid around the statue at the origin; a lamp glow is a 1x1 m billboard (twice the globe's diameter) using
  `lampglow.png` (64x64, pale yellow, palettized, ARGB); the world's directional lights mostly have intensity 0.25 and `ambientIntensity 1`; point lights have
  radii of 3-15 m; no texture is larger than 256x256.
- **Lighting is not strictly VRML97 in the capture.** Directional lights behave as if they also reach outside their group, and point-light falloff is much
  gentler than the spec's polynomial for the park lamps (see Rendering accuracy). Torch's real formulas were not recovered.

## Voodoo2 hardware notes (what is modelled and how sure we are)
| Feature | Voodoo2 behaviour | Status here |
|---|---|---|
| Vertex lighting | Torch lit per vertex on the CPU; the card Gouraud-interpolated | modelled (certain) |
| Framebuffer | 16-bit RGB565, 4x4 (or 2x2) ordered dither on write | modelled: dithered buffer clear, and blended draws read the 565 pixel, blend in 8-bit, dither, write |
| Post filter | **4x1 horizontal** filter in the RAMDAC; the 2x2 "22-bit" filter came with Voodoo3 | modelled as a 4-tap horizontal box (exact taps are an approximation; forum sources disagree on details) |
| Dither subtraction | separate feature, reduces dither build-up on blend reads | not modelled (unclear whether Glide enabled it by default) |
| Fog | table indexed by depth (W), not radial distance | modelled (option) |
| Textures | max 256x256, power of two; RGB565, ARGB1555, ARGB4444, 8-bit palette (P8 / AP88) | modelled: palettized textures stay 8-bit; others converted with an *assumed* dithered conversion |
| Resolution | 800x600 was typical for a single card | modelled (option) |
| Z-buffer | 16-bit | not modelled |
| Anti-aliasing | none on a single card | modelled (offscreen target has no MSAA) |

Sources for the filter and texture facts are community threads and tool docs (Vogons, Beyond3D, Glide/TexUS docs), i.e. secondary sources.

## Development log
1. **Analysis:** identified the package/engine/extensions above; chose a browser re-implementation over a VM, a glTF conversion, or a native viewer.
2. **Port:** VRML97 parser with PROTOs, WebGL2 renderer, ROUTE animation, `scene_manager` port, collision, then touch controls and the Options menu.
3. **Voodoo2 options:** first pass with a master switch, then an audit of each option (palettized textures were wrongly 16-bit-quantized; the "22-bit" filter was a
   Voodoo3 feature; 16-bit output now emulates a real 565 buffer; retro mode moved from 640x480 to 800x600). The viewpoint selector was removed on request.
4. **Accuracy passes against the capture** (see Rendering accuracy): lighting scope, field of view, falloff, glow colour/strength, one-sided lighting.
5. **Reported bugs fixed** (see Behaviour fixes): wall clip-through, walls vanishing near the theater, interiors unloading while a door is open. An earlier startup crash
   on touch devices (a `const` used before initialisation) was found and fixed during touch testing.

## Test method
- A temporary local server (PowerShell, with a screenshot-save endpoint) and the development preview browser; removed afterwards, so the deliverable has no scaffolding.
- Collision: scripted walks at the angled walls (24 runs) plus a flood-fill of the walkable area, with the collision rule on/off.
- Scene manager: state logging while walking toward and away from doors.
- Rendering: screenshots, region-mean sampling against the capture, radial glow profiles, and a "% of pixels on the RGB565 grid" check for the 16-bit output.
- Camera pose from the capture: project the known lamp positions and fit them to the three visible globes' screen positions and sizes; the four 90-degree-symmetric
  solutions were told apart by which buildings appear (the developer-info building on the right).
- Pitfalls hit: a frame-sampling filter offset (`fps=1/40` samples at 20 s, 60 s...), reserved-looking PowerShell loop variables, and a browser-tool call limit of ~45 s
  that required running long tests in the page and polling.
