# JUPITER 2011

*they're in the vents*

An incremental game about the 2011 Jupiter Incident, played from the side of the Kies.
A fan-made parody of the internet story. None of it happened.

**Version 0.7.0** is the whole story: six FILEs, roughly two hours of play, two endings, and a
way to tell it again (with your choices carrying into the next version).

| FILE | Name | What happens |
|---|---|---|
| 01 | THE NEXUS | The Velaani build the Torment Nexus. You wake up inside it. |
| 02 | UNDER THE ICE | You nest under Europa and lure a crewed mission. |
| 03 | ODYSSEY 9 | The 2011 incident, from inside the vents. |
| 04 | THE RECORDING | The black box goes viral. Case returns. You take Human Space. |
| 05 | THE REACH | Out to 1,000 light-years. Trisolarans, Fithp, and the faces you can wear. |
| 06 | I'M STILL OUT HERE | The galaxy goes quiet. Case comes home to Europa. The last ship. |

After the ending you can **fall again**: fold the hive into a seed and tell the story over, with
keys that make every later version faster (see KEYS below).

---

## How to play

Play it in your browser at **https://roboryman.github.io/Jupiter2011/**. Progress saves in
your browser automatically.

### Controls

| Key | Does |
|---|---|
| **Space** | harvest (tap; holding does nothing) |
| **1–9, 0** | buy that brood (in list order) |
| **Shift + number** | buy as many of that brood as you can afford |
| **B** | cycle buy amount ×1 / ×10 / ×25 / MAX |
| **A** | grow a Hand (auto-harvester) |
| **G** | catch a Pale Soul |
| **W** | subjugate the next world (FILE 04 onward) |
| **M** | open the map (once Odyssey 9 launches) |
| **H M L K R S** | Hive, Map, Lattice, Keys, Records, Settings |
| **Esc** | close a caption card, the black box, or the maximised Lattice |

Everything also works with the mouse or touch. Nothing important needs hovering.

### Systems at a glance

- **Hunger** fills while you harvest fast (harvests worth more) and drains on its own, faster
  when you stop. **Stillness** fills while you *don't* click (broods earn more); the eye's lids
  close as it fills. Neither play style is punished.
- **Hands** (from early FILE 01) circle the eye and harvest on their own: slow at first, upgraded
  until they can keep Hunger up by themselves. They never break Stillness.
- **Per second** counts everything: broods, Hands and your own clicking (split shown underneath).
- **Pale Souls** drift by every few minutes for a bonus.
- **Projects** move the story. **Transmissions** are messages you answer one of two ways, each with
  a small permanent bonus. They wait as long as you like.
- **The Lattice** (FILE 02+) is the research tree, paid with echoes: a map of nodes you drag
  around, or MAXIMISE to fill the window. Not every node is connected to the others.
- **The voyage** (FILE 02): Odyssey 9 launches on 28 Nov 2008 and takes a fixed 999 days to
  reach Europa (24 Aug 2011), like a real transfer orbit to Jupiter. Harvesting doesn't change
  that. Awake, the calendar runs on its own (about 9 minutes for the whole trip); once you have
  whispered to the ship's navigation computer you can **SLEEP** (Z) and watch the solar system
  run fast until the ship arrives. Nothing is harvested while you sleep, but the hive wakes
  starving and still: full Hunger and full Stillness.
- **The Map** (mid FILE 02+) tracks Odyssey 9 to Jupiter, then the worlds you take, then the stars.
- **Forms** (FILE 05): wear the face of a species you have taken for its strengths.
- **The black box** (FILE 04+): play the recording as a transcript. Some lines are yours.
- **The log** shows the newest entry at the top (Settings can switch it back to oldest first).
  The **Archive** (Records tab) keeps every story entry; the log only shows the latest 50.
- **Subjugation** (FILE 04+): take worlds one by one. Each world does one job (Harvest, Swarm or
  Listen) and you can reassign them freely.
- **The map's choir**: every world you take shows how many voices it gave the hive.
- **The last ship** (FILE 06): Case's final stand, in three phases. Each phase is pushed by
  something different (broods, echoes, your own hand), has one face it is weak to, and Case
  *sees through* the face you wore longest in the phase before: that face stops working until
  the phase ends. Switch faces right from the fight panel. Nothing is timed and you can't lose.
- **Two endings.** Your choice is written into **your own black box**: a recording compiled
  from your playthrough (your answers, the worlds you took, the faces you wore). Endings carry
  forward: *take him* and you can wear his face in later versions; *let him go* and his pirate
  broadcasts reach every later version.
