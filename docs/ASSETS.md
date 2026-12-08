# Asset catalogue (3D-2, partial)

Rule: only assets whose license was read on the source page **and** in the file shipped inside the pack are listed as "chosen".
Everything is CC0 1.0 unless noted. Download and hash check: `bash tools/fetch_assets.sh` (unpacks to `web3d/assets/`, git-ignored).
Playground: `python3 -m http.server 8000 --directory web3d`, then http://localhost:8000/playground.html (3 people, a horse, a cow and a sheep walking on flat ground, FBX loaded with the vendored FBXLoader).

## Chosen and verified

| Category | Asset | Source | License evidence | Format | Content | Fit |
|---|---|---|---|---|---|---|
| Humans | Ultimate Animated Character Pack (Quaternius) | https://opengameart.org/content/animated-characters-pack | page says CC0; Quaternius page says CC0 | FBX, OBJ, Blend | 52 FBX, shared rig, animations include Idle, Walk, Run, SitDown, PickUp, Victory, Defeat, Shoot_OneHanded | low. Modern, fantasy and soldier characters, no thobe or ghutra. Usable as a base with recolour |
| Humans | LowPoly RPG Characters (Quaternius) | https://opengameart.org/content/lowpoly-rpg-characters | page says CC0; `License.txt` in the zip says CC0 1.0 | FBX | 12 fantasy characters | low |
| Animals | Farm Animals (Quaternius) | https://opengameart.org/content/lowpoly-animated-farm-animal-pack | page CC0; `License.txt` in zip CC0 1.0 | FBX, OBJ, Blend | Cow, Horse, Llama, Pig, Pug, Sheep, Zebra. Clips: Walk, WalkSlow, Run, Idle, Jump, Death | medium. Horse, cow, sheep usable now |
| Animals | Animal Pack Vol.2 (Quaternius) | https://opengameart.org/content/animated-animales-low-poly | page CC0 | FBX | Cat, Dog, Eagle, Piranha, Wolf | dog only |
| Animals | Animals Pack (Quaternius) | https://opengameart.org/content/5-low-poly-animals | page CC0 | FBX | bird, Chick, Fish, Red Fox, Whale | chick only |
| Nature | Nature Pack Vol.3 (Quaternius) | https://opengameart.org/content/lowpoly-nature-pack | page CC0 | FBX | Bush, Grass, Rock, Tree (13 models) | rocks yes; trees are not date palms |
| Crops | LowPoly Crops Pack (Quaternius) | https://opengameart.org/content/lowpoly-crops-pack | page CC0 | FBX | 102 models, growth stages (the pack lists Apple, Bamboo, Beet ...; wheat and date palm not checked) | medium |
| Buildings | LowPoly Medieval Village Pack (Quaternius) | https://opengameart.org/content/lowpoly-medieval-village-pack | page CC0; `License.txt` in zip CC0 1.0 | FBX | 44 models: House 1-4, Mill, Blacksmith, Stable, Inn, Bell Tower, props (Bag, Bags ...) | low for look (European) but fine as placeholders: mill, smithy, stable, props |
| Ground textures | ambientCG Ground061 "Lightly Wet Sand" | https://ambientcg.com/view?id=Ground061 | https://docs.ambientcg.com/license/ says all assets CC0 | JPG PBR maps, 1K zip | sand | good |
| Ground textures | Poly Haven sand_01, rock_01, coast_sand_rocks_02 | https://polyhaven.com/a/sand_01 | https://polyhaven.com/license says all assets CC0 | JPG/EXR via API | sand, rock | good (not downloaded yet) |
| General | Kenney game assets | https://kenney.nl/support | support page: all assets on the asset pages are CC0 | glTF, OBJ, FBX | not browsed for desert items yet | unknown |

## Seen but NOT used (license not fully verified or not CC0)

