# Audio credits

The background loops and the door sound are CC0 (public domain dedication). Credit is not required, but is given here.
Licences were read on each source page on 2026-12-21.

| File | Used for | Source | Author | Licence |
|---|---|---|---|---|
| `lobby.ogg`, `lobby.mp3` | Landing page, loading screen and lobby | [Insistent: background loop](https://opengameart.org/content/insistent-background-loop) (OpenGameArt) | yd | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `room.ogg`, `room.mp3` | Room tone during the game | [Factory ambiance](https://opengameart.org/content/factory-ambiance) (OpenGameArt) | yd | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `door.ogg`, `door.mp3` | Blast door clang at the ending | [100 CC0 metal and wood SFX](https://opengameart.org/content/100-cc0-metal-and-wood-sfx) (OpenGameArt): `metal_slam_01` and `metal_close_01` | rubberduck | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

`bots/<language>/<voice>/*.mp3`: the bots' lines from `content/botlines.js`, made on 2026-12-22 with ElevenLabs (model `eleven_v4`) on the owner's paid plan.
Computer voices, no recordings of people we asked: Liam (`m-young`), George (`m-old`), Jessica (`w-young`), Matilda (`w-old`). 40 kbps mono, silence cut, about -17 LUFS.

## Processing

Both files were edited from the originals:

- The first and last 4 seconds were crossfaded (equal power) so the loop has no seam.
  `lobby` is 2:04.7 long, `room` is 1:59.0.
- Loudness was evened out to about -22 LUFS. The levels in the mix are set in `js/sound.js`.
- `.ogg` is Opus (112 kbps) and is used by browsers that can play it; `.mp3` (VBR ~V3) is the fallback for older Safari.

`door` was made from two of the pack's sounds: the slam pitched down by 20% and the close pitched down by 30% and delayed 0.38 s, with a 40 Hz sine boom and a short echo added.

The other sound effects (typewriter tick, card flip, stamp, alarm, beep) are synthesised in `js/sound.js` and need no credit.