- **KEYS** (after the ending): *Fall again* to restart from FILE 01 with keys. Every key you
  **hold** is +2% to soul and echo income; keys also buy **Memories** (permanent upgrades, one
  of which skips FILE 01 entirely), but a spent key stops giving its bonus. Achievements,
  settings and the recordings of earlier versions are kept. More souls harvested in a version =
  more keys, so staying past the ending pays.
- **Achievements** from FILEs you haven't reached stay hidden, and there are secrets.
- **Evidence** (Records tab): recovered photos turn up as the story goes on, and some caption
  cards carry one. Tap one to see it full size, with its caption and credit.
- **The report**: finishing a version shows how long each FILE took, against your best, plus a
  few of your choices. Every report is kept in the KEYS tab. No leaderboards: just you.
- **Story cards** (Settings): ALWAYS, NEW ONLY (each card once ever, plus FILE titles and
  endings) or NEVER (their words go into the log instead).
- **Music** is generated live and changes with each FILE, the fight and the ending (Settings has
  a switch and its own volume).
- The **NEXT** line at the top of the Hive tells you what's coming and what it takes.

---

## Where things live

```
index.html          page structure
css/style.css       the look (colours are at the top, in :root)
js/config.js        ★ EVERY number: costs, rates, multipliers, timers
js/content.js       ★ EVERY word: names, story, log lines, ticker headlines
js/game.js          rules (production, buying, unlocks, achievements)
js/ui.js            drawing the screen, keyboard, settings
js/save.js          saving, export/import, save-version migrations
js/audio.js         synthesised sound effects (no sound files)
js/fx.js            particles, floating numbers, flashes
js/icons.js         all art, drawn as SVG
js/format.js        number formatting (k, M, B ... and scientific)
js/state.js         what a fresh save looks like
js/main.js          start-up, the game loop, autosave
tools/              pacing simulator, self-test, the code-drawn photos
fonts/              Silkscreen + IBM Plex Mono (SIL Open Font License)
img/evidence/       recovered photos (see CREDITS.md in that folder)
```

---

## Saves

- Autosaves every 30 seconds and whenever you switch tabs or close the page.
- Stored in your browser (localStorage). Each browser has its own save.
- **Settings → Export save** gives you a text code to keep somewhere safe; **Import** loads one.
- A closed tab earns nothing (no offline progress). A tab left open in the background keeps
  earning, based on real elapsed time.
- **Old saves keep working after updates.**
- **Hard reset** erases everything, keys included. *Fall again* is the gentle version.

---

## The story

The game follows the fan lore of the "2011 Jupiter Incident": the black-box audio, and two fan
wiki write-ups of it. Those sources disagree with each other (the date, the moon, the crew's
jobs, whether the ship was crushed or crashed), so the game picks one version and lets the rest
surface in-world as the files that don't agree. The crew go by first names only, because some
of the meme's full names belong to real people.

Every human trip in the story takes as long as it would with real rockets (about 2 years 9
months from Earth to Jupiter): Odyssey 9 launches in November 2008 to arrive in August 2011;
the 2012 rescue is Odyssey 10, the crew's ride home, already on its way; the probe that fills
its sample jars at the wreck in 2013 lands them on Earth in 2016; Case calls home in 2026 and
reaches it in 2033. The Kies travel their own way.

---

## Your link

`js/config.js` has a `creator` entry near the top. Put your name and a link there (for example
your Instagram) and it appears under ABOUT in Settings, with its own secret achievement.

---

## License

The game's code, text and code-drawn art are under the [MIT License](LICENSE), © 2026 roboryman.
The fonts (SIL Open Font License) and the five edited wiki photos (CC BY-SA) keep their own
licenses; see `LICENSE` and `img/evidence/CREDITS.md`.

---

## Credits

- Fonts: [Silkscreen](https://github.com/googlefonts/silkscreen) and
  [IBM Plex Mono](https://github.com/IBM/plex), SIL Open Font License (see `fonts/`).
- All art and sound are generated in code, including three of the recovered photos in
  `img/evidence/` (drawn by `tools/make_evidence.py`). The other five are fan-made lore images
  from the Creepypasta Fanon Wiki (CC BY-SA), edited. See `img/evidence/CREDITS.md` for each
  image's source and uploader. Images showing a recognisable person were left out on purpose.
- Inspired by the "2011 Jupiter Incident" internet story (November 2026). The crew are
  fictional characters.
