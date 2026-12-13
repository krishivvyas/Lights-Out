# LIGHTS OUT — Art Style Guide

**Look:** a grainy picture book. Big flat shapes cut like paper and filled with a dry, chalky brush. Strong, happy colours under a cobalt night sky. Spooky in a "giggling under the blanket" way, never grim.

Everything is painted in code with the `claude-drawing` skill's **Grainy Picture Book** brushes (`GrainBook`, numpy + Pillow, no image models). Sources are in `art/src/`, exports go to `public/art/`. `python art/src/build_all.py` rebuilds everything.

## Palette (`art/src/common.py`, mirrored as CSS variables in `client/index.css`)

| Role | Hex |
|---|---|
| Night, panels, deepest shadow | `#0a1f4d` `#071634` |
| Cobalt sky | `#0a2a60` `#0763bd` `#0f4fae` |
| Vermilion: danger, seeker, roof walls | `#ec3f22` |
| Mustard: light, main button, stars | `#f8cb50` |
| Teal `#12b0a2` · Pink `#ef5d8c` · Sky `#7cb9ee` | second voices |
| Cream: paper, rims, text on dark | `#fbf0d6` |
| Ink: eyes, text on light | `#1c1226` |

Pyjamas (`CHAR_HEX`, same order as `COLOR_HEX` in `client/ui/art.ts`): `#f58a25 #2f86e6 #ef5d8c #48a857 #8a5bd6 #f3c02c #12b0a2 #f6ead0`.

## Rules

1. **Shapes, not outlines.** Forms are separated by colour. Sprites get one thin night-coloured rim so they stand out on any floor; stickers (icons, emotes) get a cream rim.
2. **Shade darker and cooler, light warmer.** No grey shadows, no black.
3. **Grain everywhere, softly.** Chalk streaks follow the form. Textures that tile stay quiet so they never fight the lighting.
4. **Faces:** big white eyes with dark pupils, round cheeks, tiny mouths.
5. **Corners are cut by hand.** Nothing is perfectly square, in the art or in the interface.
6. **Readable at 48 px.** One silhouette per icon.
7. **Original only.** No other game's characters, logos or art. No fonts: the letters in the wordmark and the comic words are our own shapes.

## Animation

Hand-drawn frames first, puppet motion second.

- **Kids:** 67 poses per colour (`kid.py`, `sprites_kid.py`): six-frame walks in three directions with and without a torch, idle, blink, glance, yawn, talk, laugh, poke, jump, crouch, cheer, shush, dizzy, ghost. Walk frames are locked to footfalls.
- **Hats** are a separate sheet (`hats.py`) so any kid can wear any hat. They ride the head on a spring and lag a little behind.
- **Squash and stretch** on top: anticipate, overshoot, settle.
- **Transform:** crouch → spring up in a thin spin → ring of paper puffs → the object springs up tall and thin, then plops into shape.
- **Particles** are solid little pictures (`fx.webp`) that shrink away. They do not fade to grey.
- **Less movement** (a setting, on by default when the device asks for reduced motion) stops shaking, loops and spins. Nothing important is told by motion alone.

## Files

| Script | Makes |
|---|---|
| `grain.py`, `common.py` | the brushes, the palette |
| `kid.py`, `hats.py`, `sprites_kid.py` | kid rig, hats, the eight kid sheets and `client/game/kid-frames.json` |
| `sprites_props.py`, `sprites_furniture.py`, `atlas.py` | object sheets and their JSON |
| `textures.py` | floors, walls, grass, rug, windows, wall decor, paper grain |
| `icons.py` | icons, emotes, awards, role cards, portraits, particles |
| `logo.py` | wordmark letters, comic words, app icons |
| `keyart.py` | the layered home scene, share card |

Budgets: each file under 300 KB, all of `public/art/` under 5 MB.
