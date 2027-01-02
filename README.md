<p align="center"><img src="app/icon-96.png" width="96" height="96" alt=""></p>

<h1 align="center">Exile Companion</h1>

<p align="center"><b>A free companion app for Path of Exile 3.30 and Path of Exile 2 on Windows.</b><br>
Follow your build guide, level faster, map smarter, price-check and trade, craft with real odds and edit your loot filter, all in one place.</p>

<p align="center"><a href="https://github.com/nickolusliquori/exile-companion/releases/latest"><b>Download the latest version</b></a> · <a href="CHANGELOG.md">What's new</a> · <a href="#how-it-follows-gggs-rules">GGG rules</a> · <a href="#roadmap">Roadmap</a> · <a href="SECURITY.md">Security</a></p>

<p align="center"><i>This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</i></p>

---

## What it is for

Path of Exile players usually juggle a dozen tools: Path of Building for the build, a leveling guide, poe.ninja for prices, the trade site, a price-check overlay, Craft of Exile, FilterBlade, the wiki, a stash pricer and a trade-whisper helper. Exile Companion brings those jobs into one free app that knows your character.

You import the **build guide you're following** (your goal) and **your character as it is now**. From then on the app works out what's left to do and helps with each part of the game:

| | |
|---|---|
| **Your build** | A build-planner layout with GGG's item, gem and passive art, tooltips framed like the game's, a paper doll with sockets and links, a damage breakdown, the passive and ascendancy trees, and **Path of Building numbers** for any item or passive. |
| **Leveling** | A route for all 10 acts, gem rewards to take, target levels and act splits, ticked off as you move through zones. |
| **Gearing** | What to buy, craft or already have in your stash, and an **upgrade finder** that searches the trade site for the best upgrade per divine. |
| **Price checking** | Ctrl+C on an item, then Ctrl+D: poe.ninja values, live listings with similar mods, mod tiers, a map check and an upgrade check against your gear. |
| **Trading** | Trade whispers with copy-paste replies, a stash highlight for the sold item, a chat scanner, trade history and profit, market movers, and alerts on your phone or Discord while you're away. |
| **Mapping and league** | Atlas strategies for your build, map mods to avoid, Thread costs per map, a 3.30 Betrayal board and loot per map. |
| **Crafting and filters** | Every mod that can roll on a base with real odds, an emulator and simulator, timeless and cluster jewel helpers, NeverSink's filter in one click, and a FilterBlade-style loot filter editor. |
| **Path of Exile 2** | A PoE 1 / PoE 2 switch (automatic when you launch a game): PoE 2 price checks, trade whispers, a PoE 2 build page with **Path of Building for PoE 2**, currency trends from GGG's PoE 2 exchange, a PoE 2 loot filter add-on and export to the game's **Build Planner**. |

