# Droptown

A board game for one TV and 3 to 10 people. It is best with 5 to 8, and groups of 3 to 5 get their own small table rules. A full game with 7 takes about 40 minutes.

The city floats, and it is falling. Every round the table votes one district out of the sky. Its houses go with it, and so does its power, so each vote deletes a rule from the game. Everyone secretly has one district to save and one to sink.

## Play

**[Play it in the browser](https://aumpatel16.github.io/droptown/)** on the computer that is connected to the TV. Press **Play**, and everybody scans the code with their phone.

Or run it at home, on your own Wi-Fi:

    python3 play.py

(on a Mac you can also double-click `Play Droptown.command`). The game opens in the browser and shows a code. Everybody scans it with their phone's camera and types a name. Phones must be on the same Wi-Fi, there is nothing to install, and nothing leaves your home network. Press **F** for full screen, and keep the window that started the game open.

Without phones, open `index.html` directly. Everybody then votes by holding up fingers, and looks at their secret card on the TV one at a time. You can also mix: anyone without a phone votes with fingers.

## What the phone does

- **Vote.** Nothing is picked at the start. You can change your pick until the time is up. After that it is locked, and nothing picked means no vote. If everybody taps "I'm done", the vote ends early.
- **Card.** Press and hold to see your Home, your Rival and your character. When you can use your character, a button also appears on the first page.
- **Deals.** Give coins, or offer a secret deal: "5 coins if the Harbor falls this round". It pays by itself, so nobody can break it.
- **Dice.** Tap Roll for your turn, your duels and the Casino. The dice land on the TV and show on your phone too. You still pick where to fly on the TV, which has its own Roll button in case a phone is asleep.
- **Bets.** Bet 1 to 5 coins on a duel, or 2 on the Casino, within 15 seconds.
- **Clues and city.** What is known about each player, how everybody voted, a place for your own guesses, and every power and character.

The game saves itself after every move. If the browser closes, choose **Resume** on the title screen.

## The link and the home version

The link is this repository, served by GitHub Pages from the `main` branch.

On the link, phones can join from anywhere, not only from the same Wi-Fi. A web page cannot talk to phones by itself, so there the messages travel through two free public relays (broker.emqx.io and broker.hivemq.com). They are encrypted with a key that is only in the code on the TV, so the relays cannot read them. Those relays are run by other companies and come without a guarantee. If they are ever down, use `play.py` or fingers.

## Rules

**Goal.** Be the richest when the city lands after 7 rounds (5 in a quick game).

**The city.** 12 of the 18 districts are dealt each game. Choose Classic in the lobby for the same 12 every time.

**Your card.** A Home to save (+18 coins if it still flies at the end) and a Rival to sink (+10 if it has fallen). Two players can share a Home, never three.

**Your character.** One of 12 special rules, secret until you use it. Some work by themselves, some once. You can switch characters off in the lobby.

**Your turn.** Roll two dice, on the TV or with the Roll button on your phone. One flies you clockwise, the other pays you. You choose which. Then do one thing:

- **Build a house** for 5 coins. It pays you 2 whenever anyone lands there and is worth 8 at the end. A district holds 6.
- **Use the district's power.** All 18 are different.
- **Unmask a player.** Name their Home. Right: take 8 coins from them. Wrong: pay them 4. Once the clues leave only one district, everybody knows it, and it can't be unmasked any more.
- **Busk** for 2 coins. This is always possible.

Doubles: do two different things.

**Small table.** With 3 to 5 players the city has 9 districts and lands after 6 rounds (4 in a quick game). Everybody starts with one house where they stand, and houses pay 3 instead of 2. On the big city, a small group would often have a district to vote out that hurts nobody, and hardly anybody would visit the houses. The lobby shows a switch for this, so you can also play the original rules. The video explains the original rules.

**The vote.** Three districts are in danger: the one under the storm and the two heaviest. Each house weighs 1 and an anvil weighs 3. Argue, bribe and lie, and vote before the time is up. No pick, no vote. Then the votes are shown, and a character such as the Ghost can still change them. The district with the most votes falls. The poorest player breaks ties, also when nobody voted.

**Side bets.** Before a duel, everybody else has 15 seconds to bet 1 to 5 coins on who wins. Before a turn at the Casino, 2 coins on how it ends.

**Whose turn is it?** The list on the TV runs in turn order: whoever starts the round is at the top. Each player reads Done, Now, Next or To go. The start moves on by one player every round.

**When it falls.** Its houses and power are gone. Anyone standing on it pays 3. If it was your Home, you get 10 coins and your vote counts twice from then on.

**Forecasts.** From round 2, each round has a twist, such as Gold Rush or Opposite Day.

## How it was tested

| Check | Command (macOS) | What it does |
| --- | --- | --- |
| Rules | `sim/fuzz.sh 8000` | Plays random games and checks every rule after every move: never stuck, always exactly three districts in danger, no negative coins, every coin accounted for |
| Balance | `sim/run.sh 700` | Smart computer players against each other and against one-track strategies |
| Characters | `sim/chars.sh 4000` | How often each secret character wins |
| Screens | `python3 tools/playtest.py` | Clicks through six complete games in real browsers |
| Sound | `python3 tools/soundtest.py` | Measures every soundtrack and volume slider |
| Phones | `python3 tools/phonetest.py` | Plays four complete games with 3 to 8 real phone pages joined over Wi-Fi |
| Dice and bets | `python3 tools/phonedice.py` | Who may roll, when bets close, what they pay |
| Characters on screen | `python3 tools/phonechar.py` | Every character can be found and used at the right moment, on phones and on the TV |
| Turn order | `python3 tools/turntest.py` | The player list is right at every moment of whole games with 3, 7 and 10 players, and on phones |
| Side bets | `python3 tools/betstest.py` | Bets reach every phone, also one that was locked, and nobody at the TV can cut them off |
| Spying and unmasking | `python3 tools/cluetest.py` | Nobody is spied on twice, and a Home everybody knows cannot be unmasked |
| The public link | `python3 tools/onlinetest.py` | Every file is online, two complete games with phones over the internet, a phone that loses its connection, and each relay on its own |
| Phone rules | `python3 tools/phonerules.py` | Late votes, empty votes, secrets, deals, taken names, reloads and restarts |

All prices and rewards are in one table at the top of `js/engine.js`. If you change them, run the balance report again, and update the numbers in the film.

## Files

- `js/engine.js` rules, `js/bots.js` computer players, `js/ui.js` screens
- `js/gl.js` 3D renderer, `js/world.js` the city, `js/audio.js` sound effects and volume, `js/tracks.js` the soundtracks (all made in code)
- `play.py` runs the game at home, `phone.html` the phone page, `js/phones.js` the TV's side of it, `js/net.js` the connection
- `media/` the video and district pictures
- `tools/film.py` rebuilds the video, `tools/voice.py` records its narration

The narrator is [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), an open AI voice (Apache 2.0 licence). The voice is `af_heart` at speed 0.95. The recorded lines are in `tools/voice/`. To change the wording, edit the script at the top of `tools/film.js`, run `tools/voice.py` (it lists the files it needs), then `tools/film.py`.

## Copyright

Copyright © 2026 AumPatel16. All rights reserved. You are welcome to play at the link above, but not to copy, change, host or sell the game without written permission. See [LICENSE](LICENSE).
