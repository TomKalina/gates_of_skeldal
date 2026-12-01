# Port audit: native C vs TypeScript web port

Snapshot of how far `web/` is from a 1:1 port of the original game (`game/*.c`), taken on 2026-11-30 at `ts-port/21-krypta-rovenska`, last updated on 2026-12-01 after phase 15.

Method: every original source file was read side by side with its web counterpart, one area at a time, and each status was judged from the code (call sites included), not from file names. A sample of the claims was re-checked by hand (unwired modules, hard-coded flags and colours, `main.ts` world wiring). Rendering gaps were also checked against native screenshots (see [Native comparison](#native-comparison)).

Status legend:

- **DONE**: faithful port, reachable from the running game.
- **PARTIAL**: exists and runs, but behaves or looks different (the notes say how).
- **UNWIRED**: port code exists and is tested, but nothing in the running game (`index.html` → `src/main.ts`) calls it.
- **MISSING**: no counterpart.
- **N/A**: not needed (dead code in the original build, standalone DOS tools, copy protection).

## Summary

| Area | Original files | State |
|---|---|---|
| 3D view and chrome | `engine1.c`, `engine2.c`, `builder.c`, drawing in `interfac.c` | DONE. The 3D view is a software port of the original renderer and matches the native game pixel for pixel at every compared position (50 positions, all 0.0%); walk/turn transitions, spell and weapon MGIF animations, special textures, halucination, the screen shake, other party groups, stoned and invisible monsters, score numbers, niches, the boat, `check_autofade`, true seeing, `set_blind`, labels in scene order, the original cursors, sparkles and the rune message are drawn, and `global_anim_counter` steps on every `redraw_scene` C does. Note: the boat background of the walk zoom is dead code in the remake. |
| Inventory, items, chargen | `inv.c`, `chargen.c` | DONE. Inventory screen (the `build_items_wearing` figure with the stoned and invisible variants, compared natively), chargen (type_text_v2 name editor, button locks, default names, delete mode, per-slot wheel, message-box questions), equip rules with the demon and stoned guards, food/water, potions and magic food, quiver, COMBITEM, weight, `do_items_specs`, gold, bonus spending, all four pick regions with the EX_BAG_EXTENDED scoop, shops and the flute bar. |
| Game loop and world | `realgame.c`, `skeldal.c`, `clk_map.c`, `specproc.c`, `macros.c`, `ach_events.c` | DONE with notes. The full macro VM (MA_PLAYA suspends the list and the calling step until the video ends), sector types, per-map state, `sanitize_map`, `calc_game` in C order, the C timer list with `wire_main_functs`/`unwire_main_functs`, the game clock and survival, rest, dialogs and shops from macros and monsters, split groups, teleports, the end of the game, autosave, the story file, niches, music and sound, the complete `game_keyboard`, `clk_fly_cursor`, `clk_enter`, `clk_touch` with the sprite box, all four map procs, and the language and adventure config. Notes: a game session returns to the menu instead of quitting. Every in-game screen dispatches its clicks through C's click tables with `game_clk_map` as the global map. |
| Enemies | `enemy.c` | DONE with notes. Monsters are loaded, drawn 1:1 and walk, watch, track members, fight, knock members back, drop and pick items, teleport, run their specprocs, spread and hear noise, follow `send_mob_to` paths (MA_GOMOB), loop walk samples with the per-map A_MOBSND table and respawn; state and paths are saved. Notes: console summons (`load_enemy_to_map`) are not ported (debug console). |
| Combat | `souboje.c` | DONE. Programming bar, initiative, melee, throwing and shooting, magic, monster attacks and casting, damage, death with the global events, experience, flight (single and group), fear (`StrachPostavy` with its 200 ms steps), dead stoned members dropped at round end, groups by sector, the view jumping to the acting member, weapon swings, the boat flee, the battle global events and `PodporaStitu` behind EX_SHIELD_BLOCKING. |
| Magic | `kouzla.c` | DONE with notes. `game/magic.ts` ports the whole spell interpreter, casting, targets, specials, demons, timers and save/load; `game/rune-bar.ts` and `dungeon-view.ts` port the rune/power bar UI and the automap teleport target. Single-member teleports and summons work with split groups. True seeing walls, ghost walls and `set_blind` are drawn since phase 10. |
| Dialogs and screens | `dialogy.c`, `kniha.c`, `automap.c`, `globmap.c`, `menu.c`, `setup.c`, `console.c` | DONE with notes. Main menu, intro, credits, the end of the game, MGIF videos with sound, automap with notes, world map with travel, book, settings, message boxes, the status line, NPC dialogs (ask-who, dark screen, sleep, shops, mob dialogs, op 161 animations) and shops match the native screens and were tried in the browser. Notes: the debug console is not ported; the CRT filter setting is stored only; no shipped dialog uses op 161. |
| Save, sound, misc | `gamesave.c`, `sndandmus.c`, `lang.c`, `advconfig.c` | DONE with notes. Savegames work like the remake's `gamesave.c` (one localStorage entry per save file, save/load screens, story, autosave with cleanup; MAGLOB_AFTERSAVE is never sent, like the remake, whose only sender is the unreachable `save_it`) and hold the whole S_SAVE content and the temp storage of every visited map as JSON. Sound is a 1:1 port of `sndandmus.c` and the SDL mixer, mixed in an AudioWorklet like the SDL audio thread. `lang.c` (string tables, intro subtitles, book and title files, gfx.ddl) and `advconfig.c` (default map, patch file, save folder) are ported. Notes: the native binary .SAV format is not written or read; MUS files are fetched over HTTP, prefetched when a map loads (level text 0 before entering, MA_MUSIC and end-game playlists in the background), the first playlists of the maps its MA_LOADL macros can enter, of a hovered world map place, of the map of the save selected on a load screen and of the start map during the intro and chargen in the background, and the menu playlist while the intro plays. |
| Not needed | `chargen2.c`, `dlglib.c`, `wizard.c` (not in the CMake build), `transav.c`, `encrypt.c`, `gen_stringtable.c`, `serial.c` (tools) | N/A |

### Cross-cutting findings

1. **The real game wires the map view, the inventory, monsters, combat and map scripting.** `main.ts:enterDungeon` passes items, enemy templates, sounds and a `script` world (map file, system texts, map store, global flags) to `runDungeonView`. Consumables, gold and every engine path run in the real game; the `krypta.html` demo keeps its own synthetic macro path.
2. **Written but unwired modules** (imported only by their tests): `game/savegame.ts`. `game/dialogs.ts` and `game/shops.ts` are wired since phase 5. `game/spells.ts` and `video/mgif.ts` are now used by the magic system (`video/mgif-play.ts` decodes frames) and the video player (`video/video-player.ts`).
3. **Duplicate logic consolidated:** the unwired `inventory-logic.ts` and `stats.ts` were removed; weight lives in `fighters.ts` (`calculateWeight`, `weightDefect`), the quiver shortcut in `party.ts:depositItems`, the food/water clamps in `recalcFighter`/`clampToVlastnosti`.
4. **`Character` carries lives, mana, stamina, food and water** (optional, defaulting to the maximum), written back from fighters and saved.
5. **Global game flags and `texty[]` are complete.** `ScriptGlobals.flags` is the 32-byte `_flag_map` (MA_ISFLG/MA_CHFLG, saved). Engine texts read `texty[]` from POPISY.ENC (patched by `ui.csv` with `?lang=`), including the stat sheet, chargen and item requirements; the only literals left are those C hard-codes too.
6. **Map state persists in memory and in the save** (`game/map-state.ts`): doors, items, switches, sectors, mobs, automap, delayed actions, macro states and codelocks. Main-menu, in-game and death-screen load enter the saved map file. Saves are JSON entries in localStorage, one per save file, not the binary S_SAVE/.SAV format.

## Prioritized gaps

Ordered by impact on playing the game from start to finish and on the 1:1 look. Everything below either cannot be made 1:1 in a browser or is left on purpose.

1. **Input structure**: every in-game screen (main view, battle programming, moving, rune/power bars, inventory, automap, world map, teleport target, book, setup, save/load, load error, end game, dialogs, dialog target, shops, message boxes) and the main-menu load screen dispatch through C's click tables. Left as is: the GUI controls inside setup, message boxes and the haggle window are hand-written widgets (C's GUI library). The save-name dialog follows the GUI library's focus rules and, when it was opened with Enter, runs `game_clk_map` behind it like C (see `ask_save_dialog`); C draws whatever those procs wire over the dialog window except the input line it redraws, while the port keeps the whole window on top. The krypta demo keeps its own if-chain.
2. **Timing detail**: dialogs, shops, sleep and save/load follow C's event order (see the timer family row). The port polls once per animation frame instead of C's 10 ms loop, so when a frame takes longer than one 25 ms timer step, several steps arrive as one E_TIMER message like a slow C iteration, where a normal C run would see one message per step.
3. **Audio**: MUS files are fetched over HTTP. A map's first playlist is prefetched as soon as the port can name the map: MA_LOADL targets while the previous map runs, hovered world map places, the map of the save selected on a load screen (main menu and in game), the adventure's start map while the intro or chargen runs. The entry still waits when that download has not finished yet (a fast click), and a spell teleport to another map (`S_location_map`, which no shipped KOUZLA.DAT spell uses) is only known when it is cast.
4. **Monster leftovers**: console summons only (debug console, out of scope).
5. **Save/load**: native .SAV compatibility (out of scope: the browser keeps JSON in localStorage).
6. **Menus and video**: the original quits the program after a game session; the web port returns to the menu.
7. **Not portable**: the debug console (`console.c`), the CRT filter shader, Steam achievements, the deterministic RNG of a native run (the web port uses its own generator, so random rolls differ run to run like two native runs do), `patch_mode` loose-file overrides and the adventure path keys (no filesystem).

## Native comparison

`web/scripts/compare.mjs` renders the same position in the native game and in the web port and writes `web/.snapshots/compare-<name>.png` (native | web | diff, differing pixels in red; tolerance 24 per channel to absorb RGB555 rounding).

Requirements:

- Web dev server running (`npm run dev`, default `http://localhost:5173/`). In dev builds `?snap=<name>:<MAP>[:<sector>:<dir>]` skips the menu, enters the map with a fixed 3-member party and POSTs the canvas to the dev server, which stores it as `.snapshots/web-<name>.png`.
- A native build with a local snapshot hook (not committed): `start()` in `game/skeldal.c` reads `SKELDAL_SNAP_MAP`, `SKELDAL_SNAP_SECTOR`, `SKELDAL_SNAP_DIR`, calls `new_game()` with the predefined POSTAVY.DAT party, waits `SKELDAL_SNAP_WAIT` ms on `E_TIMER` and calls `save_dump()`. `SKELDAL_SNAP_AUTOMAP` opens the automap and `SKELDAL_SNAP_RUNES` calls `wire_fly_casting(0)` first; the web side uses the `:map` and `:runes` suffixes. `SKELDAL_SNAP_SCREEN=<screen>` opens one of the phase 4 screens before the dump (`text`, `longtext`, `quit`, `setup`, `sleep`, `book`, `book2`, `notes`, `globbtn`, `globmap`, `minimap`, since phase 5 `dialog` = `call_dialog(512,-1)` and `shop` = `enter_shop(6)`, and since phase 6 `split` (every member but the first moved to the sector ahead as group 2, facing back, `bott_draw(1)`), `stoned` (all live monsters SPL_STONED and `show_lives=1`) and `dead` (all lives 0, wait for `wire_end_game`, `bott_draw(1)`), and since phase 7 `save` and `load` (an empty temp savegame folder, a second `write_story_text` line, for `load` two `save_game` slots with ids 100 and 200 plus `do_autosave()`, then `clk_saveload` and a down-arrow key so the first slot and its story are shown)) and since phase 12 `inv`, `invstoned` and `invinvis` (the first member's inventory, optionally with SPL_STONED or SPL_INVIS set); the web side takes the same name as the fifth field and runs `DungeonViewHandle.snapshot`. Since phase 9 `SKELDAL_SNAP_MAP` can also name a screen outside the game, with the sector field as its parameter: `MENU` (`enter_menu(0)`, then logo frame N drawn over it), `INTRO` (`play_anim(7)` dumped at frame N through `SKELDAL_SNAP_VFRAME` in `libs/mgifmapmem.c`), `TITLES` (`run_titles`, or the ENDTEXT `titles` task with direction 1, dumped after N scrolled lines through `SKELDAL_SNAP_TLINES` in `menu.c`, which caps the per-step skip so the count is exact) and `CHARGEN` (`enter_generator`, with N=1 a press on the second face); the web side handles the same names in `main.ts:runSpecialSnapshot`.

```bash
SKELDAL_NATIVE_BIN=<native build>/bin/skeldal SKELDAL_NATIVE_INI=<native ini> node web/scripts/compare.mjs
```

Positions can be passed as arguments (`name:MAP[:sector:dir[:mode[:lang]]]`, `-` for no mode); without them it runs the 50 default positions below. A `lang` field runs the native game with `-l <lang>` (the native ini needs `lang=<repo>/lang` under `[paths]`) and the web port with `?lang=<lang>`.

Results on 2026-11-30 (percent of differing pixels). Both sides now use the predefined POSTAVY.DAT party, so the full-screen figure includes the party bar; the older rows below kept their first-run numbers, and all 22 positions measured 0.0% (start 0.1%) after phase 4:

| Position | Viewport | Full screen | Notes |
|---|---|---|---|
| `start` (LESPRED map start, 18 west) | 0.1% | 9.8% | Only the animated candle on the table differs (each side captures a different frame). 0.0% / 0.0% after phase 7, which draws the scroll lying in the table niche. |
| `hut` (sector 27 facing west, outside the hut) | 0.0% | 9.7% | |
| `library` (sector 18 facing north) | 0.0% | 9.7% | |
| `window` (sector 18 facing east) | 0.0% | 9.7% | Forest visible through the window's transparent pixels. |
| `corridor` (sector 13 facing east) | 0.0% | 9.7% | Six cells deep through the open door. |
| `forest` (sector 82 facing north) | 0.0% | 9.7% | Outdoor sector, no ceiling, sky from `back_color`. |
| `runes` (sector 18 facing north, rune bar for the first member) | 0.0% | 0.0% | Added with the magic phase: R_OHEN bar, rune holes, disabled-rune darkening and element tab shading match. |
| `automap`, `skret`, `pillar`, `stryga`, `mobside` | 0.0% | 0.0% | Earlier phases. |
| `text` (texty[120] in the status line) | 0.0% | 0.0% | Phase 4: DESK, RAMECEK frame, FBOLD wrapped at 390. |
| `quit` (KONEC confirmation) | 0.0% | 0.0% | WINTXTR window, borders, shadow, Ano/Ne buttons. |
| `setup` (settings window) | 0.0% | 0.0% | Desktop, settled checkboxes, sliders, labels with the string table patches, Zpět. |
| `sleep` (first hour of rest) | 0.0% | 0.0% | Black viewport and the texty[71] counter. |
| `book`, `book2` (Freghar's letter, sections 3-5 on pages 3-4) | 0.0% | 0.0% | Justified text, page numbers. |
| `notes` (automap with two notes) | 0.0% | 0.0% | FONT5X8 notes in map coordinates. |
| `globbtn` (automap with `enable_glmap`) | 0.0% | 0.0% | Map menu with Velká mapa and Zpět enabled. |
| `globmap` (world map at the game start) | 0.0% | 0.0% | GLOBMAP.DAT script, map menu with button 0 disabled. |
| `minimap` (sector 82 facing east, `minimap_enabled`) | 0.0% | 0.0% | Rotated `draw_medium_map`. |
| `dialog` (CAREDBAR, `call_dialog(512)`, the inn) | 0.0% | 0.0% | Phase 5: DIALOG.PCX, description, DLG_HOSP.HI picture, echo line. |
| `shop` (CAREDBAR, `enter_shop(6)`, the innkeeper) | 0.0% | 0.0% | Phase 5: bag, SHOP.PCX keeper list, name, keeper picture, selected-member frame. |
| `split`, `splitc` (LESPRED 82 north, 13 west; five members one sector ahead) | 0.0% | 0.0% | Phase 6: `draw_players` paper dolls in the five places, group colours, dimmed off-sector portraits. |
| `stoned` (SKRETI 3 west, stoned skret, score on) | 0.0% | 0.0% | Phase 6: grey palette and the lives number. |
| `dead` (LESPRED 18 north, whole party dead) | 0.0% | 0.0% | Phase 6: `death_screen` over the darkened screen, bones of the groupless dead. |
| `save` (LESPRED 18 north, save screen, new slot selected) | 0.0% | 0.0% | Phase 7: SAVELOAD.PCX left, SVITEK.PCX right, texty[75] slot, story text in FONT6X9. |
| `load` (LESPRED 18 north, load screen, autosave selected) | 0.0% | 0.0% | Phase 7: autosave first with the FONT5X8 `auto` mark, a 31-character name squeezed by `outtext_ex`, the saved story. |
| `menu`, `menulogo` (main menu with logo frame 0 and 17) | 0.0% | 0.0% | Phase 9: the special `MENU` map runs `enter_menu(0)` and draws the logo frame given as the sector; both sides print `Version: unknown` (the snapshot build has no git version). |
| `intro` (INTRO.MGF frame 340) | 0.0% | 0.0% | Phase 9: `play_anim(7)` stopped at the frame (`SKELDAL_SNAP_VFRAME` in `PlayMGFFile`), StretchImageHQ and the INTRO.TXT subtitle. |
| `credits`, `endtext` (TITULKY after 120 lines, ENDTEXT after 100) | 0.0% | 0.0% | Phase 9: `titles()` with the scroll capped at the line count (`SKELDAL_SNAP_TLINES`), fonts, colours and extents. |
| `chargen`, `chargen1` (generator start, second face picked) | 0.0% | 0.0% | Phase 9: the default name texty[161], the dimmed chosen face and the button locks. |
| `boat`, `boatfar` (LESDRIAD 221 and 220 south, the boat on sector 217) | 0.0% | 0.0% | Phase 10: `draw_lodku` frame `global_anim_counter & 7`, one cell nearer. |
| `truesee`, `trueseev` (LESZA 25 south, SKRETI 13 east, `true_seeing=1`) | 0.0% | 0.0% | Phase 10: a hidden SD_TRUESEE wall and a visible one, both blended over the scene behind. |
| `blind` (LESPRED 18 north, every member SPL_BLIND) | 0.0% | 0.0% | Phase 10: `set_blind` clears the view to black. |
| `inv`, `invstoned`, `invinvis` (LESPRED 18 north, the first member's inventory, normal, SPL_STONED, SPL_INVIS) | 0.0% | 0.0% | Phase 12: the `build_items_wearing` figure with `enemy_draw`, greyed and as the shadow; the hook calls `unwire_proc(); wire_inv_mode(&postavy[0])`. |
| `texten`, `setupen`, `booken`, `dialogen`, `chargenen` (the `text`, `setup`, `book`, `dialog` and `chargen` screens with `-l en`) | 0.0% | 0.0% | Phase 11: `ui.csv` texty, `book.txt`, `dialogs.csv` (the inn description and greeting) and the chargen labels from the English string tables. |

Before the port the same first three positions differed by 21.1%, 25.9% and 17.9% in the viewport.

Known limits: static frames only, so walk/turn transitions are checked by unit tests and by eye, not by the script. The mouse cursors are not in the dumps on either side (the native cursor is an SDL sprite, the web one a separate canvas).

Since phase 10 snapshots are deterministic in time: the native hook skips `calc_animations` and the `global_anim_counter` increment while `SKELDAL_SNAP_FREEZE` is set (the wall-clock `SKELDAL_SNAP_WAIT` made the animated torches in `skret`/`stoned` land on a time-dependent frame), and the web side pauses the timed scene tick and runs `DungeonViewHandle.tick` directly for the scene ticks the hook spends after opening a screen (`snapshot.ts:snapshotTicks`), with the same freeze. The `dead` hook waits 8 timer ticks after its last `bott_draw(1)` so the party bar is always redrawn. New screens: `truesee` (`true_seeing=1`) and `blind` (SPL_BLIND on every member).

Phase 11 (2026-12-01): all 47 positions at 0.0% viewport and full screen after the language, input, battle and audit changes. The new screens and paths that need a running game (ask-who, dark screen, dialog sleep, a completed purchase, a scroll going into the book, world-map travel, a mob dialog, MA_PLAYA followed by MA_ENDGM, fear, knock back, the four pick regions, right-click steps) were tried in the browser with the dev-only `skeldalDebug` console hook rather than compared, because the native hook cannot reach them by sector and direction.

Phase 15 (2026-12-01): all 50 positions (45 default, 5 English) at 0.0% viewport and full screen after the shop stats-page save/restore, the save-name dialog's focus rules and `game_clk_map` behind it, C's E_TIMER/task order for sleep, dialog animations, `dark_screen` and the GUI cursors, the load-screen and start-map music prefetch and the removed MAGLOB_AFTERSAVE. Tried in the browser: the stats page coming back after Esc from a shop inventory, the map and book buttons behind an Enter-opened save-name dialog (focus moves to OK, typing ignored, the book opens behind it, Esc closes both), a sleep that a click does not break and a key does, the start map's track fetched during chargen and a save's map track fetched when its slot is hovered.

Phase 14 (2026-12-01): all 50 positions (45 default, 5 English) at 0.0% viewport and full screen after the remaining click tables, the one-shot TM_BOTT_MESSAGE, the delayed rune bar (the `runes` snapshot now runs one scene tick before the dump; the native hook already waits), the battle panel press and the neighbour-map music prefetch. Tried in the browser: the book from the inventory top bar, the right-click exit on a portrait, setup → map button opening the automap, the automap → book button, and the MA_LOADL neighbours' level texts fetched after LESPRED loads.

Phase 13 (2026-12-01): all 50 positions (45 default, 5 English) at 0.0% viewport and full screen after the C scene order, the remaining timers, the battle scene procs, the click tables, the music prefetch and `exploration_minimap`. Tried in the browser: a battle with the programming table (portrait selection, the attack button, right-click turns, the rune bar cancelled by a right click) and the core run through `jadro_souboje` to the end, steps and turns from the arrow buttons and the inventory from a portrait through `clk_main_view`, the menu tracks prefetched before the menu appears, and `?exploration_minimap=on` drawing the medium map outside battle.

Phase 12 (2026-12-01): all 50 positions (45 default, 5 English) at 0.0% viewport and full screen after the timer list, the inventory figure, `sanitize_map`, the click tables and the AudioWorklet mixer. New: `inv`, `invstoned`, `invinvis`. Tried in the browser: a step that plays an MA_PLAYA video on EXIT moves on after the video, the timed fear steps, the inventory freezing the monsters (main functions unwired), the top-bar automap button through `game_clk_map`, walking and turning with the timer list, the worklet mixer running (music track active, read position advancing) and `map_identify` drawing its box.

---

## 3D view and chrome

### game/engine1.c (1471 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `calc_points` | `perspective.ts:calcPoints` | DONE | Same truncating decay. |
| `create_tables`, `calc_x_buffer`, `calc_y_buffer` | `engine/view3d.ts` (module init) | DONE | Same tables, including the `z_table.used` clobber in the `x_table` loop. |
| `zooming_forward/backward`, `turn_left/right` (SDL `DxZoomWalk`/`DxTurn`) | `engine/view-transition.ts`, `dungeon-view.ts:drawViewTransition` | DONE | 125 ms in 25 ms timer steps, default speed 1. The DOS `zooming2..7`/`turn1..7` blitters are dead code in the SDL build. `zoom_speed`/`turn_speed` settings not exposed. |
| `show_cel` (side walls) | `engine/view3d.ts:showCel` | DONE | With the `alpha` variant for true seeing and ghost walls. |
| `show_cel2` (front, arch, sec) | `engine/view3d.ts:showCel2` | DONE | With `alpha`. |
| `sikma_*` pixel semantics | `engine/view3d.ts:sikma` | DONE | Index 0 skipped, index 1 ends the row, per-depth palette from `palette_shadow`. |
| `draw_floor_ceil` | `engine/view3d.ts:drawFloorCeil` | DONE | |
| `clear_buff`, `clear_color`, `clear_screen` | `engine/view3d.ts:renderScene` | DONE | `back_color` fill; `H_BGR_BUFF` is always empty because `trace_for_bgr` is commented out in the original. |
| `map_pos` | `engine/view3d.ts:mapPos` | DONE | |
| `draw_item` | `engine/view3d.ts:drawItem` | DONE | |
| `draw_enemy`, `set_lclip_rclip` | `engine/view3d.ts:drawEnemy`, `mobClip` | DONE | Stoned grey palette (the 565 colour macros applied to RGB555 like C) and `show_lives` numbers drawn into the frame where `draw_enemy` draws them (`trans_bar` + FONT5X8), so nearer sprites cover them like in C. A label that would reach above the view row 0 is clipped there (C writes into the top bar rows of the buffer). The krypta demo keeps its own Canvas path. |
| `draw_player` | `engine/view3d.ts:drawPlayer`, `game/human-sprite.ts:buildItemsWearing` | DONE | Paper doll built from CHARxx.PCX and the worn items (`put_picture2picture` addressing), stoned grey palette and invisible silhouette; names with show names on are drawn into the frame in scene order. Compared natively (`split`, `splitc`). |
| `draw_placed_texture`, `draw_spectxtr`, `draw_item2` | `engine/view3d.ts:drawPlacedTexture`, `drawSpecTexture`, `drawItem2` | DONE | Flying items, KILL/TELEP/ARMA textures and niche items. |
| Viewport placement (`SCREEN_OFFLINE=17`, 640×360) | `dungeon-view.ts:VIEWPORT` | DONE | |

### game/engine2.c (1239 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `sikma_zleva/zprava_norm/alpha` | `engine/view3d.ts:sikma` | DONE | `alpha` blends with `BLEND_PIXELS` (`(a&0x7BDE)+(b&0x7BDE))>>1`). |
| `fcdraw` | `engine/view3d.ts:fcdraw` | DONE | |
| `enemy_draw` | `engine/view3d.ts:enemyDraw` | DONE | Floor items and members (index 1 = shadow); only the krypta demo keeps a Canvas path. |
| `enemy_draw_transp`, `enemy_draw_mirror(_transp)` | `engine/view3d.ts:enemyDrawTransp` | DONE | Mirror flag for the mirrored faces. |
| `klicovani_anm(_back)` | `dungeon-view.ts:klicovaniAnm` | DONE | Spell and weapon MGIF frames keyed onto the 3D view. |
| `small_anm_buff`, `small_anm_delta` | `dungeon-view.ts:dialogTick` | DONE | Dialog MGIF frames through the shared MGIF player. Unexercised: no paragraph of the shipped DIALOGY.DAT uses op 161. |
| `scroll_and_copy` | `game/titles.ts:Titles.scrollAndCopy` | DONE | Including the extent loop over the current and next line and the x=640 overrun into the next row. |

### game/builder.c (1455 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `render_scene` | `engine/view3d.ts:renderScene`, `dungeon-view.ts:drawRasterView` | DONE | Both passes, `back_clear`, halucination, `set_blind` (the view is cleared to black unless the end game runs; `folow_mode` is debug-only), the LODKA.PCX boat sprite at y 318 above everything outside battle and drawn into the screen in battle or during a running animation. Compared natively (`boat`, `boatfar`, `truesee`, `trueseev`, `blind`). |
| `create_minimap`, `crt_minimap_itr` | `engine/view3d.ts:createMinimap` | DONE | Exact including `enter_tab`; sets the MC_AUTOMAP bits (`automapped`, saved by `map-state.ts`) every frame. `dungeon.ts:computeVisibleGrid` only feeds the krypta demo's encounter sprites and the canvas fallback. |
| `draw_sector`, `draw_basic_sector` | `engine/view3d.ts:renderScene` | DONE | Arches, prim/sec, SD_SHIFTUP, SD_SPEC, `plac`, SD_TRUESEE sides under true seeing and `ghost_walls` (a console-only flag, exposed as `SceneOptions.ghostWalls`), boat sectors. |
| `draw_sloup_sector` | `engine/view3d.ts:drawSloupSector` | DONE | |
| `draw_lodku`, `zobraz_lodku`, `hide_boat` | `engine/view3d.ts:renderScene`, `dungeon-view.ts:draw` | DONE | LESDA21A..28A.PCX by `global_anim_counter & 7` at 250,80 one row nearer; the overlay hides when `check_players_place` leaves the boat. The zoom background (`backgrnd_mode`) is not ported. |
| `draw_basic_floor`, `fc_num` | `engine/view3d.ts:floorCeilNumber` | DONE | All modes with `global_anim_counter` (one step per scene tick). |
| `check_autofade` | `engine/view3d.ts:checkAutofade` | DONE | Fades a floor/ceiling texture once, toward `back_color` (black when the first use is MC_SHADING), with float math. Parsed from MAPGLOBAL byte 104, which no shipped map contains. |
| MC_SHADING / `secnd_shade` | `engine/view3d.ts:paletteShadow` | DONE | Ten palettes per texture, as `palette_shadow` builds them. |
| `draw_vyklenek`, `calc_item_shiftup`, `draw_item2` | `engine/view3d.ts:drawItem2`, `calcItemShiftup`, `renderScene` | DONE | Items in A_MAPVYK niches on the front wall; ITEMS.DAT `shiftup` unless 0xff. The `start` compare shows the filled LESPRED table niche (item 68) and dropped from 0.1% to 0.0%. |
| `draw_players`, spectxtr family, `draw_fly_items` | `view3d.ts:drawPlayers`, `drawSpecTexture`, `mob-world.ts:addSpecTexture` | DONE | KILL, TELEP and ARMA special textures, flying items, other groups and groupless corpses (BONES.PCX) draw. |
| `swap_truesee`, `set_blind`, true seeing (`SD_TRUESEE` + alpha `show_cel2`) | `engine/view3d.ts`, `dungeon-view.ts:setBlind`, `engine/automap.ts:sideLineColor` | DONE | `swap_truesee` is unused in the original (calls commented out). The automap follows `true_seeing` including the `(j+2)&3` neighbour side lookup. |
| `ukaz_kompas`, `objekty_mimo` | `drawTopBar`, `stepCompass`, `tickLoop` | DONE | `chveni` shifts the canvas 8 game pixels to the right (SDL `setvesa_displaystart` draws at x 8) on alternate chrome ticks and keeps its phase between shakes. |
| `show_money` | `drawTopBar` | DONE | Party gold from `ScriptGlobals.money` (the krypta demo still shows its encounter gold). |
| `anim_sipky` | `drawArrows`, `stepArrows` | DONE | |
| `other_draw` | `draw`, `drawMagicOverlay`, `drawFx` | DONE | `draw_spell` and `draw_fx` ported. `draw_console_window` is the debug console (not ported, see console.c). |
| `bott_draw_normal`, `bott_clear` | `party-bar.ts:drawPartyBar`, `dungeon-view.ts:partyBarMembers` | DONE | Group sort (portrait sort setting), group colours and digits (`-` for another map), off-sector `trans_bar25`, selection frame, battle facing arrows and damage badge, the status icons under the dimming in group order, the face of a member dying in battle (`used & 0x80`) and the bars with C's integer division (mana clamped). |
| `bott_disp_text` family | `status-line.ts:drawBottText`, `bottTimerTick`; `statusText` in `drawBottomBar` | DONE | DESK (battle bar in battle) + `create_frame` + FBOLD wrapped at 390, cleared after MSG_DELAY ticks. A repeated identical text does not restart the timer. |
| `bott_draw_rune`, `bott_disp_rune`, `bott_draw(_proc)` | `dungeon-view.ts:drawBottRune`, `rune-bar.ts:extractByMask` | DONE | DESK (battle bar in battle), `create_frame`, the item name, texty[11]/[16] with the spell level and mana, and the rune cut from its rune bar; cleared by a one-shot TM_BOTT_MESSAGE (MSG_DELAY ticks, its counter reset by a new text or rune) or by `bott_draw(1)`. |
| `bott_fletna_normal`, `bott_draw_fletna` | `dungeon-view.ts:drawFluteBar/bottDrawFletna` | DONE | STUPNICE.PCX, texty[174] and the note names texty[180..191] in yellow TINY.FON. A status text replaces the bar like BOTT_TEXT; clicking the portrait area closes it like `start_invetory`. |
| `draw_spell`, `display_spell_in_icone`, `chveni` | `rune-bar.ts:drawSpellDef`, `dungeon-view.ts:drawMagicOverlay`, `stepChveni` | DONE | SPELLDEF phases advance once per scene tick. |
| `draw_small_icone` | `party-bar.ts:drawPartyBar` | DONE | Bonus, spell, thirst and hunger icons from POSTUP.PCX, drawn with the member like `bott_draw_normal`. `rune-bar.ts:drawSmallIcon` is now unused. |
| `draw_blood`, `draw_fx`, `play_fx(_at)` | `dungeon-view.ts:drawBattleBar`, `drawFx/stepFx/playFxAt` | DONE | KREVMIN/MID/MAX in battle. FX.PCX sparkles at the original x for FX_MAGIC, FX_BOOK, FX_MONEY and FX_SAVE (FX_MAP is console-only), stepped per scene tick with the list truncated at the finished one like C; drawn in the game, inventory, dialog and shop views. |
| `redraw_scene`, `refresh_scene` | `draw`, `redrawScene`, `refreshScene`, `runeBarRedrawing`, `bumpAnimCounter`, `magicFrame` | DONE | TM_SCENE runs `refreshScene` from the timer list (see the timer family): `redrawScene` draws, steps `global_anim_counter` and sends E_KOUZLO_ANM (`magicFrame`) before the `calc_game` part, so calc effects show on the next redraw like in C. `global_anim_counter` steps on every `redraw_scene` C does: each TM_SCENE call (`souboje_redrawing` and `hrat_souboj` in battle), map entry (`enter_game`), knock back, `zacatek_kola`, `wire_presun_postavy`, every `prejdi_na_pohled` (which also releases TM_SCENE so it fires on the next tick), the liana and the rune/power bar redraw (`rune_bar_redrawing`, which skips `calc_game`). While a walk or turn zoom runs no timer fires, like the remake's blocking zoom loop, and the catch-up afterwards fires each due timer once. `tele_redraw` redraws only while the teleport animation runs. Halucination renders from `hal_sector`/`hal_dir`. Labels above view row 0 are clipped; C writes them into the top-bar rows of the back buffer, but `other_draw` then puts the top bar over them, so nothing differs on screen. |
| `death_screen` | `dungeon-view.ts:drawEndGame` | DONE | `trans_bar` over the whole screen and blended FBOLD `texty[65]` wrapped at 440. Compared natively (`dead`). The krypta demo keeps `drawEnding`. |
| `display_ver` | none | DONE | No caller in the original. |

### game/interfac.c, drawing parts (1731 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `create_frame` | `gui/primitives.ts:createFrame`, `inventory-view.ts:drawFrame` | DONE | |
| `show_textured_button`, `show_textured_win`, `add_window` | `gui/message-box.ts:drawMessageBox` | DONE | Only the message-box use. |
| `zalamovani`, `open_message_win`, `message(_mouse/_keyboard)` | `gui/primitives.ts:zalamovani`, `gui/message-box.ts`, `dungeon-view.ts:message` | DONE | Used by `konec`. The game keeps running behind the box like the original nested event loop. Clicks go through `message_win` (the window rect and the `empty_clk` catch-all); the buttons are the GUI widgets. |
| `type_text`, `type_text_v2` | `gui/type-text.ts`, `character-creation.ts`, `saveload-screen.ts` | DONE | The chargen name uses the `type_text_v2` editor (first key replaces, Enter commits and restarts, Escape restores, arrows, Home, End, Delete, word jumps, 104 px and 14 characters). The save name uses `input_line` like the remake. |
| Setup widgets (checkbox, slider, setup button) | `setup-screen.ts` | DONE | Radio buttons are not used by the setup screen. |
| `labyrinth_find_path` | `mob-world.ts:labyrinthFindPath` | DONE | BFS with the validity callback, break on the goal, 65535 floods (the `last_sector` trick of `flee_monster_zac` and `StrachPostavy`). `mob-ai.ts:findPath` is only used by the krypta demo. |
| `smlouvat_dlg` | `shops.ts:haggleResult`, `shop-screen.ts:drawHaggle`, `dungeon-view.ts:smlouvatDlg` | DONE | Window, input line, buttons and result rules; the cursor blinks like `input_line` (`inputLineCursorTick`). |
| `ask_save_dialog` | `saveload-screen.ts:openAskSave/drawAskSave/askSaveKey`, `inputLineKey` | DONE | WINTXTR window at 170,130, texty[98] label, `input_line` (first key clears, scrolling start, 99 characters, the name is cut to 31 when saved), OK/Zpět and texty[172] remove; Enter, Esc, right click. The cursor blinks like `input_line`. The controls follow the GUI library (`do_it_events`): Tab and the 0x0F00 key of `go_map` move the focus forwards and backwards in id order, a press gives the focus to the object under the mouse (a press outside any object resets the line: cursor 0, first key clears), a button finishes on a left release over it while it holds the focus and stays pressed when released outside, only the focused line blinks and takes keys. `save_as_dialog` runs inside `ms_clicker` when the dialog is opened by a click, so the click maps stay blocked; opened with Enter (`saveload_keyboard`), `ms_clicker` keeps dispatching: an empty local map (`unwire_save_load`) with `game_clk_map`, then the local map and keys of whatever those procs wire (book, setup, save/load, the game after `clk_group_all`), while the dialog stays open on top and its result runs `save_as_dialog`'s tail. A second dialog opened behind the first is stacked on it and the first comes back when it finishes. Not reproduced: the event that opens or finishes the inner dialog does not also reach the outer one afterwards as it does when C's nested loops unwind, and C's partial redraw of the window over a screen wired behind it. |
| `col_load` | `main.ts:loadMobSprites` | DONE | `.COL` palettes (776-byte records after the 8-byte header) through `paletteShadow` with the map's fade colour. |

## Inventory, items, character creation

The running game uses `inventory.ts` (from `dungeon-view.ts`), `party.ts:depositItems`, `survival.ts` and `shops.ts`.

### game/inv.c (3279 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `load_items` | `formats/items-file.ts`, `items.ts`, `map-script.ts:specialItems`, `main.ts:translateItems` | DONE | Item list, faces 0/2/3, the flying-item sprites (section 4, `v_letu`), weapon attack MGIFs (section 5), the sound list, `water_breath`/`flute_item`, and the `items.csv` names and descriptions when a language is set. |
| `init_item_sounds`, `item_sound_event` | `formats/items-file.ts:readHandleNameList`, `dungeon-view.ts:itemSoundEvent`, `fly.ts:stopFly/interruptFly` | DONE | A landing or destroyed flying item plays its sound at its sector. |
| `ico_extract`, `place_human_item` | `item-icons.ts`, `inventory-view.ts:drawHuman` | DONE | |
| `expand_itemlist`, `duplic_item`, `create_unique_item`, `destroy_items`, `create_item_money` | `map-script.ts:createUniqueItem/duplicItem/destroyItems`, `createItemMoney` | DONE | Used by macros, battle, monster drops and potions. The 32766-slot recycling of `expand_itemlist` is not needed (the list is a JS array). |
| `load_item_map`, `push_item`, `pop_item`, `count_items_*`, `find_item` | `map-file.ts`, `map-script.ts:pushItem/popItem`, `dungeon-view.ts:checkPick` | DONE | Pile push/pop with the pit/teleport/stairs forwarding, water/lava destroy and `recheck_button`; `count_items_visible` lives in `checkPick`/`getTopOfNext`. |
| `pick_item_`, `check_pick`, `get_top_of_next` | `dungeon-view.ts:pickItem/checkPick/getTopOfNext`, `map-script.ts:bagScoop` | DONE | The four regions in click-map order, the sprite-top tests, the far piles behind SD_THING_IMPS/SD_ITPUSH, the drop into a pit as a fly and the Ctrl bag scoop of `EX_BAG_EXTENDED` (fills a held container from the pile up to its `nosnost`; `game_extras` is 0 in the remake, so it is reachable only with `MagicData.extras`). |
| `do_items_specs` | `map-script.ts:doItemsSpecs` | DONE | MAGLOB_ONPICKITEM, runes bits, gold, dust (texty[134]), SVITXT destroyed and added to the book with `cur_page` set like the original (`bookScroll` hook), `play_fx_at` sparkles and `bott_disp_rune`. The Steam achievement calls are not part of the web port (no Steam). `EX_AUTOOPENBOOK` is off in the shipped game. |
| `put_item_to_inv` | `party.ts:depositItems` | DONE | PL_SIP quiver shortcut and `neprezbrojit`; no demon check. |
| `prepocitat_postavu` | `inventory.ts:computeVlastnosti`, `clampToVlastnosti`, `fighters.ts:recalcFighter` | DONE | Lives/kondice/food/water clamps after equipment changes. |
| `definuj_postavy` | `postavy.ts:parsePostavyDat`, `parsePostavyRunes` | DONE | Templates feed the snapshot party, the demon forms and dialog joins (`ScriptWorld.templates`); starting runes come from keys 64-68. |
| `inv_najist`, `inv_napit`, `inv_quaf`, `inv_use_spec` | `inventory.ts:humanClick/useItem`, `dungeon-view.ts:useItem` | DONE | Food/water raise `jidlo`/`voda` by `user_value*HODINA` up to the max, items destroyed, JIDLO/LEKTVAR samples on channel 1, potions and magic food run `thing_cast`. Using the flute opens the flute bar and puts it back in the backpack (not for a demon). |
| `check_jidlo_voda`, `check_map_specials`, `umirani_postavy`, `pomala_regenerace_postavy`, `sleep_regenerace`, `real_regeneration` | `survival.ts`, `dungeon-view.ts:regenTimer` | DONE | TM_REGEN every 500 timer ticks while the map view is wired; `E_KOUZLO_KOLO` runs `kouzla_kola`. EX_NOHUNGRY assumed off. |
| `display_items_in_inv`, `display_rings`, `write_human_big_name`, `write_pocet_sipu` | `inventory-view.ts` | DONE | |
| `build_items_wearing`, `display_items_wearing` | `inventory-view.ts:drawHuman/enemyDrawPicture`, `human-sprite.ts:buildItemsWearing` | DONE | The inventory figure is the `build_items_wearing` picture drawn with `enemy_draw` at shade 6 (bottom row at HUMAN_Y), so a stoned member is greyed and an invisible one is the shadow (index 1 halves the background); the backpack is drawn after it in normal colours, one row lower than the hit test of `item_pointed` like C. Compared natively (`inv`, `invstoned`, `invinvis`). |
| `percent_bar`, `inv_display_vlastnosti`, `calc_value` | `chargen-sheet.ts:drawStatsSheet` | DONE | Labels are hard-coded copies of texty[]. |
| `muze_nosit` | `inventory.ts:canWear` | DONE | |
| `inv_info_box`, `get_item_req`, `inv_informuj`, `inv_item_info_box` | `dungeon-view.ts`, `inventory-view.ts`, `inventory.ts:itemRequirements` | DONE | Shop price suffix shown while `cur_shop` is set (kept after leaving, like the original); requirements from `texty[200+i]` with `get_item_req`'s trailing space. |
| `redraw_inventory` | `drawInventoryScreen` | DONE | A demon or stoned member shows the stat sheet instead of the backpack. |
| `add_vls`, `advance_vls`, `vls_click` | `party.ts:advanceVls/spendBonusPoint`, `dungeon-view.ts:vlsClick` | DONE | Float32 factors, food/water ratio kept. The pressed `+` (colours 1 and 3 swapped) stays until the 6-tick `timed_redraw` (an id -1 timer on the timer list). |
| `bag_click`, `bag_action` | `inventory.ts:bagClick`, `dungeon-view.ts:onInventoryMouseDown` | DONE | Faithful, with combining and PUT_INV sample; a demon or stoned member's click goes to `vls_click`. |
| `MakeItemCombinations` | `inventory.ts:parseCombItems/makeItemCombinations` | DONE | COMBITEM.DAT is fetched once (the shipped data has none, so nothing combines). |
| `vejdou_se`, `item_pointed`, `inv_swap_desk`, `vymen_batohy`, `remove_item`, `check_double_wield`, `zkontroluj_postavu` | `inventory.ts`, `inventory-view.ts`, `dungeon-view.ts` | DONE | |
| `uloz_sip`, `uloz_sip_action`, `fast_inv_action` | `inventory.ts:ulozSipAction`, `dungeon-view.ts` | DONE | Ctrl = fast key; Space over the quiver. |
| `ring_place` | `inventory.ts:ringClick` | DONE | `neprezbrojit`, demon and stoned guards. |
| `human_click` | `inventory.ts:humanClick` | DONE | Consumables, battle guard, OBLECI sample, demon and stoned guards. |
| `calculate_weight`, `weigth_defect`, `celkova_vaha` | `fighters.ts:calculateWeight/weightDefect` | DONE | Used by battle and by steps (`chod_s_postavama`). `celkova_vaha` inlined in `throwFly`. |
| `inv_keyboard`, `wire_inv_mode`, `unwire_inv_mode`, `exit_inv` | `dungeon-view.ts` | DONE | |
| `start_invetory` | `dungeon-view.ts:startInvetory` (main view, battle, inventory, automap, world map and save/load tables) | DONE | C's return values: a status text, rune or flute bar is cleared first (`bott_draw(1)`), Ctrl+click `add_to_group`, battle selection in programming (not while rearming in the inventory), group switch before opening (returns only in MD_GAME), same-sector deposit (never into a demon) that rewires the inventory, and 0 without a held item so the right click falls to `exit_inv`/`return_game`/`close_saveload`. `inv_view_mode` survives leaving the inventory through other screens and is reset by `exit_inv` and the I/Esc keys. The krypta demo keeps its own attack on the portrait. |
| `draw_fly_items`, `build_fly_map`, `destroy_fly_map`, `add_fly`, `throw_fly` | `game/fly.ts`, `view3d.ts:renderScene` | DONE | Throwing, flying, hits, drops and drawing; flies are saved with the map state. |
| `load_shops`, `rebuild_shops`, `load_TSHOP`, `load_TPRODUCT`, `make_offer`, `get_sell_price`, `find_sell_product`, `sell_item`, `buy_item` | `shops.ts`, `main.ts` | DONE | SHOPS.DAT loaded at game start; keeper names decoded from Kamenicky. |
| Shop screen and trade (`display_keepers_items`, `redraw_shop`, `shop_*_click`, `enter_shop`, `wire_shop`, `reroll_shop(s)`, `save_shops`, `load_saved_shops`) | `shops.ts`, `shop-screen.ts`, `dungeon-view.ts:enterShop` | DONE | Buy/sell with Ctrl fast trade and Space, haggling, keeper bubble, block paging, party switch, inventory from the shop, restock after MC_STARTLEV, state in the JSON save. `wire_shop` saves `inv_view_mode` (the stats page) and clears it, `unwire_shop` restores it, at the same points as C (`enterShop`, an inventory closed back to the shop, the inventory opened from the shop, `_exit_shop`, a load from the shop), so a stats page left open with Esc from a shop inventory comes back when the inventory is reopened and after the shop is left, like C. Matches the native `shop` compare. |

### game/chargen.c (941 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `vypocet_vlastnosti`, `vypocet_perly`, `zobraz_perlu`, `schovej_perlu`, `vol_vlastnosti`, `zobraz_staty`, `go_next_page`, `validate_character`, `def_entries` | `attribute-wheel.ts`, `character-creation.ts`, `party.ts`, `main.ts` | DONE | Pearl hit test uses the pearl rect. |
| `generuj_postavu` | `party.ts:createCharacter` | DONE | |
| `set_xicht`, `select_xicht` | `character-creation.ts` | DONE | Default name `texty[160+i]` unless Enter confirmed a name, the chosen face is dimmed and locked like `disable[]`. |
| `edit_name`, `stop_edit_name` | `character-creation.ts`, `gui/type-text.ts` | DONE | `type_text_v2` at the name field with FONT6, 104 px and 14 characters; the message boxes commit the edit first like `potvrzeno`. |
| `displ_button`, `redraw_generator`, `draw_other_bar`, `display_character`, `zobraz_error_text` | `character-creation.ts`, `party-bar.ts` | DONE | `b_disables` kept like the original (0x7 at start, 0x6 after a face). Compared natively (`chargen`, `chargen1`). |
| `redraw_svitek`, `redraw_page3` | `drawReviewPage`, `drawStatsSheet`, `redrawSvitekDisables` | DONE | Every button but Vše znovu locked while bonus points are left; then Start hry only with the third member (`charmin`), Přijmout only before it (`charmax`), Vymazat outside the delete mode. |
| `vls_click` + `advance_vls` | `party.ts:spendBonusPoint` | DONE | Writes `stareVls`; `finishGenerator` applies the end-of-generator UTOK_H/OBRAN_H bump. |
| `potvrzeno`, `gen_exit_editor` | `character-creation.ts:confirm/cancel` | DONE | texty[113]/[116]/[117] in the message box with texty[114]/[115] and the texty[118] keys; Esc and right click run `gen_exit_editor` (leaving the delete mode first). |
| `view_another_click2` | `character-creation.ts:viewAnother` | DONE | Reopens a member's sheet from the party bar when Přijmout or Start hry is enabled; in the delete mode asks texty[117] and frees the slot. The delete mode shows the H_MS_WHO cursor. |
| `enter_reaction(2)` | `onKeydown` | DONE | Esc, and Enter marks the name as confirmed (`was_enter`). |
| `effect_show` | `gui/effect-show.ts` | DONE | 12 steps of two 20-line bands from the middle, one 25 ms timer tick each; used by the menu, chargen, credits and `konec_hry`. |
| `enter_generator` | `runCharacterCreation`; bump in `inventory.ts:baseVlastnosti` | DONE | Wheel position kept per slot (`save_values`), Přijmout on the face page opens the sheet without a name check, the name is checked with texty[111] on the sheet. |

`chargen2.c` is not in the CMake build: N/A.

## Game loop and world

### game/realgame.c (2038 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `load_section`, `load_map`, `prepare_graphics` | `map-file.ts:parseMapFile`, `main.ts` | DONE | A_MAPMOBS, A_MOBS, A_MAPVYK, A_MAPMACR, A_MOBSND (with its position relative to A_MAPMOBS), `flag_map`, map coords, sector `action`/`side_tag`/`sector_tag` and `map_effector` are parsed; `sanitizeMap` runs after the map state is loaded. Ignored: A_PASSW (wizard console only) and the background images (dead in C too). |
| `load_level_texts` | `main.ts:loadLevelTexts`, `enc-file.ts` | DONE | `.ENC` level texts with the `map_<name>.csv` patch, entry 0 builds the playlist. |
| `fnv1a_hash`, `map_hash_*`, `translate_map_name`, `sanitize_map` | `lang.ts:fnv1aHash`, `main.ts:parseTranslatedMap`, `groups.ts:enterMap`, `map-file.ts:sanitizeMap` | DONE | `fnv1a_hash` and `translate_map_name` (mapnames.csv) are ported; `inmaphash` is the member's `inmap` file name. `sanitize_map` repairs links, floors, ceilings, walls and arches with C's off-by-one bounds and its `prim_anim` quirk; it changes BILA_VEZ, LESDRIAD, LESPRED, NEVIDITE, PLANE and VET_HORA. |
| `add/set/get_leaving_place` | `map-state.ts:MapStore.leaving`, `dungeon-view.ts:enterLevel` | DONE | Including the first-open-side direction pick. |
| `leave_current_map` | `dungeon-view.ts:leaveMap`, `enterLevel` | DONE | Saves the leaving place and the map state (flies included), runs `remove_all_mob_spells` and `regen_all_mobs`. |
| `actn_flags` | `map-file.ts:actnFlags` | DONE | |
| `do_action` | `map-script.ts:doAction` (visibility cases via `actions.ts:applyAction`) | DONE | All 19 action codes, `sound_side_flags`, MC_INCOMING/MC_SUCC_DONE, SD_COPY/SEND_ACTION, SD_APPLY_2ND. The krypta demo still uses `dungeon.ts:runConfiguredAction`. |
| `delay_action`, `do_delay_actions`, `cancel_action` | `map-script.ts` | DONE | Linked list in C order, flags stored as `flags>>16`, tag-0 guard. |
| `check_codelock_log`, `recheck_button` | `map-script.ts:checkCodelockLog`, `recheckButton` | DONE | |
| `calc_animations` | `animation.ts` | DONE | MC_ANIM/ANIM2/OPENDOOR/CLOSEDOOR macros fire with the pre-step `sound_side_flags`; the primary macro fires between the two channel steps, before the GAB clear, and sees the old packed frames like C, so a macro that changes the side's flags affects the secondary step. |
| fly family (`create_fly`, `calc_fly`, …) | `game/fly.ts`, `dungeon-view.ts:tickFlies` | DONE | TM_FLY runs inside the scene tick at the same game speed. |
| `calc_game`, `real_krok`, `refresh_scene` | `dungeon-view.ts:sceneTick`, `scriptStep` | DONE | Animations, delayed actions, mobs, `force_start_dialog`, `check_players_place(0)`, `check_end_game` (`wire_end_game` or `mrtva_skupina`) and only then the battle the monsters asked for, like C; also after each step (E_KROK) and turn. Frozen while a dialog or shop is open (`norefresh`). |
| `check_players_place`, `akce_voda`, `move_lodka` | `map-script.ts` | DONE | Per member on each sector: acid, whirlpool (8 `turn_zoom` turns with their `calc_game`, `vir_zavora`), lava, sudden death, water, pits, boat flag, ME_PVODA with MC_SAFEPLACE per sector (`buildPlayerMap`, rebuilt where C calls `build_player_map`, water-breathing item via `q_item_one`). The boat is drawn (`draw_lodku`, LODKA overlay); the boat background mode of the walk zoom is dead code in the remake (`zooming_forward_backward` ignores its background argument). |
| `a_touch` | `map-script.ts:aTouch` | DONE | Real game; the click rect is still the approximation from `clk_touch`. |
| `a_pass` | `map-script.ts:aPass` | DONE | SD_SECRET clear, SD_ALARM noise via MAGLOB_ALARM, pass actions. |
| `step_zoom` | `dungeon-view.ts:scriptStep` | DONE | MC_EXIT/PASS*, `test_can_walk` for the current group (texty[220]), cancel_pass, ONSTEP, macro-moved party, stairs, mob blocking, LOADL abort, a_pass, move_lodka, pits (`viewsector=postavy_propadnout`), teleports, plates, `check_players_place(1)`, mob dialogs, the pending-dialog cancel and halucination; the battle mover steps alone. |
| `shift_zoom`, `turn_zoom` | `turn`, `soubojeTurn`, `startArrowAnim` | DONE | Walk/turn transitions (strafes use the turn transition like `shift_zoom` 1 and 3); `turn_zoom` moves the group direction (`chod_s_postavama`), `souboje_turn` turns the selected member or with Shift the unprogrammed group (`fix_group_direction`). |
| `chod_s_postavama`, `build_player_map` | `groups.ts:chodSPostavama`, `map-script.ts:buildPlayerMap` | DONE | Moves the current group (or the battle mover) with the view, overload stamina loss on every call like C; the player map is computed from member sectors. |
| Groups (`zmen_skupinu`, `sort_groups`, `add_to_group`, `group_all`, `mrtva_skupina`, `auto_group`) | `groups.ts`, `dungeon-view.ts` | DONE | Per-member sector, direction, group and map (`inmap`, negative sector on another map like `game_big_circle`); keys 1-6, Ctrl+portrait, G/Insert, the group button; current group saved. |
| Teleports, pits | `map-script.ts:checkPostavyTeleport`, `postavyTeleportGroup/Effect`, `postavyPropadnout`, `dungeon-view.ts:teleportEffectStart` | DONE | Per member bits; TELEPORT.MGF with TELEP spectxtrs switches the view at frame 6 and freezes the game until it ends, nested effects are ignored (`zavora`), teleport sectors with a visible secondary wall play it. |
| `sleep_players`, `key_break_sleep`, `clk_sleep` | `survival.ts:startSleep/sleepStep/endSleep`, `dungeon-view.ts:clkSleep/sleepTick/drawSleep` | DONE | Black viewport, texty[71] hour counter, ME_MESTO refusal. `autosave()` runs after MAGLOB_STARTSLEEP. Run like the C task: `add_task` starts it at once, so the ticks up to the first hour run in the click (or op 183) itself; at each hour the regeneration and the counter come first, then 4 `task_wait_event(E_TIMER)` (resumed after the timer handlers, the 4th message continues), then the rest of that iteration (`sleep_enemy(1)`, the checks, the tick). A key (`key_break_sleep`, keyboard only) ends the loop after the current iteration; clicks are swallowed by `disable_click_map` and do not break the sleep. |
| `game_keyboard` | `dungeon-view.ts:onKeydown` | DONE | Arrows and W/S/Q/E, A/D, End, PgDn and Ctrl+arrows strafe, Space (`a_touch`, ends a battle move), Enter (`enforce_start_battle` with `see_monster`), I, 1-6 (`add_to_group` + `zmen_skupinu`), X/Insert, Tab/M, Esc, F1-F7, F (flute bar). The console key is not ported (debug console). |
| `start_dialog` | `dungeon-view.ts:startDialog` | DONE | Immediate in battle, else deferred to the next `calc_game`/step. |
| `sector0`, `do_halucinace`, `hide_ms_at` | `dungeon-view.ts:doHalucinace` | DONE | `do_halucinace` is ported. `sector0` is never called in C; `hide_ms_at` hides the mouse during transitions and the web cursor is a separate canvas (N/A). |

### game/skeldal.c (1806 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| PCX/data decoders | `codecs/pcx.ts`, `main.ts`, `view3d.ts:paletteShadow` | DONE | The 3D view bakes A_FADE_PAL palettes like C. The alpha overlay is only in the canvas fallback used when the raster textures are missing (not in normal play). |
| `set_background` | none | N/A | `bgr_handle` is only set in commented-out code, so the remake never draws a background. |
| `mouse_set_cursor`, `mouse_set_default`, `pick_set_cursor`, `set_ms_finger` | `platform/mouse-cursor.ts`, `dungeon-view.ts:defaultMsCursor/cursorRegion` | DONE | MSC_SIP/X/WHO/ZARE (MSC_LIST is not registered in the original either) on a cursor canvas above the game canvas, like the SDL sprite cursor; the system cursor is hidden over the game. The in-game default is derived from the state that the C calls set, and click-map regions with H_MS_DEFAULT/H_MS_ZARE override it. |
| `set_font`, `clrscr` | `gfx/bitmap-font.ts` | DONE | |
| Timer family (`add_to_timer`, `do_timer`, …) | `platform/timer-tree.ts`; `dungeon-view.ts:tickLoop/syncMainWiring/enterGame` | DONE | `timming`, `add_to_timer`, `delete_from_timer`, `hold_timer`, `find_timer` and `user_timer` are ported with the newest-first order, the one-call catch-up for several elapsed ticks (capped at TIMERSPEED), the deferred delete of a running timer and the double decrement of the timer before a removed one-shot. The game wires TM_FAST_TIMER (compass, arrows, shake), the one-shot TM_BOTT_MESSAGE of `bott_disp_text`/`bott_disp_rune` (MSG_DELAY, counter reset while pending, deleted by `bott_draw(1)`), TM_DELAIER (12 ticks) of the rune and power bars, and `wire_main_functs`' TM_SCENE, TM_FLY and TM_REGEN, which are deleted while the inventory, automap, world map, book, setup, save/load, a dialog, a shop, sleep or the liana turn is open and re-added afterwards (fresh counters, newest first), as `unwire_main_functs`/`wire_main_functs` do; the rune and power bars replace TM_SCENE with the redraw-only proc and battle wires its mode procs (see `jadro_souboje`). On the list since phase 13: TM_VZPLANUTI (25 ticks, `count-1` calls), TM_CLEAR_ZASAHY (100+rnd(100) from `player_hit`, 100 from `mobs_hit`), TM_CHECKBOX (4 ticks while setup is open), TM_FLETNA (100 ticks, deleted by the next note), TM_SCENE2 (the weapon swing) and the id -1 `timed_redraw`. Dialogs, shops, sleep and save/load use E_TIMER handlers and tasks in C, not `add_to_timer`. `user_timer` sends one E_TIMER message per poll with the elapsed count; the port sends it once per animation frame and runs its receivers in C's order: handlers newest first (`updown_scroll_hold` before `timming`, the GUI's `do_it_events` with the input-line cursor of the save name and the haggle window after it, since `install_gui` is older), then the tasks waiting for E_TIMER (`sleep_players`), then the `tasker` resumes of E_WATCH and E_IDLE (`dialog_anim`, twice per poll), then `dark_screen`'s end check. The timer list keeps running behind the save/load screen. |
| `wire_main_functs`, `unwire_main_functs` | `runDungeonView` | DONE | The overlays (inventory, map, book, setup, save/load, dialogs, shops, runes) stop TM_SCENE and TM_REGEN like `unwire_proc` and wire them again with `recalc_volumes`. |
| `real_regeneration`, `check_jidlo_voda`, `check_map_specials` | `survival.ts` | DONE | |
| `back_music` | `audio/web-audio.ts:mixToOutputs` | DONE | `mix_back_sound` runs before every mixed block instead of on TM_BACK_MUSIC; the ring buffer is refilled the same way. |
| `enter_game`, `game_big_circle` | `main.ts:enterDungeon`, `dungeon-view.ts:enterLevel` | DONE | MC_STARTLEV pass, leaving place, GlobEventList reset, shop reroll, `autosave_on_enter` after MA_LOADL, the adventure's default map. |
| `new_game`, `start`, `init_game` | `main.ts:boot` | PARTIAL | The intro plays when there is no save, Úvod do hry plays it again, Autoři runs the credits, Konec stops the sound and ends. A game session returns to the menu instead of quitting the program (a browser tab cannot exit). |
| `load_saved_game`, `any_save` | `main.ts:loadSavedGame`, `saveload-screen.ts:runLoadMenu`, `save.ts:anySave` | DONE | TOPBAR_E and DESK with the load screen (`wire_save_load(4)`), all campaigns; a failed load shows texty[79] and the screen again. `any_save` skips the intro. |
| `cti_texty`, `register_basic_data`, `reg_grafiku_postav` | `main.ts:readSystemTexts`, `texty.ts:patchStringTable` | DONE | POPISY.ENC into `texty[]` with the hard-coded patches and `ui.csv`. The resource registration has no web counterpart (assets come from the DDL on demand). |
| `init_DDL_manager` | `ddl-archive.ts` | DONE | |

### game/clk_map.c (588 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `clk_step` | `ARROW_BUTTONS`, `applyArrow` | DONE | |
| `clk_touch` | `dungeon-view.ts:clkTouchArea` | DONE | The visible secondary texture's box (xsec, ysec and its size around the depth-1 wall), the depth-1 wall when there is no secondary texture, nothing when it is hidden; `ext` decides the fallthrough. |
| `clk_touch_vyk` | `dungeon-view.ts:clkTouchVyk` | DONE | Take the top item or put one item in (texty[36] full, texty[35] too big), MC_VYKEVENT. |
| `pick_item_` regions | `PICK_ITEM_CLK` | DONE | All four regions in click-map order. |
| `start_invetory` | `dungeon-view.ts:startInvetory` | DONE | See the inv.c row; dispatched from `clk_main_view` and `clk_souboje`. The krypta demo still attacks. |
| `konec` | `TOPBAR_BUTTONS.konec`, Escape, `dungeon-view.ts:konec` | DONE | texty[76] confirmation with Ano/Ne. |
| `clk_saveload` | `dungeon-view.ts:clkSaveload` | DONE | texty[81] for save in battle, MAGLOB_CLICKSAVE, from the top bar, F2/F3, setup, dialogs and battle. |
| `spell_casting`, portrait branch of `start_invetory` | `TOPBAR_BUTTONS.spell`, F7, `wireFlyCasting` | DONE | H_MS_WHO cursor while choosing the caster. |
| `go_map`, `go_book`, `clk_sleep`, `game_setup` | `TOPBAR_BUTTONS`, `openAutomap`, `goBook`, `clkSleep`, `gameSetup`; F1, F4, F6, Tab/M | DONE | Rects follow `game_clk_map`; also wired from battle (`clk_souboje`). F5 runs `do_autosave` outside battle. |
| `clk_group_all`, `clk_mob_alter`, `clk_throw`, `clk_fly_cursor`, `sing_song_clk`, `clk_enter` | `dungeon-view.ts:mainViewProcs`, `gameClkProcs`, `onMouseUp/onMouseMove`, `singSongClk`, `clkFlyCursor` | DONE | `clk_group_all` (499,379), `clk_mob_alter`, `clk_throw`, `clk_fly_cursor` (right click in the view cancels a cast or steps and turns by the screen sixths), `clk_enter` (centre arrow button sends Enter and returns 0 like C) and `sing_song_clk` (STUPNI_M.PCX mask, press starts the note, release or leaving the notes stops it and arms TM_FLETNA for 100 ticks). |
| Click-map machinery | `click-map.ts` (all tables, `findInClickMap`, `msClicker`), `dungeon-view.ts:onMouseDown/dispatchClick/cursorRegion`, `saveload-screen.ts:runLoadMenu` | DONE | `clk_main_view`, `game_clk_map`, `clk_souboje`, `clk_presun`, `clk_runes`, `clk_power`, `clk_inv_view`, `clk_map_view`, `clk_glob_map`, `clk_teleport_view`, `clk_kniha`, `setup`, `clk_load`, `clk_save`, `clk_load_error`, `clk_load_menu`, `clk_end_game`, `map_disabled`, `clk_dialog`, `clk_dlg_who`, `clk_shop` and `message_win` are data tables with C's rectangles, masks and cursors; every screen dispatches through `ms_clicker` with `game_clk_map` as the global map and takes its cursor from the same tables. Procs return C's values, so the global book, save/load, sleep and group-all buttons work from the inventory, automap, world map, save/load and shop, `exit_setup` falls through to the top bar, a right click on a portrait without a held item leaves the inventory, the automap or save/load, and `go_map` sends Tab to the current keyboard handler (a no-op in the inventory, save/load, shop and world map, which have no Tab key in C). Global procs unwire the open screen first (`unwire_proc`), `konec` cancelled from a screen returns to the game. `global_map_point` runs before the table like the newer C handler. Not ported: `clk_ask_name`/`wire_ask_gamename`/`clk_askname_stop`/`save_it` (unreachable: nothing calls `wire_ask_gamename`, the remake saves through `save_as_dialog`/`ask_save_dialog`; `unwire_save_load`'s `term_task_wait(clk_ask_name[0].id)` waits on the initial id -1, which `term_task`/`is_running` treat as no task, so it does nothing); the krypta demo keeps its if-chain. |

### game/specproc.c (699 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `call_map_event` | `map-script.ts:callMapEvent/mapIdentifyLines` | DONE | MA_CALLS dispatches procs 1-4. Proc 4 (`map_identify`) formats the held item's lines from texty[210..255] (the shipped string table reuses those numbers for other texts, so it prints them like the remake would), draws them in a `create_frame` box with FBOLD and re-wires the view; no shipped map uses it. |
| `call_item_event`, `call_mob_event` | `mob-procs.ts:callMobEvent` | DONE | `call_mob_event` is wired as `mw.mobEvent`; `call_item_event` is never called in C. |
| `map_teleport`, `map_liana`, `map_test` | `map-script.ts`, `dungeon-view.ts:scriptHost.teleportMob` | DONE | Members on the sector teleport and `auto_group` runs; monsters are phase-doored (`spell_teleport(-mob,-1,-1)`); liana unwires the view, turns the captured viewport by π over 500 ms (`OtaceniObrazu`, float math, black outside), holds it 1000 ms with no timer running (`sleep_ms(1000)`), kills and moves the triggered members to sector 0 and wires the current mode again (`liana.ts`, `dungeon-view.ts:otaceniObrazu`); `map_identify` unwires and wires at once around its box like C. C reads the party direction from past the end of `postavy`, the port uses the view direction. |
| `map_identify`, `item_test` | `identify` hook | N/A | `item_test` is an unreachable debug beep; `map_identify` is only reached through MA_CALLS proc 4, which no shipped map uses. |
| Mob behaviours (`mob_open_door`, `mob_open_door_battle`, `mob_dokola`, `mob_carodej`, `mob_strelec`, `mob_krikloun`, `mob_taktik`, `mob_stoji`) | `mob-procs.ts:callMobEvent` | DONE | SMPR_WALK, SMPR_ATTACK and SMPR_KNOCK hooks; `rand()` in `mob_strelec` uses `rnd(0x8000)`. |

### game/macros.c (916 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `read_macro_item`, `load_macros` | `macros.ts` | DONE | Real game loads each map's A_MAPMACR. |
| `call_macro(_ex)`, `go_macro` | `macros.ts:runMacros`, `map-script.ts:callMacroEx` | DONE | Trigger groups (`build_trig_group`), saved `rand_value`/`last_send_action`, MA_SHRMA. |
| `if_jump`, `ma_randjmp`, `ma_test_action`, `ma_if_flag`, `ma_picki` | `runMacros` | DONE | |
| `if_have_item` | `map-script.ts:haveItem` | DONE | Triggered players only (`q_item_one`). |
| `if_lock` | `map-script.ts:ifLock` | DONE | Cursor key `keynum`, lockpicking with texty[154-159], MC_LOCKINFO/MC_TOUCHFAIL. |
| `macro_disp_text` | MA_TEXTL/MA_TEXTG | DONE | `bott_disp_text` in the status line with its timeout. |
| `macro_send_act` | MA_SENDA | DONE | |
| `macro_load_another_map` | `map-script.ts`, `dungeon-view.ts:enterLevel` | DONE | Any trigger; MAGLOB_LEAVEMAP; refused in battle. |
| MA_ENDGM | `execMacro`, `dungeon-view.ts` script host `endGame`, `main.ts:enterDungeon` | DONE | Closes the map with the end-game code after a running MA_PLAYA video, `mute_all_tracks(1)`, then `konec_hry`. |
| `macro_sound` | MA_SOUND, `dungeon-view.ts` script host `sound` | DONE | `sound_side_flags` gate, then `play_effekt` with the source sector and side (or non-positional when the macro has no sector). |
| `macro_fireball` | MA_FIREB, `dungeon-view.ts:scriptFireball` | DONE | Uses ITF_DESTROY=0x1 from globals.h (fly.ts's own throw path uses 0x10). |
| `macro_drop_item`, `macro_create_item`, `ma_drop_money`, `create_unique_item`, `create_item_money`, `destroy_items` | `map-script.ts` | DONE | Dynamic items are appended to the item list (ITF_DUPLIC/ITF_FREE). |
| `swap_sectors`, `propadnout`, `hit_player`, `ma_send_experience`, `ma_move_group`, `ma_control_mob`, `cancel_action`, `macro_register_global_event`, `GlobEvent`, `change_flag`/`test_flag` | `map-script.ts` | DONE | MA_MOVEG moves the triggered members; TRIG_GROUP/TRIG_SECTOR use groups and member sectors; MA_LOADL runs `group_all` first. |
| MA_WBOOK | `MapScriptHost.book`, `dungeon-view.ts:addTextToBook` | DONE | With the FX_BOOK sparkle. |
| MA_DIALG, MA_SSHOP | `dungeon-view.ts:scriptHost.dialog/shop` | DONE | |
| MA_STORY | `dungeon-view.ts:scriptHost.story` | DONE | Appends the level text and a newline to `ScriptWorld.story` (`write_story_text`). |
| MA_PLAYA, MA_MUSIC | `MapScriptHost` hooks, `macros.ts:runMacros/afterPending` | DONE | MA_MUSIC (`macro_change_music`) builds the playlist from the level text and changes the music. MA_PLAYA (`ma_play_anim`) unwires the view, clears the screen when `cls`, mutes all tracks, clears `cancel_pass` and plays the video at y 60 or 17; the macro list and then the caller (the step after its EXIT, PASS, ONSTEP and pass stages, the knock back) resume after the video ends, so the order matches the blocking call. |
| `save_codelocks`, `load_codelocks`, `save_load_trigger` | `map-state.ts` (codelocks), `callMacroEx` (trigger save/restore) | DONE | |

### game/ach_events.c (66 lines)
Steam achievement hooks: MISSING, no gameplay impact.

### game/interfac.c, non-drawing parts
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `message` family, `zalamovani` | `gui/message-box.ts`, `gui/primitives.ts` | DONE | |
| `type_text(_v2)` | `gui/type-text.ts` | DONE | See the interfac.c row. |
| `labyrinth_find_path` | `mob-world.ts:labyrinthFindPath` | DONE | See the engine row above. |
| `enc_open`, `load_string_list_ex` | `enc-file.ts` | DONE | |
| Flute (`fletna_*`, `check_fletna`, `check_global_fletna`, `compareMelody`) | `game/flute.ts`, `dungeon-view.ts:fluteTimerTick` | DONE | The 13-byte note buffer with its shift quirk, the four direction melodies on S_FLT_SMER sectors, the wrong-melody sample from `srand(sector+dir)` with the macOS libc `rand()` sequence, global melodies against MAGLOB_ONFLUTE1..8 level texts. Setup widgets: see the drawing table. `ask_save_dialog` is ported (see the drawing table). |
| `start_check`, `read_serial`, `crash_event*`, `show_jrc_logo` | none | N/A | |

## Enemies

### game/enemy.c (2442 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `load_enemies`, A_MAPMOBS, A_MOBS, ENEMY.DAT legacy records | `mob-world.ts:loadEnemies`, `mobs.ts:parseLegacyMobTable` | DONE | Including the duplicate-sector overwrite and random palette. |
| `register_mob_graphics`, `col_load` | `main.ts:loadMobSprites` | DONE | |
| `register_mob_sounds`, `mob_sound_event`, `mob_reload`, `init_mobs` | `mob-world.ts:mobSoundEvent`, `mobReload`, `audio/sndandmus.ts:playSampleAtSector/stopTrackFree`, `audio/sound-bank.ts:createSoundTable` | DONE | The session sound table is built like `create_sound_table_old`/`create_sound_table`: A_MOBSND before A_MAPMOBS replaces entries and skips SOUND.DAT, after it the monsters keep the table of the load and the replacement stays for later maps. Walk samples play on track 256+mob, loop with MOB_SAMPLE_LOOP, stop with `stop_track_free` when the monster halts and pan by the dungeon sound map; MOB_RELOAD respawn every 11 spell rounds (not while sleeping). |
| `mob_pocet_vychodu`, `mob_check_next_sector`, `mob_vyber_vychod`, `najdi_cestu` | `mob-ai.ts` | DONE | |
| `rozhodni_o_smeru`, `mobs_live`, `mob_check`, `mob_step_next`, `otoc_moba`, `calc_mobs`, `return_home`, `stop_mob`, `uhni_mobe`, `miri_middle` | `mob-world.ts` | DONE | Ticks every 125 ms (`gamespeed` 5 × 25 ms). Teleports, MOB_PICK/MOB_PICKING, specproc WALK, plate rechecks and the battle walk sound included. |
| `je_mozne_videt`, `q_vidis_postavu`, `mob_test_na_bitvu`, `q_zacit_souboj`, `check_all_mobs`, `mob_alter` | `mob-world.ts` | DONE | Per member: invisible members are skipped unless MOB_SENSE, surprise checks each member's facing, `att_sect` picks the battle's first member. A mob that would start a battle stops next to the party; dialog mobs start their dialog (`MobWorld.startDialog`). |
| Path storage (`register_mob_path`, `send_mob_to`, `save/load_enemy_paths`), `track_mob` | `mob-world.ts:followPath`, `map-script.ts:controlMob`, `map-state.ts` | DONE | Flee paths are registered and the rest of each path is saved with the map state; `send_mob_to` is `controlMob` (MA_GOMOB). |
| `reakce_na_hluk`, `sirit_zvuk` | `mob-world.ts:spreadNoise/reactToNoise` | DONE | Called from flies, `a_pass` alarms and monster procs. |
| `akce_moba_zac`, `flee_monster_zac`, `mobs_hit`, `PodporaStitu`, `knock_player_back`, `mob_strelba`, mob casting | `mob-world.ts:mobBattleAction`, `mobsHit`, `fighters.ts:podporaStitu`, `fly.ts:hitParty`, `dungeon-view.ts:knockPlayer` | DONE | MBA_SPELL calls `mob_cast`; casters of track spells stop at range like rogues and `q_zacit_souboj` starts battle for them; a hlubina kill takes the monster with the victim; an SPL_KNOCK hit pushes the member back through the side's EXIT/PASS macros. `PodporaStitu` replaces the stamina adjustment for melee and thrown hits with EX_SHIELD_BLOCKING (`game_extras` is 0 in the remake, so it is reachable only with `MagicData.extras`). |
| `vyber_potvoru`, `utok_na_sektor`, `knock_mob_back`, `mob_hit`, `mob_check_death`, drops | `mob-world.ts:chooseTarget/attackSector/mobHit/mobCheckDeath`, `map-script.ts:createRandomScaledItem` | DONE | Money (with the `inv[-1]` spell-word quirk), backpack, the oldest destroyed item and 10% random scaled items through `push_item`; death pauses the battle (`pozdrz_akci`). |
| `pick_item_corpse`, `seber_predmet` | `mob-world.ts`, `dungeon-view.ts:corpseItem` | DONE | |
| `get_enemy_face` | `mob-world.ts:enemyFace` | DONE | Default (non-diagonal) walking. |
| `mob_animuj` | `battle.ts:battleTick` (`mobLive`) | DONE | Every live monster is animated each battle tick like `hrat_souboj`. |
| `draw_mob`, `draw_mob_call`, `get_pos`, `mob_select_palette` | `engine/view3d.ts` | DONE | Both `render_scene` passes, invisibility (unless true seeing) and `CheckMobStoned` (`mob-world.ts:checkMobStoned` via `onMob`). |
| `sleep_enemy` | `mob-world.ts:sleepEnemy` | DONE | |
| `mob_check_teleport`, `regen_all_mobs`, `load_enemy_to_map` | `mob-world.ts` | DONE | Teleport and regen ported; `load_enemy_to_map` is only called by the debug console (not ported). |

## Combat

### game/souboje.c (2795 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `vypocet_zasahu`, `mgochrana` | `combat.ts` | DONE | |
| `q_zacit_souboj`, `zacni_souboj`, `start_battle` | `mob-world.ts:testBattle`, `battle.ts:startBattle`, `dungeon-view.ts:startBattleNow` | DONE | Surprise when the party is not facing the monster; MAGLOB_BEFOREBATTLE cancels the battle and clears MOB_IN_BATTLE. |
| `zacatek_kola`, `pc_gain_action`, `vyber_hrace`, `auto_group` | `battle.ts:startRound`, `groups.ts` | DONE | Groups by sector (with C's `inmaphash` check on the wrong member), `vyber_hrace` from `att_player`, the view jumps to the selected member. |
| `zahajit_kolo`, `rozhodni_o_poradi` | `battle.ts:beginRound` | DONE | `autoattack` fixed off (setup screen missing). |
| Programming (`add_pc_action`, `mask_click`, `zrusit_akce`, `souboje_vybrano`, `souboje_dalsi`, `programming_keyboard`, `souboje_clk_throw`) | `battle.ts`, `dungeon-view.ts:onBattleKeydown/soubojeProcs` | DONE | `AC_MAGIC` opens the rune bar and queues the spell (`addMagicAction`). Clicks go through `clk_souboje`: an empty panel spot clears the status text, the throw stores the absolute click position like `souboje_clk_throw` (C passes `xa`/`ya`, so the item flies 17 rows lower than in the main view), the right click only turns. The panel press stays until the next `redraw_scene` (the scene tick or a `prejdi_na_pohled`) repaints the desk; AC_START presses again after the round starts. |
| `program_draw`, `souboje_stisknout`, battle `bott_draw_normal` | `dungeon-view.ts:drawBattleBar`, `drawProgram` | DONE | Group sort order and facing arrows. |
| `jadro_souboje`, `hrat_souboj`, `konec_kola` | `battle.ts:hratSouboj/jadroReady/jadroSouboje/battleTick`, `core`, `endRound`, `dungeon-view.ts:soubojeRedrawing/hratSoubojProc/jadroIdle/battleRoundEnd` | DONE | TM_SCENE runs `souboje_redrawing` while programming, `hrat_souboj` at the battle speed (2 with fast battles) in the core and at the game speed while moving, and `refresh_scene` after the end-of-round entry, each added fresh on a mode change; TM_FLY and TM_REGEN are off in battle and the weapon swing holds TM_SCENE and runs TM_SCENE2. `jadro_souboje` runs as the E_IDLE step after the timers whenever `neco_v_pohybu` is 0, the battle flag is off or `nowait` is set, so `nowait` chains run at once. `neco_v_pohybu` keeps the 2/0 toggle (two `hrat_souboj` steps after each action) and the minwait/maxwait counters; `hrat_souboj` steps the blood, runs `check_players_place` and `do_delay_actions` outside the moving mode. Round end ticks the clock, sleep pool, ONROUND, `kouzla_kola` and timer events and drops the dead stoned members (`removeDeadStoned`). A member under SPL_FEAR runs away on its turn (`strachPostavy`), shown after each step and paused 200 ms like `sleep_ms(200)`, with nothing else running meanwhile (`fearTick`). `build_player_map` runs at round start, after fear and group-flight steps and at the end of the battle; MAGLOB_AFTERBATTLE fires before the after-battle autosave. Spell waits and animations hold the round like `neco_v_pohybu`. |
| `pouzij_zbran`, `select_weapon`, `vypocti_bonus`, `utok_na_sektor`, `pouzij_svitek`, `play_weapon_anim` | `battle.ts:useWeapon/resolveAttack`, `pouzijSvitek`, `fighters.ts`, `mob-world.ts:attackSector` | DONE | `prejdi_na_pohled` with its pause, weapon swing MGIF (mirrored for the left hand, TM_SCENE held and TM_SCENE2 at the battle speed meanwhile) with the hit after hitpos+1 frames, invisibility breaks, weapon spell procs and scrolls cast. |
| `hod_dykou`, `vystrel_sip`, `trace_path`, `zasah_veci`, `throw_fly` | `fly.ts` | DONE | Magic items `area_cast` on impact, hlubina kills the throwing monster. Arrow template magic not copied from the bow. |
| Move/flee (`wire_presun_postavy`, `utek_postavy`, `presun_krok`, `group_flee`, `hromadny_utek`) | `battle.ts`, `dungeon-view.ts:drawProgram` | DONE | The mover steps alone (`chod_s_postavama` in MD_PRESUN), `auto_group` on start. On the boat Run becomes the group flee (Move is ignored), every member is programmed to run, the first runner takes the sector along with 5 actions and `program_draw` shows the run label per member. |
| `souboje_prezbrojeni` | inventory during battle | DONE | |
| Rune and power bar (`display_rune_bar`, `fill_rune`, `runes_mask`, `display_power_bar`, `power`, `power_info`, `ask_who_proc`, `vyber_cil`, `cancel_*`, `select_rune_kbd`, `wire_fly_casting`, `wire_cast_spell`) | `rune-bar.ts`, `dungeon-view.ts` | DONE | The chosen power row flashes white until the next scene tick (`power_bar_redrawing`); H_MS_WHO cursor in the target choice. Clicks go through `clk_runes`/`clk_power`: portraits map through `group_sort`, `ask_who_proc` also answers in the power mode, and the who mode reaches `game_clk_map`. The bar first shows on the first `rune_bar_redrawing` (TM_SCENE) or TM_DELAIER (12 ticks), or at once when a click, key or mouse move over the bar calls `display_rune_bar`; `wire_select_power` re-arms both, and until the power bar shows the rune bar stays with the chosen rune darkened (`fill_rune`). |
| `player_hit`, `player_check_death`, `vymaz_zasahy`, `umirani_postavy`, `manashield_check` | `fighters.ts`, `dungeon-view.ts:syncFighters/onPlayerHit/onPlayerDied` | DONE | Manashield for monster, flying item and spell hits; dead demons run `unaffect_demon`; MAGLOB_ONHITMAN/WOMAN gates the hit sample, MAGLOB_ONDEADMAN/WOMAN fires on death and a body in water, lava or a whirlpool is removed (`sektor=0`). `vymaz_zasahy` runs from TM_CLEAR_ZASAHY timers and clears the badge only if the damage did not change. `utek` is kept on the character after the battle. |
| `send_experience`, `send_weapon_skill`, `check_player_new_level`, `rozdelit_skryte_bonusy` | `mob-world.ts`, `fighters.ts` | DONE | Demons gain nothing; hlubina level 1 kills the attacker. |
| `check_end_game`, `wire_end_game`, `end_game_end_phase`, `kbd_end_game` | `groups.ts:checkEndGame`, `dungeon-view.ts:wireEndGame/drawEndGame` | DONE | `konec_kola`, a living group on another map is taken back there, MAGLOB_ONDEADALL, death screen, then the load screen (`wire_save_load(2)`, the end-game click map with KONEC back to the menu); no `effect_show` reveal. |
| `uprav_podle_kondice`, `pomala_regenerace_postavy` | `mob-world.ts`, `survival.ts` | DONE | AC_STAND now includes `check_map_specials` and `check_jidlo_voda`. |

## Magic

### game/kouzla.c (2205 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `load_spells_legacy_format` | `spells.ts:parseLegacySpellTable`, `main.ts:loadMagicData` | DONE | KOUZLA.DAT loaded at runtime; names decoded from Kamenický (no spells.csv translation). |
| Spell script bytecode (every `S_*` opcode), `call_spell` | `magic.ts:callSpell` | DONE | Twins pairing, short/word widths, unknown-opcode text as in C. |
| `get_spell_mana/um/used/track/teleport` | `spells.ts` | DONE | |
| `get_spell_color`, `get_spell_info`, `get_rune_enable`, `get_rune_name`, `ask_who` | `magic.ts` | DONE | |
| `cast` | `magic.ts:cast` | DONE | Range check, trace in battle, skill/backfire roll, BEFOREMAGIC/ONSPELLID/AFTERMAGIC, mana battery. EX_RANDOM_BACKFIRES supported but `game_extras` is 0. |
| `mob_cast`, `thing_cast`, `area_cast`, `add_group_spell`, `add_spell` | `magic.ts` | DONE | New spells take the highest free slot like C. |
| `kouzla_kola`, `kouzla_anm`, `kouzla_init` | `magic.ts`, `dungeon-view.ts:magicFrame`, `battleRoundEnd`, `regenHost` | DONE | |
| `spell_end`, `spell_end_global`, `unaffect`, `unaffect_demon`, `remove_all_mob_spells`, `reinit_kouzla_full` | `magic.ts` | DONE | `remove_all_mob_spells` runs on leaving a map. The NULL dereference after a spell ends inside those loops is guarded. |
| `zmen_vlastnost(_percent)`, `set_flag`, `hod_na_uspech` | `magic.ts` | DONE | SPL_* flags now reach combat. |
| `spell_hit`, `spell_hit_zivel`, `spell_drain`, `set_kondice_mana`, `spell_mana_steal`, `calc_rand_value`, `spell_create`, `spell_create_weapon`, `spell_throw`, `spell_vzplanuti*` | `magic.ts` | DONE | Unsigned `rnd()` and unsigned zivel scaling emulated; the vzplanuti bursts run from TM_VZPLANUTI timers on the timer list (25 ticks, `count-1` calls). |
| `spell_special` (automap, pripojeni, chveni, default effect, true seeing, score, halucinace, teleport, phase door, summon, hlubina, mana battery, vahy, speed, demon, vzplanuti, teleport sector, open teleport) | `magic.ts:spellSpecial` | DONE | Single-member teleport/summon move that member and fix the groups (`add_to_group`, `zmen_skupinu`); pripojeni ports C's second-loop bug. `calculatePhaseDoor` uses `rand()` with RAND_MAX 0x7fff. |
| Demon transform family (`zmena_na_demona`, `zmena_z_demona`, `zmena_demona`, `spell_demon`, `unaffect_after_demon`) | `magic.ts` | DONE | Demons are POSTAVY.DAT templates 3-5; the saved character rides in `Character.demonSave`. |
| `play_anim`, `animace_kouzla`, `spell_anim`, `spell_sound`, `play_big_mgif_animation` | `video/mgif-play.ts`, `dungeon-view.ts:startSpellAnim` | DONE | LZW/delta/copy decoding and keying match C; `anim_mirror` for weapon swings. |
| `save_spells`, `load_spells` | `magic.ts`, `save.ts`, `dungeon-view.ts:saveGame/loadGame` | DONE | JSON in the localStorage save; loaded spells fill slots 0..n-1 like C. |
| Consumers: true seeing walls, `show_lives` numbers, `set_blind` | `engine/view3d.ts`, `dungeon-view.ts:setBlind` | DONE | |

## Dialogs and secondary screens

### game/dialogy.c (1530 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `find_paragraph`, `find_pgnum`, `goto_paragraph`, `Get_short`, `Get_string`, `transfer_text`, `oper_balance`, flag helpers | `dialogs.ts` | DONE | A missing paragraph falls back to the first record like the original. Continued P_STRING pieces keep their marker byte. Code page 2 is decoded as windows-1250. |
| `do_dialog` (opcodes 128-201, 255, 518/519) | `dialogs.ts:doDialog` | DONE | Ops 175/182/183 stop the VM and resume after the who pick, the dark screen or the sleep. |
| Dialog window, text, choices (`show_desc`, `redraw_text`, `draw_all`, `case_click`, `key_check`, `dialog_cont`, `create_back_pic`) | `dialog-screen.ts`, `dungeon-view.ts:drawDialog`, `onDialog*` | DONE | Matches the native `dialog` compare. Esc quits, F1 setup, F3 load, top-bar buttons. |
| `dialog_anim`, `run_anim` | `dungeon-view.ts:dialogAnimResume` | DONE | Plays the MGIF at 17,34 with speed/repeat. Resumed like the task by the E_WATCH and E_IDLE `tasker` calls of each poll: a frame plays when the counter is 0, the counter drops once per timer value change seen. Unexercised: no shipped dialog uses op 161. |
| `join_character`, `drop_character`, `dlg_ask_who` | `dungeon-view.ts:dialogHost`, `onDialogMouseDown` | DONE | H_MS_WHO cursor while choosing. |
| Helper actions (`pract`, `pract_to`, `test_vls`, `nahodne`, `pc_xicht`, `spat`, `dark_screen`, `najist_postavy`, `cast_spell`, `teleport_group`, `dlg_start_battle`, item checks) | `dialogs.ts`, `dungeon-view.ts:dialogHost` | DONE | `dark_screen` keeps the original quirk (lives/mana/stamina only change when they overflow) and ends on the first poll whose timer value reaches the start value plus `time*50`, after that poll's events, like its `do_events` loop. `isall`, `teleport_group`, `nahodne`, `najist_postavy` and `can_select_player` use member sectors; joins enter the current group. `lecho` appends to the story file; op 149 plays the FX_BOOK sparkle. |
| `save_dialog_info`, `load_dialog_info` | `dialogs.ts`, `save.ts` | DONE | Visited/first bits in the JSON save; the flag map is saved with the global flags. |

`dlglib.c` (standalone test harness) and `wizard.c` are not in the CMake build: N/A.

### game/kniha.c (709 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `add_text_to_book`, `seek_section`, `read_text`, `read_tag`, `read_set`, `insert_picture`, `save_line_*`, `next_line`, `insert_num`/`read_num` | `book.ts:Book` | DONE | Byte-exact layout (static read buffer quirks included), Windows-1250 sections via `windows2kamenik`. Text files are fetched as `<name>.ENC` (`enc_open` fallback); a missing section is ignored instead of `exit(1)`. |
| `write_book`, `displ_picture`, `count_pages` | `book.ts:layoutBook/drawBookPage`, `Book.countPages` | DONE | Matches the native book (1-2 and 3-4 compared). |
| `save_book`, `load_book` | `Book.save/load`, `save.ts` (`script.book`) | DONE | In the JSON save instead of `_BOOK.TMP`. |
| `wire_kniha`, `unwire_kniha`, `page_change`, `exit_kniha`, `kniha_keyboard_proc` (automap.c) | `dungeon-view.ts:goBook/pageChange/exitBook` | DONE | Book icon, F6, clicks on the halves (`clk_kniha`), arrows, Escape/right click, KNIHA.WAV, MAGLOB_BEFOREBOOK/AFTERBOOK; every page turn rewires the book like `page_change` → `wire_kniha` (MAGLOB_BEFOREBOOK, then MAGLOB_AFTERBOOK from `unwire_kniha`). `autoopenaction` (EX_AUTOOPENBOOK) is not ported. |

### game/automap.c (1115 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `show_automap`, `draw_automap`, `draw_amap_sector`, `map_keyboard`, `shift_map_to_center`, `check_for_layer`, `displ_button` | `engine/automap.ts`, `dungeon-view.ts:openAutomap` | DONE | M/Tab, map icon in the top bar, pan, layers, Zpět, right click to close. Matches the native screen, clock line included. |
| Visited tracking (`crt_minimap_itr` MC_AUTOMAP) | `engine/view3d.ts:createMinimap`, `map-state.ts` | DONE | Visited sectors are kept per map in the store and in the save. |
| `zobraz_herni_cas`, `herni_cas` | `engine/automap.ts:herniCas/automapClock` | DONE | texty[145-152]. |
| `psani_poznamek` family, `hledej_poznamku`, `save_text_to_map`, `ukaz_vsechny_texty_v_mape` | `engine/automap.ts`, `dungeon-view.ts:psaniPoznamek/onNoteKeydown` | DONE | Typing uses `KeyboardEvent.key`, so non-Kamenický characters become `?`. |
| `save_map_description`, `load_map_description` | `SavedMapState.notes` (`map-state.ts`) | DONE | Per map in the store and the save. |
| `draw_medium_map` | `engine/automap.ts:drawMediumMap`, `dungeon-view.ts:drawMediumMapOverlay` | DONE | In battle, with `minimap_enabled` or with EX_ALWAYS_MINIMAP. `minimap_enabled` comes from `?exploration_minimap=<value>`, read with `ini_get_boolean` (`platform/ini.ts`), the URL standing in for the `[gameplay]` ini key like `?lang=`/`?adv=` stand in for the command line. |
| `map_menu`, `displ_button`, `wire_glob_map_control`, `map_menu_glob_map`, `show_automap` button masks | `dungeon-view.ts:mapMenu`, `drawAutomapButtons` | DONE | Enabled while `ScriptGlobals.enableGlmap` (dialog op 186, saved) is set. MAGLOB_BEFOREMAPOPEN/AFTERMAPOPEN fire. |
| `select_teleport_target`, `map_target_select` | `dungeon-view.ts:withTeleportTarget` | DONE | Ported with the magic phase. |

### game/globmap.c (721 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `do_script`, `test_kriterii`, `proved_prikaz`, `preskoc_prikaz`, `cti_*`, `find_symbol` | `globmap.ts:runGlobMap` | DONE | Including the table-order quirk that makes INDEX and SECTOR unknown. Script errors abort the map instead of exiting the game. |
| `wire_global_map`, `global_map_point`, `unwire_global_map` | `dungeon-view.ts:wireGlobMapControl/drawGlobalMap/onGlobalMap*` | DONE | ROVMAPGL index lookup, TINY hover label, right click (always closes, `global_map_point` runs before `map_menu_glob_map`), no keyboard handler like C. H_MS_ZARE cursor with the finger at 5,5 over named places, H_MS_WHO in the select mode. |
| `load_index_map`, `find_leave_place`, `flp_validate` | `dungeon-view.ts:loadIndexMap`, `globmap.ts:findLeavePlace` | DONE | Travel enters the map through `enterLevel` with start 0; texty[121] when no leave sector. |
| `wire_automap_file`, `unwire_automap_file`, `set_select_mode` | `dungeon-view.ts:wireAutomapFile`, `mapMenu` | DONE | Shows a visited map's automap and notes from the store. |
| `MA_GLOBE` | `map-script.ts` | DONE | This is the global-event macro (phase 1), not the world map. |

### game/menu.c (655 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `enter_menu`, `init_menu_entries` | `main-menu.ts`, `main.ts` | DONE | `Version: <git describe>` in FONT5X8 at the bottom right, `effect_show`, the counter and button frames kept across calls, one extra timer tick after the pressed button returns. Menu music: `create_playlist(texty[1])` once, the next track on the first `enter_menu` and after the intro; returning from a game session restarts it. Escape no longer quits (not in `klavesnice`). |
| `prehraj_animaci_v_menu`, `nahraj_rozdilovy_pcx`, `rozdily` | `main-menu.ts`, `main.ts:loadLogoFrames` | DONE | LOGO01..29 as xor deltas against LOGO00's indices through each frame's palette, one frame per 3 ticks of 25 ms. |
| `zobraz_podle_masky`, `promacknuti`, `vymacknout`, `click`, `klavesnice` | `main-menu.ts`, `gui/menu-nav.ts` | DONE | Buttons follow mouse movement and select on press like the click map. |
| Credits (`titles`, `run_titles`, `get_next_title`, `insert_next_line`, `scan_lines`, `get_max_extend`) | `game/titles.ts` | DONE | TITULKY.ENC over TITULKY.PCX, every star command, the second buffer with BGSWITCHBIT, timer-paced scrolling; any key ends it. Compared natively (`credits`, `endtext`). |
| `konec_hry` | `game/titles.ts:konecHry` | DONE | Black fade, texty[205] playlist, 150 timer units, ENDTEXT (ends by itself or on a key), two ticks, TITULKY until a key, music off, black fade, 150 units. `ach_event_end_game` is not needed. Not played through in the browser (no save near the end). |
| Intro (`play_anim(7)`, `play_movie_seq`, `play_animation`, `PlayMGFFile`, `StretchImageHQ`, `show_title`, `BigPlayProc`) | `video/video-player.ts`, `main.ts:playAnim` | DONE | The unkeyed palette, the 640x360 stretch with darkened odd rows, INTRO.TXT subtitles (plain text first, .ENC fallback like `enc_open`), `change_music(NULL)` first, a key skips (mouse clicks do not, like `_bios_keybrd`). Compared natively (`intro`). |

### game/setup.c (276 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `new_setup`, `show_setup_desktop`, `checkbox_animator`, `exit_setup`, `setup_keyboard`, `unwire_setup` | `setup-screen.ts`, `dungeon-view.ts:gameSetup/exitSetup/onSetup*` | DONE | Matches the native window; `checkbox_animator` runs from TM_CHECKBOX (4 ticks). Settings persist in localStorage (no ini) and ride in every save like S_SAVE (loading a game applies them). |
| `do_setup_change`, `change_zoom`, `change_turn` | `setup-screen.ts:changeSlider/clickCheckbox`, `applySettings` | PARTIAL | Effect and master volume, music, bass, treble, channel swap, game speed, walk/turn speed, fast battles, autoattack, show names and portrait sort are used. The CRT filter checkbox is stored only: it drives an SDL scanline shader the canvas port does not have. |
| `GamePause`, `GameResume` | none | N/A | Unreachable in the original (the key is commented out). |

### game/console.c (814 lines)
Debug console and commands: MISSING, low priority.

## Save, sound, misc

### game/gamesave.c (2005 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `save_game`, `load_game` | `save.ts:saveGameFile/loadGameFile`, `dungeon-view.ts:saveGameNow/loadSave`, `main.ts:loadSavedGame` | DONE | One localStorage entry `skeldal:sav.<campaign>.<slot id>[-autosave]` holding the 31-character name and the JSON save; the campaign starts on the first save and is taken from the loaded file name. Battles end with `konec_kola` before a load. Every save (autosaves included) ends with `play_fx_at(FX_SAVE)`; when the save cannot be written the message box comes first and the sparkle plays after it closes, like the blocking `message()`. |
| `save_basic_info`, `load_basic_info` | `dungeon-view.ts:buildSave/loadSave`, `save.ts:saveSettingsOf/loadSettingsInto` | DONE | Every S_SAVE field as JSON: view, gold, group, settings (sound values clamped to a byte, timer speed in the game flags), game time, runes, sleep pool, picked item, added items, spells, party with demon saves, dialog info, destroyed items. `savegame.ts` (the binary 76-byte header) stays unwired. |
| `save_map_state`, `load_map_state_ex`, `load_org_map`, item/daction savers, `save_vyklenky`, `save_all_fly` | `map-state.ts` | DONE | Diff against the freshly parsed map, live mobs (without MOB_F2_DONT_SAVE), enemy paths, flag_map, dactions, macro states, codelocks, items, niche items, flying items, automap and disclosed (with the original quirk that every automapped sector is saved as disclosed too), map notes; kept in memory for every visited map and in the save. `reset_mobiles` is only set by the debug console (not ported). |
| Global events, shops, book savers | `save.ts:restoreGlobals` | DONE | Global events, game time, sleep pool, gold, runes, the book, `enable_glmap`, dialog paragraphs and shop state are in the JSON save. |
| Temp-storage archive (`pack_all_status`, …) | `SerializedStore` in the JSON save | DONE | The map store is the temp storage; `playtime` and `_STORY.TMP` ride in `script.playTime` and `script.story`. |
| Slot list, save/load UI, naming, story preview, story file (`get_all_savegames`, `wire_save_load`, `redraw_save/load`, `place_name`, `select_slot`, `read_story`, `redraw_story_bar`, `updown_scroll`, `saveload_keyboard(_menu)`, `save_as_dialog`, `clk_*_proc`, `load_save_pos_ingame`, `write_story_text`) | `save.ts`, `game/saveload-screen.ts`, `dungeon-view.ts:wireSaveLoad/clkSaveload`, `main.ts:loadSavedGame` | DONE | Newest-first list per campaign (all campaigns from the main menu), 10 rows with scrolling, the `auto` mark, name squeezing above 210 px, story wrapped to 241 px with held scroll arrows, the four click maps (save, load, end game, menu) and their keys. Matches the native `save` and `load` compares. The game timers are paused while the screen is open. |
| Autosave (`do_autosave`, `autosave()`, `autosave_on_enter`) | `dungeon-view.ts:doAutosave/autosave`, `save.ts:doAutosaveCleanup` | DONE | Removes the campaign's autosaves unless a dead member is on this map, saves `<map name> [hh:mm]` with the `-autosave` suffix. F5, before sleeping, after a battle (after MAGLOB_AFTERBATTLE), after an MA_LOADL map change; the setup checkbox gates `autosave()`. MAGLOB_AFTERSAVE fires after a save from the save screen. |

### game/sndandmus.c (724 lines)
| Original function(s) | Port location | Status | Notes |
|---|---|---|---|
| `wav_load` | `audio/wav.ts`, `audio/sndandmus.ts:sample` | DONE | Decoded once per name and cached like the handle. |
| MUS decode (`libs/music.cpp`) | `audio/mus.ts:MusStream` | DONE | Block-by-block streaming with `put_back`, including the zero-code quirk. `decodeMus` stays for the tests. |
| SDL mixer (`platform/sdl/wave_source.h`, `wave_mixer.h`, `sound_mixer.h`, `sound_filter.cpp`) | `audio/mixer.ts` | DONE | Linear interpolation (the stereo frame quirk too), loops, `break_loop`, `stop_after`, per-sample volume fades at 2e-4, the RBJ low/high shelf at 200/2000 Hz and the clip factor, in float32. |
| Platform sound (`platform/sdl/sound.cpp`) | `audio/sound-device.ts`, `audio/mixer-engine.ts`, `audio/worklet/mixer-worklet.ts`, `audio/web-audio.ts` | DONE | Channel presets, master/effect/music volume, swap, bass/treble in dB (`data/25`), the 0x40000-byte music ring buffer with `fade_music`, `stop_music`, the alternating music tracks and the end-of-song callback. The mixer runs in an AudioWorklet (`MixerEngine`, the same `mixer.ts` code) in 1024-sample blocks like the SDL callback; the game thread posts the sample, volume and ring-buffer writes and mirrors the active tracks and the music read position from the report after each block (a just started channel counts as busy until reported). ScriptProcessorNode on the main thread remains the fallback when AudioWorklet is missing. The AudioContext starts on the first pointer or key event. MUS files are prefetched (`createMusicLoader.prefetch`, pinned per group): the map loader waits for the tracks of level text 0 and fetches the MA_MUSIC playlists (and texty[205] when the map has MA_ENDGM) in the background, and the menu playlist loads while the intro plays, so `change_music` starts at once like the disk read in C; any other track is fetched on demand. `audio/playback.ts` and `audio/sound-bank.ts` (except `parseSoundTable` and `createSoundTable`) are no longer used. |
| Playlist (`create_playlist`, `get_next_music_from_playlist`, `purge_playlist`) | `audio/sndandmus.ts` | DONE | RANDOM/FORWARD/FIRST, the played marks and the missing-file stop. A file is treated as missing once its fetch failed. |
| `play_effekt`, `recalc_volumes`, `build_dungeon_sound_map`, `set_channel_volume_from_sector`, `calc_volume` | `audio/sndandmus.ts`, `dungeon-view.ts:recalcVolumes/syncSoundView` | DONE | Distance per listener side through SD_TRANSPARENT sides (BFS with the 128-entry wrapping queue, depth 32), stereo by side, random stereo (bit 8), offsets, own frequency and loops; out-of-earshot looping tracks start when the party comes near. `recalc_volumes` runs whenever the view sector or direction changes and when the main view is wired again (closing inventory, map, book, setup, dialogs, shops, runes, message boxes, battle start and end). |
| `play_sample_at_sector/channel`, `find_free_channel`, `release_channel`, `stop_track(_free)`, `mute_all_tracks`, `kill_all_sounds`, `test_playing`, `enable_sound` | `audio/sndandmus.ts` | DONE | UI samples on channels 20+ (PUT_INV 0, OBLECI/JIDLO/LEKTVAR/KNIHA/OBCHOD 1, TELEPIN 2, spell sounds 0). Overlays mute positional tracks, sleeping disables sound, map changes and loads kill all sounds and purge the playlist. |
| `PrepareVideoSound`, `LoadNextVideoFrame`, `DoneVideoSound` | `audio/sound-device.ts` | DONE | The 22050 Hz 226 KB track, writes from 65536, the per-channel accumulators through the amplitude table; the video waits for buffer space, so the sound paces the frames. `mix_back_sound` skips while a video plays (the original never calls it then). Without a running AudioContext `web-audio.ts` mixes in real time into a scratch buffer, like a dummy device. |
| `start_play_flute`, `stop_play_flute` | `audio/sndandmus.ts` | DONE | FLETNA.WAV at 16000·2^(note/12) Hz, 0x1665 bytes looping from 0xADE, the tail on release, eight rotating channels from 30. |

### Other files
| File | Status | Notes |
|---|---|---|
| `lang.c` | DONE | `game/lang.ts`: `?lang=<folder>` selects `lang/<folder>` like `-l`. The CSV reader follows `csv.hpp`/`stringtable_load` (id/string columns by name, quotes, control characters skipped at line starts, ids cast to int). Patched: `texty[]` (ui.csv), INTRO.TXT subtitles (intro.csv), level texts (map_<map>.csv), map names (mapnames.csv by `fnv1a_hash`), item names and descriptions, spell names, shop keepers (shops.csv) and dialog strings (dialogs.csv by DIALOGY.DAT offset; continuation strings by the marker offset like `Get_string`, so the shipped English continuations stay Czech in C and here). book.txt, end_titles.txt and epilog.txt replace the book and title files, gfx.ddl is chained before SKELDAL.DDL. The dev server allowlists the lang files. |
| `advconfig.c` | DONE | `game/advconfig.ts`: `?adv=<file>` reads the adventure config like `-a` (then no language, like C): DEFAULT_MAP, PATCH_FILE (chained before SKELDAL.DDL like `add_patch_file`), PATCH and the per-adventure save folder. The CESTA_* path keys are parsed but have no effect: the web port loads everything from the DDL and the dev-data folders. `patch_mode` (loose files overriding the DDL) has no filesystem to read from. |
| `encrypt.c` | DONE (decode side) | `enc-file.ts:decodeRunningSumCipher`. |
| `transav.c`, `gen_stringtable.c`, `serial.c` | N/A | Standalone tools. |