- Poly Pizza camel by jeremy and by Poly by Google (https://poly.pizza/m/9mu4MbU4QtJ): listed as Creative Commons Attribution, so it would need credit. Version of the CC-BY license not read. Not used.
- Camel models on pixor.art, codelove.in, innerscene.com and similar sites advertise CC0, but I only saw search snippets and did not verify the original author or the license text. Not used.
- three.js sample characters (Soldier.glb, Xbot.glb): one report says the Soldier is a Mixamo model credited as CC0, so the license is disputed. Not used. https://github.com/sceneview/sceneview/issues/4586
- KayKit packs (https://kaylousberg.com/game-assets/characters-adventurers): license text not read. Not used.

## What is not done (acceptance criteria not met)

- Fewer than 3 verified options in humans (2, neither Arabian), animals (no camel, goat, donkey; chicken only as a chick), buildings (no tent, mosque, majlis, suq stall, well or falaj), props (jars, baskets, carts not found), audio (not researched at all).
- No polygon counts recorded, no per-asset fit rating beyond the short note above.
- Terrain code (heightmap, chunked LOD): not catalogued. three.js itself is MIT and its examples include noise helpers, but I did not read them.
- The playground shows characters without their textures (FBX texture links are not resolved), so they look dark. Scale per species is normalised to a fixed height, so the horse looks small next to the cow.
- Only Chrome with software GL was tested.

## Generated textures (3D-3, partial)

`python3 tools/gen_textures.py --seed 1 --size 512` writes 13 seamless PNGs to `web3d/textures/` (sand light and dark, packed earth, gravel, rock, dry grass, field soil, cracked mud, mud-brick, plaster, wood planks, goat-hair stripes, rug). Standard library only, no external images, same seed gives the same bytes. `python3 tests/test_textures.py` checks that opposite edges match and that output is reproducible. Contact sheet: `docs/textures-sheet.png`.

## Crowd demo (issue #14)
`web3d/crowd.html?people=3000&animals=1500&lod=40&dist=90`: vertex-animation textures baked at load from the Quaternius FBX (CC0, listed above), instanced with two LODs. Software-GL measurement (1 vCPU, no GPU, NOT representative): 3000+1500 = 11.4 fps, JS 3.8 ms/frame, 5.8M tris. 30 fps on real hardware is unverified.

## Buildings and props (issue #15)
`web3d/buildings.js` + `web3d/gallery.html`: 18 procedural types (tent, house, mosque, majlis, stall, well, channel, mill, oven, smithy, salt pan, field, palm, acacia, granary, road, flag, lantern), 35 instances. Source: code in this repo (three.js primitives); textures from `tools/gen_textures.py`. No third-party asset was used, so no extra licence. Measured gallery: 3.3k tris, 24.6 fps in software GL (1 vCPU, no GPU, not representative).

## Static batching (issue #15, point 4)
`web3d/world.html` bakes all static building meshes (696 buildings) into 27 merged meshes, one per material. The original meshes stay hidden in the scene only so clicking a building still works. Measured in headless Chrome with software GL (seed 42, 1000 people): draw calls 1311 to 70. Triangles 85k to 98k, because the merged meshes are no longer frustum-culled. Real-GPU FPS is not measured here. Buildings added later by the build animation are not merged. Moving parts (smoke, flags, water) are not used by this viewer.

## Research pass 2 (issue #12): camel and wind audio
Read on the pages on 26 Nov 2026. Nothing was downloaded or added to the repo.

| Category | Asset | URL | License evidence | Verdict |
|---|---|---|---|---|
| Animals | "Low Poly Camel - Rigged & Animated" by mem1nce | https://mem1nce.itch.io/low-poly-camel-rigged-animated | The page says the base mesh was made with Meshy AI and is "CC BY 4.0" (attribution needed). It lists 5 in-place clips (Walk, Run, Idle, Eat, Death) and FBX/GLB/BLEND files. The page does not state a separate license for the author's retextured, rigged files, and it does not give a polygon count in the text I read. | Candidate only. Needs attribution and the final file license confirmed on the download. AI-assisted model. Not used. |
| Audio | SFXMint "Steady Desert Wind" (20.3 s loop, WAV) | https://sfxmint.com/sounds/desert-wind-03 | Page says CC0 1.0, no attribution, commercial use allowed. | Verified on the page; usable. Not yet added. |
| Audio | OpenGameArt "Wind" | https://opengameart.org/content/wind | Page shows CC0; the author name is blank in the text I read. | Likely usable; author not confirmed. Not used. |
| Audio | OpenGameArt "wind whoosh loop" | https://opengameart.org/content/wind-whoosh-loop | Page shows CC0; it is derived from "Loopable Dungeon Ambience" (not checked). | Not used until the source license is read. |

Still not researched: call to prayer (needs a recording with clear rights and respectful use; I did not look for one), livestock sounds, goat, donkey, tent, mosque, majlis models. The issue's acceptance criteria (3 options per category, polygon counts, hash-checked fetch script) remain unmet, so #12 stays open.

## Villagers in `world.html`

These replace the Quaternius VAT people from #60/#61 in `world.html` (`vat.js` and the Quaternius pack are still used by `crowd.html`). Road walking (#63), the 0.5-unit person scale (#62), distance enlargement (`pboost`, #65) and terrain (#68) are kept.

| Piece | Source | License | In the public repo? |
|---|---|---|---|
| Character meshes (7 body types: man, sheikh, old man, woman, old woman, boy, girl) | generated in code, `web3d/characters.js` | project code, no third-party asset | yes |
| Prayer cycle, floor sitting, sleeping poses | authored in code, `web3d/characters.js` | project code | yes |
| Motion clips (idle, walk, run, carry, give, pick up, lift, crouch, gesture, greeting, cheering, sitting upper body) | Mixamo, files listed in `web3d/rig.js` (`CLIPS`) | Adobe Mixamo terms: royalty free in games; raw files must not be redistributed ([Adobe FAQ](https://helpx.adobe.com/au/creative-cloud/faq/mixamo-faq.html), [forum FAQ](https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775), read through search summaries, not the full terms) | **no** |

No Mixamo character is used (Adam and Timmy were rejected); only the T-pose joint orientations of the skeleton the clips were exported on are read.

**Build step, needed before deploying:** `node tools/bake_anims.mjs` (reads `/var/www/ruyati-games-data/files/mixamo/`, writes `web3d/assets/anim.json`, about 130 KB, git-ignored). It keeps only the rotations of 20 joints and the hip height. The site then serves that file; without it `world.html` falls back to dots.

**Search for ready-made characters (2026-12):** one web search for CC0 rigged characters in thobe or hijab found only paid models (CGTrader, TurboSquid). The Quaternius packs above have no Arabian dress. Mixamo's library and auto-rigger, VRoid Studio and ActorCore were not tried: they need a login or a desktop app. A better model can replace the code-built mesh later; the clips and placement stay.

Screenshots: `docs/characters.png`, `docs/world-villagers.png`, `docs/world-villagers-prayer.png`.

**Performance:** full mesh within 30 scene units of the camera (at most 260 people), low-poly mesh to 320, dots beyond. Two InstancedMeshes per body type, skinning in the vertex shader. Measured about 0.5 ms of JavaScript per frame for 1000 people and at most about 480k triangles for people. Frame rate on a real GPU is **not measured** (the server has software GL only).

**Limits:** no clip exists for hoeing, drawing water, milking, weaving, baking or the adhan (closest clip used, see `anim_map.js`); sleepers are indoors and not drawn up close; people can pass through buildings on the way; no cross-fade between clips; the prayer direction is one arbitrary map direction (the map has no compass).
