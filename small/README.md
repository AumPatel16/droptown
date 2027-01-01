# Droptown Small Table

Droptown for 4 or 5 people (3 also works). **[Play it in the browser](https://aumpatel16.github.io/droptown/small/)**

This is a separate copy of the game, so the main one stays as it is while we try this out. Its saved games and players are its own.

To run it on your own Wi-Fi instead: `python3 small/play.py` from the repository's main folder.

## What is different

| | Main game | Small Table |
| --- | --- | --- |
| Players | 3 to 10 | 3 to 5 |
| Districts | 12 of 18 | 9 of 18 |
| Rounds | 7 (quick game: 5) | 6 (quick game: 4) |
| Houses at the start | none | one each, where you stand |
| A house pays | 2 per visit | 3 per visit |

Everything else is the same. With 4 players on the big city, 77% of votes had a choice that hurt nobody, against 35% here, and never building a house won as often as building. These numbers come from simulated games between computer players.

## The video

`tools/film.py` rebuilds `media/how-to-play.mp4` (needs ffmpeg and Chrome, and looks best with the Futura or Jost font installed). `tools/voice.py` records the narration; `LINES=1,3` records only those lines again.

## Putting it into the main game

The branch `claude/small-table` holds the main game with these rules built in: it picks them by itself for 3 to 5 players, with a switch in the lobby. The video for it is the one in this folder.