The app **reads** your game log and, only when you press a hotkey, the clipboard. It **never** presses keys, clicks, reads game memory or touches game files. See [How it follows GGG's rules](#how-it-follows-gggs-rules).

<p align="center"><img src="docs/screenshots/build.jpg" alt="The Build page: stats on the left, a damage breakdown and gear with GGG's item pictures in the middle, details on the right" width="860"></p>

## Screenshots

| | |
|---|---|
| <img src="docs/screenshots/home.jpg" alt="Home: progress toward the goal build, what to do next, session and quick actions" width="420"><br>**Home:** what to do next | <img src="docs/screenshots/damage.jpg" alt="The damage breakdown card above the gear list with GGG's item pictures" width="420"><br>**Damage breakdown** and gear |
| <img src="docs/screenshots/build-doll.jpg" alt="The paper doll: gear laid out like the inventory, with sockets" width="420"><br>**Paper doll** with sockets and links | <img src="docs/screenshots/gem-tip.jpg" alt="A gem tooltip with tags, cast time, description and stats" width="420"><br>**Gems** with their tooltips |
| <img src="docs/screenshots/trees.jpg" alt="The passive tree in GGG's art, a selected notable and the Deadeye ascendancy tree" width="420"><br>**Trees** in GGG's art, with your ascendancy | <img src="docs/screenshots/progress.jpg" alt="Progress: how close you are and the to-do list ordered by impact" width="420"><br>**Progress** toward the guide |
| <img src="docs/screenshots/campaign.jpg" alt="The campaign route for Act 1 with gem rewards" width="420"><br>**Campaign** route | <img src="docs/screenshots/maps.jpg" alt="Maps: the next atlas step and map mods to avoid" width="420"><br>**Maps** and mods to avoid |
| <img src="docs/screenshots/craft-lab.jpg" alt="The Craft lab: odds and average cost of each crafting method" width="420"><br>**Craft lab** with real odds | <img src="docs/screenshots/trading.jpg" alt="Trading tools: map search builder and vendor searches" width="420"><br>**Trading** tools |
| <img src="docs/screenshots/league.jpg" alt="The League page: Threads per map and the Betrayal board" width="420"><br>**League:** Threads and Betrayal | <img src="docs/screenshots/wizard.jpg" alt="The setup wizard asking which game you play" width="420"><br>**Setup** in two minutes |
| <img src="docs/screenshots/panels.jpg" alt="Panels: the campaign route, the build and the session timer side by side" width="420"><br>**Panels:** several pages side by side | <img src="docs/screenshots/contrast.jpg" alt="The Contrast theme: black, white and bright yellow, with the Build and Maps pages in panels" width="420"><br>**Contrast** theme |
| <img src="docs/screenshots/p2-compare.jpg" alt="PoE 2: two builds compared side by side, and the build history with what each import did to DPS and life" width="420"><br>**PoE 2** compare and build history | <img src="docs/screenshots/waystone-search.jpg" alt="The PoE 2 waystone search: mods to avoid or want, tier and minimums, built into one short stash search" width="420"><br>**Waystone search** from the game's mods |

## Contents

- [Screenshots](#screenshots)
- [Install](#install)
- [First run](#first-run)
- [Features](#features)
- [Hotkeys](#hotkeys)
- [How it follows GGG's rules](#how-it-follows-gggs-rules)
- [Roadmap](#roadmap)
- [Your data and privacy](#your-data-and-privacy)
- [Troubleshooting](#troubleshooting)
- [For developers](#for-developers)
- [Credits and licence](#credits-and-licence)

## Install

1. Open the [latest release](https://github.com/nickolusliquori/exile-companion/releases/latest) and download **Exile-Companion-Setup-x.y.z.exe**.
2. Run it. Windows SmartScreen warns that the publisher is unknown because the app isn't code-signed: click **More info → Run anyway**.
3. In Path of Exile, set **Options → Graphics → Display mode: Windowed Fullscreen**. True fullscreen hides the price window.

**Updates install themselves.** The app checks this repository's releases when it starts and every 6 hours, downloads updates in the background and installs them when you restart (or press **Restart & update**). Every download is checked against the SHA-512 checksum published with the release. Your builds, progress and settings are kept.

## First run

A two-minute **setup wizard** walks you through:

1. **Your game:** Path of Exile or Path of Exile 2 (switch any time with **PoE 1 / PoE 2** at the top; the app also switches by itself when you launch a game).
2. **Your goal build:** paste the Path of Building code or pobb.in link from your guide (Path of Building for PoE 2 for a PoE 2 build).
3. **Your current character** (PoE 1): the same, from Path of Building's "Import from website", or skip and use live character sync later.
4. **The game log:** the app finds `Client.txt` for you (PoE 1's and PoE 2's, if you have both).
5. **Price check:** try a price check (Ctrl+C on an item, then Ctrl+D).

No build yet? The first step links to guide sites (Maxroll, Mobalytics, poe.ninja) and explains where to find the Path of Building code, or you can choose **Just leveling for now**: the campaign route, price checks and maps all work without a build.

Long pages have **On this page** chips at the top that jump to each card.

New installs start in **starter mode**, which shows only the main pages (Home, Build, Progress, Campaign, Maps, Session and Settings). Any page you open from Ctrl+K unlocks itself, and **＋ All pages** in the top bar (or Settings → Look and feel) shows everything. Updating from an older version keeps all pages showing.

The wizard ends with an optional **1-minute tour** that points out the sections, search and the Home cards. The first time you enter a zone, and the first time you enter a map, the app shows a one-line hint with the relevant hotkeys. Replay the tour or reset the hints in Settings → Look and feel.

You can rerun the wizard any time from **Settings** or with **Ctrl+K → "setup wizard"**.

## Features

The app is organised into five groups along the top. **Ctrl+K** (or **/**) searches every page, card, gear item and action.

### Home

Your character at a glance: progress toward the goal build, what to do next (campaign steps or atlas milestone, plus the biggest build upgrades), session stats, live status (game log, current zone, trade requests, net worth, updates) and quick actions.

### Character

| Page | What it does |
|---|---|
| **Build** | Laid out like a build planner: your stats down the left (DPS, life, ES, mana, attributes in the game's colours, defences, max hit, resistances), the page in the middle, details on the right. Gear shows every slot with GGG's item pictures, as a list or a paper doll laid out like your inventory; point at an item, gem or passive for a tooltip framed like the game's (gems show their tags, cast time, description and stats), or click for a crafting plan or an upgrade search. Builds with a weapon swap get a **I / II** switch, and the **Damage breakdown** card shows hit, damage over time, costs and recovery with a bar of where the damage comes from. Gems show GGG's pictures and their colours, items show their sockets and links (on the paper doll and in details), the build chips show your ascendancy's portrait (and the header its art), **History** lists what changed on each import or sync (with one-click go back), and Ctrl K finds any gem, item, passive or stat. |
| **Progress** | How close you are to the goal (tree, gear, gems, level), a to-do list ordered by impact, stat comparison, missing passives, gems and gear mods, and the cost to finish with poe.ninja prices. |
| **Shopping list** | Every gem and item to pick up: quest reward, vendor or trade, with copyable vendor searches, trade links, price alerts and a loot filter add-on that highlights your build's bases. |
| **Trees** | GGG's 3.30 passive tree drawn with GGG's own art when you zoom in (node icons, frames, group backgrounds, class art), your passives against the guide (shared, to take, to refund), guide stages, search, details of the node you click, points spent and **Σ** totals of everything your passives give. Your **ascendancy tree** is drawn beside it with GGG's art, socketed jewels show in their sockets with their radius ring, and on the desktop app **Node power** has Path of Building try every reachable notable and keystone and lights up the best ones (by DPS, life or EHP per point). |
| **Build tools** | **Upgrade finder** (scores each gear slot by the stats your build values and searches the trade site for the best upgrade per divine), **timeless jewel** lookup and seed finder (Lethal Pride, Brutal Restraint, Militant Faith, Elegant Hubris, Heroic Tragedy) from Path of Building's tables, **cluster jewel** notables and their odds per enchant, **gem levelling profit**, and a meta check against poe.ninja's builds page. |

### Play

| Page | What it does |
|---|---|
| **Campaign** | A speed route for all 10 acts with gem rewards, target levels, act splits from your log, quest-gem reminders and the answers to `/passives`, `/deaths` and `/played`. |
| **Maps** | Your next atlas step, map mods your build should avoid (with a stash search), map completion from your log, a pinnacle boss checklist and valuable divination cards by map. |
| **Atlas** | Farming strategies that suit your build, how to grow the atlas tree as you get points, and GGG's 3.30 atlas tree with your farm highlighted. |
| **Session** | A play-session timer, maps logged from the game log or by hand, chaos per hour by strategy, **session goals** (divines, chaos, maps or hours) with progress on Home, session recaps and the game log connection. |
| **League** | Built for 3.30's Threads: the cost of the Threads you put in each map (free Shaped Region Threads, the 8-Thread cap), what each strategy returns for the Threads you spend, a Betrayal board with 3.30 rewards and the moves left to reach your plan, Expedition currency values, and Heist and Labyrinth notes. League data can be corrected between releases from this repository. |

### Economy

| Page | What it does |
|---|---|
| **Crafting** | A crafting plan for each gear slot, crafts that tend to sell for profit, a cost calculator and a 3.30 crafting cheat sheet. |
| **Craft lab** | Mod pools from the game files (patch 3.30.0.4) for any base, item level and influence, with tiers, roll ranges and weights. Tick the mods you want to see the chance and cost of chaos spam, essences, fossils and alteration methods; practise on an **emulator** item; or **simulate** a whole plan 2,000 times for its average and unlucky cost. |
| **Loot filter** | Edit the NeverSink filter you use: show or hide rules, restyle them (size, colours, sound, beam, minimap icon), preview 36 typical drops through it, re-tier currency, cards and uniques with today's poe.ninja prices, and add highlights for your build. Saves a separate `ExileCompanion-…` copy; your original is never changed. |
| **Trading** | Saved trade searches and recent search history (from the in-app browser), a map search builder that hides every tier of the mods you won't run (like poe.re), a **Gwennen gambling search** from poe.ninja prices, searches for every gem in your build, ready-made vendor searches, a dump-tab pricer that writes `~b/o` notes to copy onto items, a currency flip watcher, and divination card and unique collections. |
| **Browser** (desktop) | The trade site, poe.ninja, the wiki, poedb, poelab, Craft of Exile, FilterBlade, poe.re and pobb.in inside the app, signed in, with quick links and a wiki search. Links from the price window and elsewhere open here. Pages are sandboxed away from the app and your saved secrets; other sites open in your own browser. |
| **Account** (desktop) | Live character sync from your GGG profile, stash net worth over time (24 h / 7 days / all, in divines or chaos), a **chaos/regal recipe tracker**, stash finds (upgrades and items worth selling), currency trends and a sales tracker. |

<p align="center"><img src="docs/screenshots/craft-lab.jpg" alt="The Craft lab: chance per try and average cost of each crafting method for a life Vaal Regalia, with the emulator below" width="820"></p>

### Path of Exile 2

Switch with **PoE 1 / PoE 2** in the top bar; the desktop app switches by itself when you launch either game, and each game keeps its own build, league and settings. In PoE 2 mode:

| Page | What it does |
|---|---|
| **Build** | Your PoE 2 build from **Path of Building for PoE 2**: its gear and skills with tooltips like the game's, a damage breakdown, the 1.0 passive tree with your passives lit up and your ascendancy's notables, its numbers, the **PoE 2 upgrade finder** (ranks PoE 2 trade listings by what they do to your build), export to the game's **Build Planner**, and a **loot filter add-on** for your build's bases (saved to PoE 2's filter folder or uploaded to your GGG account). |
| **PoE 2 guide** (Play) | The 1.0 campaign route zone by zone (all six acts, bosses, target levels and permanent rewards), your zone, area level and XP from the game log, ascendancy trials, endgame steps with the waystone mods to avoid for your build, and NeverSink's PoE 2 filter in one click. |
| **Trading** | Price checks (in exalted orbs), trade whispers, stash highlight and chat scanner on PoE 2's trade site, and **currency trends** from GGG's PoE 2 currency exchange (Account page, desktop). |

The campaign route, atlas, crafting and the loot filter editor are PoE 1 only.

### Settings

General options and your builds, a **hotkey recorder**, **Look and feel** (five themes: **Exile**, the default deep-slate look, plus **Contrast**, Dark minimal, Modern and Path of Exile; animations that respect Windows "reduce motion"; minimal sounds with a volume slider; **text size** from 90% to 150% with Ctrl + plus / minus / 0; **higher contrast**; **colorblind-friendly colors** that also apply to the price check; starter mode and the tour), your GGG account, Discord status and notifications, **characters** (several characters, each with its own builds, campaign, atlas, owned gear and map log; switch from the top bar or automatically from the game log), updates, backups (plus automatic daily ones), sync with the web version on your phone, the OBS stream overlay, display options and **Report a problem**.

- **Desktop tools**, in sections: *In game* (game log, price check, Path of Building numbers, cheat sheets), *Trading* (trade requests, stash highlight, chat scanner, price alerts), *Streaming and phone* (OBS page, phone screen, Twitch) and *News and rules*.
- **Media:** a YouTube / YouTube Music / Twitch / Kick / SoundCloud **mini player** that stays on top of the game (with click-through, volume and see-through), and **Now playing** controls for whatever plays in Windows (Spotify, Apple Music, Netflix or YouTube in your browser, Stremio…). Netflix, Hulu, Disney+, Apple Music and similar can't play inside the app because they need copy protection (Widevine) it doesn't have.

### In game

- **In-game overlay (put away since 1.70):** the overlay panel, HUD widgets, alerts over the game, the pinned browser and the media mini player are off and out of the menus. Their code is still in the app; Settings → Hotkeys → *Old in-game overlay* turns them back on. The price check, stash highlight and cheat sheets work without them, and alerts come as Windows notifications.
- **Price check:** hover an item, press **Ctrl+C** (the game's copy), then **Ctrl+D**. A window opens by your cursor with poe.ninja values and the cheapest live listings. Rares and magic items search for items with **similar prefixes and suffixes** (min and max per mod, "at least N of" or "all", tier and roll badges when you copy with Ctrl+Alt+C, life and resistance totals). Maps get a **map check**: click any mod to mark it as a warning or danger for every map. Plus an upgrade check against what you wear, and **Wiki**, **poedb** and **Craft lab** buttons.
- **Trade companion:** incoming whispers show with item, price, stash position and a poe.ninja price hint; whispers you send show under "You're buying". Buttons copy `/invite`, `/tradewith`, `/hideout` and your own quick replies for you to paste. Buyers arriving trigger a notification.
- **Browser over the game:** the in-app browser in an always-on-top window (Ctrl+Shift+B), sharing your trade-site sign-in.
- **Path of Building numbers:** the price check shows what an item does to your build (DPS, life, ES, EHP, resistances), calculated by your own Path of Building running in the background. The upgrade finder can rank trade results by real DPS and EHP per divine, and Build tools compares support gems for your main skill.
- **Loot per map:** what each map added to your loot tabs, priced with poe.ninja, and which maps pay best per hour.
- **Away alerts:** trade requests, sales, price alerts and new listings sent to your own Discord channel (webhook) or phone (ntfy app) while you're away from the game, or always. Trading → History and alerts.
- **Market movers:** what's climbing and falling in your league over 24 hours or 7 days, from poe.ninja, with cheap and thinly traded items left out. Trading → Market.
- **PoE 2 Build Planner:** send your PoE 2 build (passives, skills and supports, uniques and gear hints) to the game's own Build Planner as a `.build` file in GGG's documented format. The desktop app saves it straight into `Documents\\My Games\\Path of Exile 2\\BuildPlanner`. It works the other way too: *Open a Build Planner file…* on the PoE 2 Build page shows a `.build` file's passives, skills and uniques (no Path of Building needed; damage and defence numbers still come from Path of Building for PoE 2, which opens `.build` files from 0.27).
- **Twitch chat commands:** !build, !level, !map, !deaths, !profit, !league and your own, answered in your chat from what the app knows (sign in with a code; mods-only and cooldowns). If your GGG account is linked to Twitch, that channel is used unless you set another.
- **Phone screen:** your zone, level, act steps and session on your phone over your home network (QR code; private link; read-only; off by default).
- **Cheat sheets:** your own images (Betrayal board, Lab layout) shown over the game with a hotkey, or **automatically** when you enter the Lab, a Heist, Delve, a map or any zone you name.

### Everywhere

Notifications (level-up gem and tree reminders, new acts, buyers, goals, milestones), Discord status, a loading bar, a phone-friendly web version, undo for removals, Ctrl+K search, and empty states that tell you what to do next.
- **Keyboard and screen readers:** a skip link, arrow keys between sections and pages, labelled fields and buttons, and announced notices.

## Hotkeys

All of these can be changed in **Settings → Hotkeys**.

| Key | What it does |
|---|---|
| **Ctrl+C**, then **Ctrl+D** | Price check: the game copies the item (Ctrl+C), the app reads the clipboard once (Ctrl+D) |
| **Ctrl+Alt+C**, then **Ctrl+D** | Price check with mod tiers and rolls (the game's advanced copy) |
| **Ctrl+Alt+W** | Open the wiki page of the item you last copied |
| **Ctrl+Shift+H** | Show the next cheat sheet |
| **Ctrl+Shift+G** | Outline the latest trade's item on the stash grid (press again to hide) |
| **Ctrl+K** or **/** (in the app) | Search everything |
| **Esc** | Close the price window or a dialog |

## How it follows GGG's rules

Exile Companion is built to stay inside Grinding Gear Games' [Terms of Use](https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy) and [developer guidelines](https://www.pathofexile.com/developer/docs). In short:

| GGG's rule | What the app does |
|---|---|
| Apps must not interact with the game or its files. | It never sends key presses, clicks or chat to the game, never reads or changes game memory, and never modifies game files. Its price window, cheat sheets and stash highlight are ordinary windows shown on top of the game. |
| Macros must be manually invoked and do one thing. | Every hotkey does one thing inside the app itself (open a price check, show a cheat sheet, outline a stash item). Nothing runs on timers, file changes or screen reading to act in the game. |
| Screen, clipboard or log data may be read only if the user knows, and the clipboard only once per manual key press. | It reads `Client.txt` (the game's log), which setup explains and you can turn off. It reads the clipboard **once each time you press the price hotkey** and never watches it in the background (the old automatic mode was removed in 1.22). It never reads the screen. |
| Follow the API rate limits. | Requests read GGG's `X-Rate-Limit-*` and `Retry-After` headers and wait before a limit is reached; trade searches are queued and paced. Every request identifies the app with a User-Agent. |
| Keep credentials safe; don't embed keys in code or binaries. | No client IDs, secrets or keys ship in this repository or the installer. Your POESESSID or sign-in tokens are encrypted on your PC with Windows' data protection and never leave it. |
| Respect players' privacy. | Everything stays on your PC. Nothing is uploaded, and there are no analytics. Problem reports are shown to you in full and only shared if you choose to. |
| Don't imply GGG endorsement or use GGG logos; no commercial use of GGG's IP. | Free and open source with no ads, paid features or donations. No GGG logos. The app and this page carry GGG's disclaimer. |

**Accounts and data sources:**

- **Live character sync** uses GGG's public character pages (the same ones Path of Building reads).
- **Stash features** (net worth, recipes, dump-tab pricer) use your **POESESSID** cookie with the website's stash pages, as Path of Building and other long-standing tools do. That's optional and stays on your PC. GGG's documented **OAuth API** is the better way: it lets you sign in with your GGG account and grant only the access the app needs. The app already supports it (a public client with PKCE and a local redirect, as GGG's docs require for desktop apps) and is waiting on a client ID. GGG's developer page currently says it can't process new applications.
- **Pictures** (items, gems, currency, passive tree and ascendancy art) load from GGG's image server, `web.poecdn.com`, as the trade site and the tree exports reference them. GGG's protected tooltip art isn't used: tooltip frames are drawn by the app.
- **Currency trends** use GGG's public currency exchange history (hourly, PoE 1 and PoE 2), with no sign-in.
- **Price checks** use the official trade site's search, like other price-check tools. That isn't part of GGG's documented developer API, so the app paces it to the published limits.
- **Prices** come from poe.ninja's public economy API, through an hourly copy in this repository (the `prices` branch), as poe.ninja asks desktop apps to do; the app never calls poe.ninja from your PC. SSF and Ruthless leagues use their trade league's prices. A brand-new league's prices appear within about an hour of launch.

If GGG asks for any change, it will be made. Contact: open an issue on this repository.

## Roadmap

Recent releases (every one is in the [changelog](CHANGELOG.md)):

| Version | Highlights |
|---|---|
| 1.76 | **PoE 2 waystone search from the game's mods** (avoid / want, tier, minimums); Ctrl+Alt+R copies your last search again; steadier text size |
| 1.75 | **Smarter price check** (bait left out, range, confidence, asking price), Wear it / Sell it verdict, What sets the price, which loot filter rule shows an item |
| 1.74 | **Stat impact in the build history**, PoE 2 history and build compare, saved panel layouts, Contrast theme |
| 1.73 | **Panels:** several pages side by side, dragged and resized like an editor, with ready-made layouts; pop a page out to a second monitor |
| 1.72 | **PoE 2 weapon sets and passive power** on the Build page tree; price checks compare against both weapon sets and every charm slot |
| 1.71 | **Open the game's Build Planner files** on the PoE 2 Build page; 1.0.0c data and reset notes |
| 1.70 | **A new look:** a sidebar with every page, the deep-slate *Exile* theme, and the in-game overlay put away (the price check stays) |
| 1.61 | **PoE 2 waystone mods** judged for your build, on the guide page and in the price check |
| 1.60 | The **PoE 2 Build page** gets gear and gem tooltips, a damage breakdown and the passive tree |
| 1.59 | The PoE 2 route on the **overlay** |
| 1.58 | **PoE 2 campaign route** for 1.0, zone by zone, and prices that refresh every hour |
| 1.57 | **News and patch notes** on Home (GGG's announcements for your game), **NeverSink's filter** in one click for PoE 1 and PoE 2 |
| 1.55 | PoE 2 currency trends from GGG's exchange, PoE 2 loot filter, Twitch channel from your GGG account, a "which game?" step in setup, **On this page** chips on long pages |
| 1.54 | Tooltips framed like the game's (items, gems, passives), the ascendancy tree, jewels with radius rings on the tree, weapon set I / II, a damage breakdown, **Node power** from Path of Building |
| 1.53 | GGG's currency icons, listing pictures, sockets and links, a stash grid, map, card and ascendancy art |
| 1.52 | Gem pictures and colours, class portraits, Ctrl K build search, tree point totals, build history |
| 1.51 | The passive tree in GGG's own art, a build-planner layout, a paper doll, PoE 2 Build Planner export |
| 1.50 | Away alerts to your phone or Discord, market movers |
| 1.49 | HUD widgets on the game window |
| 1.42–1.48 | Path of Exile 2 support, Path of Building for PoE 2, a price check like Awakened PoE Trade, trade history and profit, item info hotkey, overlays that follow the game window |

Earlier: loot filter editor, in-app browser, trading tools, League page, build tools, upgrade finder, media player, trade companion, recipe tracker, multiple characters, stash highlight, chat scanner, phone screen, Twitch commands, loot per map and Path of Building numbers in the price check.

Coming up:

| Version | Feature |
|---|---|
| Pending GGG | **Sign in with your GGG account (OAuth)** for everyone, once GGG issues client IDs again. It's built in already (atlas tree, stash tabs, loot filter upload, Twitch link) for anyone with their own client ID. |
| PoE 2 1.0 (Dec 11) | Check everything against the new league: leagues, item text, trade stats, poe.ninja, Path of Building for PoE 2 and zone leveling. |
| Next | Ideas welcome: open a feature request on GitHub or use Settings → Report a problem.|

Not planned: anything that sends input to the game (auto-typed whispers, chat macros, auto-setting stash notes), reads game memory, or watches the screen or clipboard in the background.

## Your data and privacy

- **Stays on your PC:** builds, progress, map log, settings and backups. Settings live in `%APPDATA%\exile-companion\config.json`; everything else in the app's own storage.
- **Encrypted:** your POESESSID and any GGG sign-in tokens are encrypted with Windows' data protection, and never included in backups, sync codes or problem reports.
- **New leagues:** the app checks GGG's trade league list to follow league launches, and this repository's `data/` folder for game and league data updates.
- **Network:** the app itself only talks to `pathofexile.com` (trade site, leagues, character pages and, if you sign in, GGG's API), `web.poecdn.com` (GGG's pictures and currency exchange history), `poewiki.net`, `pobb.in`, `pastebin.com`, Steam's public news feed (`api.steampowered.com`, for GGG's announcements), NeverSink's filter files on GitHub (only when you press Get the latest), and this repository (releases, poe.ninja prices copied hourly to the `prices` branch, and league data in `data/`). Away alerts go only to the Discord webhook or ntfy topic you set. The in-app browser and the media player load the sites you open in them, each in its own sandboxed session.
- **Windows media controls:** "Now playing" asks Windows what's playing and can play, pause or skip. You can turn it off on the Media page.
- **Log:** errors, crashes and startup times go to `%APPDATA%\exile-companion\logs\app.log` (two files of 512 KB at most). Your user name, session ids, tokens and e-mail addresses are removed as it's written. It's only shared if you save a problem report.
- **Problem reports** are built on your PC, shown to you in full, and only sent if you copy them or open a GitHub issue yourself.

See [SECURITY.md](SECURITY.md) for how the app is protected.

## Troubleshooting

- **Price window not visible over the game:** switch the game to Windowed Fullscreen.
- **"Client.txt not found":** Settings → Desktop tools → **Find Client.txt** or **Choose file…**, or rerun the setup wizard. It's in the game folder under `logs`.
- **Price check doesn't open:** press **Ctrl+C** over the item in game, then **Ctrl+D** (or the hotkey you set). Since 1.22 the app no longer opens price checks on Ctrl+C alone, to follow GGG's clipboard rule.
- **"Rate-limited" in a price check:** the trade site limits searches; wait the number of seconds shown.
- **A hotkey doesn't work:** another program may be using it. Pick a different one in Settings → Hotkeys.
- **Prices missing for a new league:** set the league name in Settings exactly as the trade site shows it.
- **The app crashes or won't start:** if it fails to finish starting twice in a row, it starts in **safe mode** next time: no overlay, price window, hotkeys, media, Discord or graphics acceleration. If safe mode works, the cause is likely one of those, often the graphics driver. You can also choose Settings → **Restart in safe mode**. A window that crashes is reloaded automatically.
- **Anything else:** Settings → **Report a problem** builds a report with the app version, your system, recent errors and the last lines of the log (no account secrets) that you can copy, save or open as a GitHub issue.

## For developers

The app is an [Electron](https://www.electronjs.org/) app with no frontend framework or build step: plain HTML, CSS and JavaScript.

```
npm install
npm start          # run from source
npm run check      # automated checks (also run on every push)
# Windows test run: set EC_SMOKE=C:\path\report.json and start the built app; it opens every page and window
# in a throwaway profile, writes the report and quits (scripts/smoke-windows.ps1 does this on GitHub Actions)
npm run dist:local # build an installer on your own PC
```

| Path | What it holds |
|---|---|
| `main.js` | Main process: windows, overlay, price window, pinned browser, media player, hotkeys, game log, GGG and poe.ninja requests (rate-limited), updater |
| `preload.js` | The small, fixed set of actions pages may call |
| `lib/` | Testable modules: log parsing (`logtail.js`), GGG API and OAuth (`ggg.js`), trade rate limiter (`ratelimit.js`), allowed sites (`webhosts.js`), Windows media controls (`media.js`), Discord (`discord.js`), clipboard helpers (`clip.js`), filter file names (`files.js`), problem-report redaction (`diag.js`), local log and safe mode (`crashlog.js`), game window tracking (`gamewin.js`), away alerts (`push.js`), Twitch chat (`twitch.js`), the hourly price copy (`pricecache.js`), leagues (`league.js`), phone-screen QR codes (`qr.js`) |
| `app/index.html` | The main window's page structure; it loads `app/css/app.css` and the scripts in `app/js/` |
| `app/js/01-core.js` … `10-report.js` | The main app, split by area (core and game data, pages, game log, session, comparison, desktop features, wiring and search, settings and UI, report and browser). They're plain scripts that share one global scope and load in order |
| `app/fonts/` | Bundled fonts (Cinzel, Source Sans 3) and their licenses |
| `pob/`, `lib/pob.js` | Path of Building numbers: `pob-server.lua` keeps the user's Path of Building loaded headless (with Path of Building's own `HeadlessWrapper.lua` and `_SimpleGraphic.def.lua`); releases add LuaJIT via `scripts/pob/build-pob-runtime.cmd` |
| `app/craftlab.js`, `app/craftdata.js` | The Craft lab engine and its game data (loaded when the page opens) |
| `app/filterlab.js`, `tradetools.js`, `league.js`, `buildtools.js`, `upgrades.js`, `poe2.js` | Loot filter editor, trading tools, League page, build tools, upgrade finder and the PoE 2 pages (each loaded when it's needed) |
| `app/timelessdata.js`, `clusterdata.js`, `mapmods.js`, `treedata.js`, `atlasdata.js`, `ascdata.js`, `itemart.js`, `classart.js`, `gemtips.js`, `poe2ids.js`, `tree2data.js` | Generated game data: jewels, map mods, the trees and ascendancies, picture paths, class art, gem tooltips, PoE 2 IDs and PoE 2's passive tree |
| `app/theme.css` | Themes, motion and loading styles |
| `data/league.json` | League data the app can refresh between releases (see [data/README.md](data/README.md)) |
| `app/overlay.html`, `hud.html`, `price.html`, `pin.html`, `media.html`, `cheat.html`, `stash.html`, `toast.html`, `stream.html`, `phone.html`, `splash.html` | The other windows: overlay panel, HUD widgets, price check, pinned browser, media player, cheat sheets, stash highlight, alerts, OBS page, phone screen and splash |
| `scripts/check.js` | Automated checks: syntax, security policy on every page, GGG guideline checks, log parser, rate limiter, crafting engine, timeless tables, league data, report redaction and more |
| `scripts/craftdata.py`, `mapmods.py` | Regenerate crafting and map-mod data from a [RePoE](https://repoe-fork.github.io) export after a patch |
| `scripts/timeless.py`, `clusters.py` | Regenerate timeless and cluster jewel data from a Path of Building checkout |

**Releasing:** bump `version` in `package.json` and push to `main`. GitHub Actions runs the checks, builds the Windows installer and publishes the release with notes from [CHANGELOG.md](CHANGELOG.md); installed apps update themselves. A version with a suffix such as `1.8.0-beta.1` is published as a pre-release, which auto-update ignores. See [CONTRIBUTING.md](CONTRIBUTING.md) for more.

**Keeping game data current:** a weekly GitHub Actions job ([data-update.yml](.github/workflows/data-update.yml), Mondays, or run it by hand from the Actions tab) fetches GGG's tree exports, the RePoE export and Path of Building's data, regenerates the data files, runs the checks and opens a pull request when something changed. It flags a new patch and lists what to review. Merge it, then bump the version to ship. Run the same thing locally with `scripts/update-data.sh`. What was used is recorded in `data/sources.json`. For the pull request step, allow it under **Settings → Actions → General → Workflow permissions → "Allow GitHub Actions to create and approve pull requests"**; otherwise the job opens an issue with a link instead.

Individual generators, if you need one: `scripts/trees.py` (passive, atlas and ascendancy trees), `scripts/itemart.py` (picture paths), `scripts/gemtips.py` (gem tooltips), `scripts/tree2.py` (PoE 2's passive tree, read from Path of Building for PoE 2's tree.lua with `scripts/lualite.py`), `scripts/poe2ids.py` (PoE 2 IDs and names), `scripts/craftdata.py` and `scripts/mapmods.py` (RePoE), `scripts/timeless.py` and `scripts/clusters.py` (Path of Building), `scripts/export-game.js` (data/game.json from the built-in tables).

## Credits and licence

Exile Companion is free and open source under the [MIT License](LICENSE).

- Passive and atlas tree data: GGG's official [skilltree-export](https://github.com/grindinggear/skilltree-export) and [atlastree-export](https://github.com/grindinggear/atlastree-export).
- Gem, quest-reward and area data: [exile-leveling](https://github.com/HeartofPhos/exile-leveling) by HeartofPhos (MIT).
- Crafting data, gem tooltips, picture paths and PoE 2 item IDs: the [RePoE](https://github.com/repoe-fork/repoe) export of the game files, PoE 1 and PoE 2 (MIT).
- Loot filters: [NeverSink's filters](https://github.com/NeverSinkDev/NeverSink-Filter) for PoE 1 and PoE 2 (MIT), downloaded when you ask.
- News: GGG's announcements, read from Steam's public news feed.
- Pictures: GGG's own art, loaded from GGG's image server (`web.poecdn.com`) and never bundled.
- Timeless and cluster jewel data, and the headless helpers for Path of Building numbers: [Path of Building Community](https://github.com/PathOfBuildingCommunity/PathOfBuilding) and [Path of Building for PoE 2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) (MIT).
- Fonts: [Cinzel](https://github.com/NDISCOVER/Cinzel) by Natanael Gama and [Source Sans 3](https://github.com/adobe-fonts/source-sans) by Adobe, both under the SIL Open Font License 1.1, bundled from [google/fonts](https://github.com/google/fonts) (`app/fonts`; Cinzel is trimmed to the characters the app uses, Source Sans 3 is the unmodified original).
- Prices: [poe.ninja](https://poe.ninja) and the [official trade site](https://www.pathofexile.com/trade). Item details and divination card drops: the [Path of Exile wiki](https://www.poewiki.net).

Full licence texts are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). This product isn't affiliated with or endorsed by Grinding Gear Games in any way. Path of Exile is a trademark of Grinding Gear Games.
