# LIGHTS OUT — Art Style Guide

**Look:** a cozy-spooky storybook. Transparent watercolour on cold-press paper. It is a moonlit house at bedtime: cool blue-violet night everywhere, with warm lamp-orange light where people are. The game should feel like a picture book you can play. It should never look grim or gory.

All 2D art is painted in code with the `claude-drawing` watercolour library (numpy + Pillow, no image models). Sources live in `art/src/*.py`; exports go to `public/art/`. Run `python art/src/build_all.py` to rebuild everything.

## Palette

| Role | Name | Hex |
|---|---|---|
| Night sky, deep shadow | Midnight indigo | `#232d66` |
| Moonlit wash | Moon blue | `#3a4c9a` |
| Soft night | Periwinkle | `#8b9bd6` |
| Moon, paper highlight | Moon cream | `#f6ecd2` |
| Paper | Paper | `#fbf8f1` |
| Lamp light (accent #1) | Lamp orange | `#f2a03d` |
| Warm glow | Honey | `#f6cf7a` |
| Seeker / danger accent | Torch red | `#d9573f` |
| Hider / safe accent | Sage | `#86a883` |
| Ghost | Ghost teal | `#7fd1c7` |
| Ink line | Sepia ink | `#3b2f3a` |

Character pyjama colours (the same 8 colours as `CHAR_COLORS` in `client/game/characters.ts`): `#f2a65a #6fb3e0 #e07a9a #8fd18b #c49be8 #f2d35a #5ad1c4 #e8e2d6`.

## Rules

1. **Two temperatures.** The night is cool (indigo and periwinkle) and the light is warm (orange and honey). Each picture gets at most one warm focal point.
2. **Watercolour behaviour.** Use soft wet edges, darker dried rims, granulation in the blues, and a few splatters. Leave some paper white for light.
3. **Ink is light.** Use a thin sepia line only where shapes need defining (icons, faces). Never use a heavy black outline.
4. **Faces are simple.** Dot eyes, a tiny mouth and round cheeks. Characters are chunky "night-owl kids" in pyjamas with a torch badge.
5. **Textures are low contrast.** Tileable game textures stay within about ±8% brightness so they never fight the lighting. In-game, they multiply over the room colours.
6. **Readable small.** Icons must read at 48 px: one silhouette, one accent colour, and a paper-white rim.
7. **Original only.** Do not reference other games' characters, logos or art.

## Typography

- **Display:** the painted LIGHTS OUT wordmark (`public/art/logo.webp`).
- **UI:** a system rounded sans (`ui-rounded, "Nunito", system-ui`), set bold for buttons.

## Budgets

- Each WebP must be under 300 KB.
- All of `public/art/` together must be under 5 MB.
- Textures are 512×512 and seamless.
