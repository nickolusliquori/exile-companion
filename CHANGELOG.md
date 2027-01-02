# Changelog

What changed in each release, newest first. Installed copies update themselves; see the [Releases page](https://github.com/nickolusliquori/exile-companion/releases) for the installers. Planned releases are on the [roadmap](README.md#roadmap).

## [1.76.0] - 2027-01-02

### Added
- **A PoE 2 waystone search built from the game's own mods.** The Trading page's waystone search now lists every mod that can roll on a PoE 2 waystone (1.0.1 data), as prefixes and suffixes.
  - Mark each one *Avoid* or *Want*, set a minimum tier, minimums for rarity, pack size, waystone chance and magic or rare monsters, and corrupted or not.
  - The app finds the shortest pieces of text that match only the mods you picked (5 letters at least), so the search fits easily in the game's 250 characters. It shows the count and won't copy a search that's too long.
  - The weekly data update keeps the mods current.
- **Copy your last search again: Ctrl+Alt+R.** The last stash search you copied in the app (waystone, map, vendor or Gwennen search) goes back on the clipboard in game, ready for Ctrl+V. It only writes the clipboard, and you can change the key in Settings → Hotkeys.

### Changed
- README pictures: Panels, the Contrast theme, PoE 2 compare and history, and the waystone search.

### Fixed
- Text size now reaches the price window (and the overlay) straight away. They used to wait for the shared settings, which could arrive late. This was also the Windows test that failed about one run in three.
- The PoE 2 Trading page no longer says trade whispers appear in the overlay; they're Windows notifications now.

## [1.75.0] - 2027-01-02

### Added
- **A smarter price check.**
  - Each seller counts once, so one seller with a pile of copies doesn't set the price.
  - Bait and price-fixing listings (far under every other seller) are left out of the price and struck through in the list.
  - The price now comes with a range, a confidence level (from how many sellers there are and how close their prices are) and an asking price: *quick* at the cheapest real listing, *patient* at the typical one.
  - When nothing like a rare is listed even after loosening its mods, the bare base is priced as a floor.
- **Wear it / Sell it / Vendor it.** One line at the top of the price window for gear. *Wear it* when your Path of Building says it beats what you have (and by how much), *Sell it* when it's worth at least 1 exalted (PoE 2) or 5 chaos (PoE 1), otherwise *Vendor it*.
- **What sets the price?** A button for rares prices the item again without each of its main mods (up to four). It shows how much the price falls without each, so you can see which mods the value comes from. The searches wait for the trade site's rate limit, and Open on trade site still opens your main search.
- **Which loot filter rule shows it.** The price window reads your own loot filter (the newest .filter in the game's My Games folder, or the one you pick) and says which rule shows or hides the item, with its colours, size, sound, beam and map icon. Conditions the copied item can't show, such as area level, are named. The filter file is only read, never changed.

### Changed
- **Electron 45.8.3.**

## [1.74.0] - 2026-12-31

### Added
- **What each import did to your numbers.** The build history now shows the change in DPS, life, energy shield, effective HP, mana, armour, evasion and Spirit for every re-import or sync, from Path of Building's own figures (for example "+12% DPS, −300 life"). A new import also says so as it lands.
- **Build history for PoE 2.** The PoE 2 Build page keeps the same history: stat changes, passives, gear, gems and level, with *Go back to this* for the last few versions.
- **Compare two PoE 2 builds.** *Compare with another build* on the PoE 2 Build page takes a Path of Building for PoE 2 code, a pobb.in link, a Build Planner file or an earlier version, and shows both side by side: damage and defences with the difference, the passives only one of them takes, gear per slot and gems. *Swap* makes the other build yours.
- **Your own panel layouts.** With Panels on, name and save the current layout from the Panels menu (up to 12), switch to one with a click, and delete with ×.
- **Contrast theme** (Settings → Look and feel): pure black, white text and bright yellow, with thicker borders and strong focus outlines.

## [1.73.0] - 2026-12-31

### Added
- **Panels: several pages side by side.** Click **Panels** in the top bar (or press Ctrl+Shift+L) to turn the page area into panels, up to three columns of up to three panels each.
  - Each panel holds pages as tabs. Drag a page's tab, or a page from the sidebar, onto a panel: the middle adds it there, an edge splits the panel.
  - Drag the dividers to resize (double-click one to even it out). The split buttons on each panel add an empty panel with a page picker.
  - Ready-made layouts: *Build and tree*, *Levelling* (campaign, build, session), *Mapping*, *Trading* and, in PoE 2 mode, *PoE 2* (guide, build, session).
  - The layout is remembered. Narrow windows go back to one page at a time, and wide ones return to the panels.
- **Pop a page out into its own window** (Windows app), for a second monitor: the ⧉ button on a panel. The pop-out and the main window share saved data, so a change in one shows up in the other. Live game events still arrive in the main window.

The in-app browser and media pages need the whole window, so opening one turns Panels off for the moment.

## [1.72.0] - 2026-12-31

### Added
- **Weapon sets on the PoE 2 tree.** Passives that only count with one weapon set are coloured by set (set 1 orange, set 2 blue, set 3 green), and a switch above the tree shows *All* or one set at a time with how many passives it has. They come from Path of Building for PoE 2's export.
- **Passive power on the PoE 2 tree** (Windows app). *Show passive power* has your own Path of Building for PoE 2 work out what each notable and keystone within reach would add. They glow on the tree, the best five per point are listed, and you can switch between damage, life and effective HP. Pointing at a passive shows its gain.

### Changed
- **PoE 2 price checks compare against every slot an item fits.** Weapons and off-hands are checked against both weapon sets, and charms against all three charm slots. The best one leads, and an empty weapon swap is skipped.
- **Currency price checks when GGG's bulk exchange needs a sign-in.** Since Dec 29, GGG's bulk exchange API only answers if you're signed in to the trade site (Exiled Exchange 2 reports the same, and GGG plans to remove it). The price window now says so, keeps the poe.ninja value and the *Open bulk exchange* link, and doesn't ask again for a day.
- **Electron 45.8.2** (Chromium 156.0.8078.159 with upstream security fixes).
- PoE 2 game data refreshed (Dec 28).

## [1.71.3] - 2026-12-24

### Changed
- **PoE 2 1.0.1 game data** (RePoE 1.0.1.2.2) and the passive tree from Path of Building for PoE 2 0.28.1. Covers the new support gems Toxic Residue and Scattered Fragments, the new notables Infinite Incantation and Harmony of Elements, Shaper of Winter merged into Shaper of Storms, and the new Enriched Breachstones and soul cores.

## [1.71.2] - 2026-12-23

(1.71.1 was never released: its Windows test ran while GGG's PoE 2 trade site was down for patch 1.0.1. The test now allows for that.)

### Added
- **Patch 1.0.1 notes on the PoE 2 Build page**, shown once for builds they affect (dismiss with *Got it*):
  - Stormweavers with Shaper of Winter or Shaper of Storms: the two were merged, so ascendancy points need respending.
  - Builds using Multitrap: it now takes a cooldown away from the supported skill, and a skill left with none can't be used.
  - Builds using Cobra Lash: it no longer inflicts necrotic poison.
  - Builds with rare or magic rings and amulets: damage and spell damage modifiers roll higher now, but items you already have need a Divine Orb to get the new values.

PoE 2 1.0.1's new gems, uniques and passive tree changes will follow as soon as RePoE and Path of Building for PoE 2 have them.

## [1.71.0] - 2026-12-22

### Added
- **Open a build from the game's own Build Planner.** The PoE 2 Build page has an *Open a Build Planner file…* button (pasting the file's text works too). It reads a `.build` file from `Documents\My Games\Path of Exile 2\BuildPlanner` and shows its passives on the tree, its skills with their supports, and its uniques, with no Path of Building needed. A Build Planner file has no damage or defence numbers, so the page says to open it in Path of Building for PoE 2 for those (0.27 and newer open `.build` files).
- **Patch 1.0.0c reset notes.** If your PoE 2 build takes Path Seeker, the Build page says 1.0.0c cleared every Path Seeker choice. If it uses the Greatsword notable, it says trees using that wheel connection were reset. Dismiss with *Got it*.

### Changed
- **PoE 2 1.0.0c game data** (RePoE 1.0.0.5.3) and the passive tree from Path of Building for PoE 2 0.27.0, plus Path of Building's latest gem data.
- Sending a build to the game's Build Planner now mentions that Path of Building for PoE 2 0.27+ opens the same file.
- The PoE 2 mode note no longer mentions the overlay (put away in 1.70).

### Fixed
- The weekly game-data update failed on Dec 21: Path of Building for PoE 2 0.27.0 stores the tree's orbit angles as a list. `scripts/tree2.py` reads both forms.

## [1.70.0] - 2026-12-16

### Changed
- **A new look for the whole app.** Every page now sits in a **sidebar** on the left, grouped under Character, Play, Economy and Settings, with search at the top; a slim top bar keeps the game switch, your goal and current builds and Import. The new **Exile** theme is the default: deep slate panels with crisp corners, white headings and a cool blue accent. The price check window and the splash screen match it. Dark minimal, Modern and Path of Exile are still in Settings → Look and feel, and narrow windows keep the navigation along the top.
- **The in-game overlay is put away.** The overlay panel, HUD widgets, alerts over the game, the pinned browser and the media mini player are off and out of the menus, along with their hotkeys. Alerts (trade requests, price watches, chat) come as Windows notifications instead. The **price check**, **stash highlight**, **cheat sheets**, wiki and item info hotkeys work as before. The code is still there: Settings → Hotkeys → *Old in-game overlay* turns it all back on.
- README pictures retaken in the new look.

## [1.61.0] - 2026-12-14

### Added
- **PoE 2 waystone mods judged for your build.** The PoE 2 guide page's Endgame card lists the waystone mods to avoid and the ones to be careful with, worked out from your PoE 2 build: curses, how often you crit, your chaos resistance and how far over the cap your resistances are, whether you lean on armour or evasion, and your skills' cooldowns. The list covers 1.0's waystone mods and the desecrated (Abyss) map mods. Price-checking a waystone marks the same mods with the same reasons. Without a PoE 2 build, a general 1.0 list is used, replacing the Early Access one.

### Changed
- Electron 45.7.0 (from 45.3.4), the engine the desktop app runs on: its latest security and stability fixes.

## [1.60.1] - 2026-12-13

### Changed
- **PoE 2 route: every permanent reward is in, now that players have confirmed them.** Acts 5 and 6 add Thrax's and Armando's Books of Specialisation, the Gemcrust Skull (+40 Spirit) in the Blighted Crypt, Oriana's and The Beast's books, and where each one drops. The point rewards are now named for what 1.0 gives: weapon set passive points (two per reward, 24 over the campaign). Other steps got the quest details that are easy to miss: the clan relic altar in the Valley of the Titans, the Sulphite Potion, the Goddess of Justice statue, Navali's silver coin and the three ancestral tests.

### Fixed
- The weekly data refresh could record a newer game-data version than the files it kept (when an export changed only its version number), which failed the app's own checks. It now records the versions the shipped files carry.

## [1.60.0] - 2026-12-12

### Added
- **The PoE 2 Build page looks like the PoE 1 one.** Under your PoE 2 build's numbers:
  - **Gear:** every equipped item in its rarity colour, with a tooltip framed like the game's (mods, item level) when you point at it.
  - **Skills:** each skill group's gems with their colour, and the gem tooltip (tags, level and quality from the 1.0 game files, plus the description and stats where the game files have them).
  - **Damage breakdown:** hit, damage over time, totals, cost and recovery, with the bar of where the damage comes from.
  - **Passive tree:** PoE 2's 1.0 tree (from Path of Building for PoE 2) with your passives and the links between them lit up, your keystones and notable count, drag to move and scroll to zoom, and a tooltip on every passive. Your ascendancy's notables are listed under it with their tooltips.

### Fixed
- 1.57.2 said PoE 2's new items got their pictures. They don't: GGG's image server has no art for PoE 2 items (their addresses answer "not found"). PoE 2 gear now shows its slot's icon in the item's rarity colour, and gems show their colour, instead of trying to load pictures that aren't there. Price-check listings still show the trade site's own pictures.

## [1.59.0] - 2026-12-12

### Added
- **PoE 2 route on the overlay.** In PoE 2's campaign, the overlay panel and the Act steps widget show the next steps of 1.0's route for the act you're in, starting at the zone you've just entered (marked "you are here"), with passive points, bonuses and bosses tagged. Tick steps off on the overlay or the PoE 2 guide page; they stay in step. Once the campaign is done, the overlay goes back to the maps view.

### Fixed
- In PoE 2, the zone could show as its internal ID (like "G1_2") instead of its name on the PoE 2 guide page, the overlay and Discord: the game log's "You have entered …" line was read as a chat system message, so the name never arrived.

## [1.58.0] - 2026-12-12

### Added
- **PoE 2 campaign route, zone by zone.** The PoE 2 guide page now has all six acts of 1.0 as a checklist: every one of the 96 campaign zones in order, the bosses, the target level at each act boss, and the permanent rewards confirmed so far (passive points, Spirit, resistances, Life, the charm slot and the other choices) marked. With the game log on, it opens the act you're in and marks the step for your zone. Act 5's rewards beyond The Cisterns are still being confirmed by the community, so the route only lists the confirmed one for now.

### Changed
- **Prices refresh every hour, reliably.** GitHub was only starting the hourly price job every 6 to 12 hours. Each run now starts the next one itself when it finishes (with GitHub's schedule kept as a backup), so poe.ninja prices for both games stay at most an hour old.

## [1.57.2] - 2026-12-12

### Changed
- **PoE 2 1.0 game data.** Pictures, gem tooltips, passive IDs and currency-exchange names now come from the 1.0 game files (RePoE 1.0.0.2.4): pictures for the new 1.0 bases and 52 more uniques, tooltips for 1,408 PoE 2 gems (up from 1,126), and the 1.0 passive tree for the Build Planner export.

## [1.57.1] - 2026-12-11

### Changed
- **Path of Exile 2 1.0.** The PoE 2 guide page lists the six acts of 1.0 (Acts 5 and 6 replaced the Interludes) and marks the one you're in, the trial notes are updated for 1.0, and the loot filter card gets NeverSink's 1.0 filter in one click.
- The PoE 2 Build Planner export knows the new ascendancies: Knight and Master at Arms (Duelist), Assassin and Infiltrator (Shadow), from Path of Building for PoE 2's 1.0 tree.
- PoE 1 crafting, map-mod and jewel data refreshed from the latest RePoE and Path of Building.

## [1.57.0] - 2026-12-09

### Added
- **News and patch notes on Home.** GGG's latest announcements for the game you're playing (PoE 1 or PoE 2), read from Steam's public news feed, with patch notes and new posts marked. Links to the patch notes forum and all news are always there.
- **NeverSink's filter in one click.** The loot filter editor and the loot filter for your build can download the latest NeverSink filter (PoE 1 or PoE 2) at the strictness you pick, straight from his GitHub, into the game's filter folder. It's saved under a name with its version, so a filter you already have is never overwritten. NeverSink's filters are MIT-licensed.

## [1.56.0] - 2026-12-08

### Added
- **Setup asks which game you play.** The first step of the setup wizard is now Path of Exile or Path of Exile 2. Pick PoE 2 and the wizard takes a Path of Building for PoE 2 code (with PoE 2 guide links) and skips the PoE 1-only steps.
- **"On this page" chips** at the top of long pages (Progress, Shopping list, Build tools, Campaign, Maps, Atlas, Session, League, Crafting) jump straight to each card.
- Settings → Game data now lists the pictures, gem tooltips, ascendancy trees and PoE 2 data the app uses.

### Changed
- **PoE 2 loot filter moved to the PoE 2 Build page.** The Shopping list is PoE 1 only, so the PoE 2 filter add-on from 1.55 now sits under your PoE 2 build where you can find it.
- The PoE 2 Build page keeps the normal page width instead of stretching across wide screens.
- The README has a new overview, a screenshot gallery of the current look, a PoE 2 section and recent releases.

## [1.55.1] - 2026-12-08

### Fixed
- PoE 2 currency trends came up empty: GGG's PoE 2 exchange names items by their game IDs, not trade-site names. The app now reads those (with the items' names) and prices in exalted orbs as intended.

## [1.55.0] - 2026-12-08

### Added
- **PoE 2 currency trends.** The Account page's currency trends read GGG's PoE 2 currency exchange in PoE 2 mode, priced in exalted orbs (PoE 1 stays in chaos).
- **PoE 2 loot filter.** In PoE 2 mode the loot filter for your build goes to PoE 2's own filter folder, or uploads to your GGG account for PoE 2. Its rules keep to your build's bases and the uniques' bases (PoE 2 gems drop uncut and there are no links).
- **Twitch channel from your GGG account.** When you sign in to GGG and your account is linked to Twitch, Twitch commands answer in that channel unless you set another, which helps if you sign in to Twitch with a bot account.

## [1.54.0] - 2026-12-08

### Added
- **Tooltips like the game's.** Items, gems and passives now show in a frame modelled on the in-game tooltip: the coloured header with its pointed ends, the game's small-caps lettering and separators. Items show influences and a jewel's radius.
- **Gem tooltips.** Point at a gem for its tags, level and quality, cast time, description and stats (from RePoE), and the skill group it's in. Clicking a gem shows the same in details with a large picture.
- **Ascendancy tree.** The Trees page draws your ascendancy's passives with GGG's art beside the main tree, with what you've taken lit up and a tooltip on each.
- **Jewels in the tree.** Jewels in tree sockets show their picture in the socket and a ring for their radius (small to massive).
- **Weapon set I / II.** Builds with a weapon swap get a switch above the gear.
- **Damage breakdown.** A card on the Build page with hit damage, damage over time, totals, costs and recovery, and a bar showing where the damage comes from.
- **Node power (desktop app).** On the Trees page, **Node power** has Path of Building try every notable and keystone within reach and lights them up by what they'd add per point (DPS, life or EHP), with the best eight listed. Nothing in your build changes.

## [1.53.2] - 2026-12-08

### Added
- **Gems in their sockets.** Each socket shows the gem in it (GGG's gem picture), and pointing at a socket names the gem with its level and quality. For a synced character this comes straight from GGG (the exact socket); for a Path of Building build the gems of that slot's skill groups are placed by colour, in order.

### Changed
- **Sockets stay out of the way.** They're barely visible until you point at a socket or a link, then show at full strength.
- **Full gem names** in Skills & links: long names wrap instead of being cut off.

### Fixed
- Skills & links could squeeze into one narrow column with stray lines (a style from the new stash grid shared its name).
- The Windows test now uses the newest Path of Building release that has its files attached (a fresh PoB for PoE 2 release without its download had stopped the test).

## [1.53.1] - 2026-12-07

### Changed
- **Sockets look like the game's.** Each socket is now a carved bronze rim around a matte coloured stone, with thin bronze links, and they're smaller. They're see-through over the item until you point at it (or select it), so the item art shows through.

### Fixed
- Flask pictures showed three frames side by side; they now show one flask.

## [1.53.0] - 2026-12-07

### Added
- **Currency icons.** Prices show GGG's own currency icons (Divine Orb, Chaos Orb, Exalted Orb...) in the price check, bulk exchange, market movers, trade history and net worth.
- **Item pictures in the price check.** Each trade listing shows the item's picture, like the trade site.
- **Sockets and links.** The paper doll and the details panel draw each item's sockets in their colours with the link bars, the way the game does; the gear list shows a 4L/5L/6L badge. Works for Path of Building builds and for your synced character.
- **Stash grid for trade requests.** Each incoming trade shows a mini stash tab with the whispered cell lit up. With stash access (desktop, PoE 1), **Show the tab's items** draws the tab's items with GGG's pictures and names the item the buyer wants.
- **Your real character on the paper doll.** A synced character keeps GGG's item pictures, sizes and sockets.
- **Map and card pictures** in the session log and the divination card table (cards show GGG's card icon; poe.ninja's data doesn't carry the card illustrations).
- **Ascendancy art** faded in behind the Build page header.

## [1.52.0] - 2026-12-07

### Added
- **Gem pictures and colours.** Skills & links shows GGG's picture for each gem with a red, green or blue edge for its colour (PoE 2 gems get their colour).
- **Class portraits** in the Goal and Current chips at the top, cut from GGG's passive tree art (your ascendancy, or your class before you ascend).
- **Search inside your build.** Ctrl K now finds any gem, item, passive (notables and keystones) or stat in your build and jumps straight to it: the item or gem opens in the details panel, the passive is centred and selected on the tree.
- **Points and totals on the tree.** The details panel shows how many points the guide and you have spent, and **Σ** adds up everything your passives give (for example "+22% to Fire Resistance"), with a filter.
- **History.** A History tab next to Details shows what changed each time you import or sync a build: level, passives added and removed (by name), gear swaps and gems. Go back to any of the last five imported versions in one click.

## [1.51.0] - 2026-12-07

### Added
- **The passive tree in GGG's own art.** Zoom in and the tree draws like the game: node icons, notable and keystone frames, group backgrounds and your class art, from the sprite sheets GGG ships with its tree data. Guide differences show as green (take it) and red (refund it) rings. Zoomed out it stays the quick overview. Click a passive to see it in the details panel.
- **Gear with item pictures.** Every equipment slot as an even row with GGG's item art (empty slots included), or a **paper doll** laid out like your inventory. Click an item for its game-style tooltip with **Plan a craft** and **Find an upgrade**, or a gem for its links.
- **Send your PoE 2 build to the game's Build Planner.** Writes a `.build` file in GGG's documented format (passives, skills with supports, uniques and gear hints) into the folder PoE 2 reads; the web version downloads it.

### Changed
- **Character pages laid out like a build planner.** Build, Trees and Progress now keep your stats in a column on the left (DPS, life, ES, mana, attributes in the game's colours, defences, max hit, resistances, with the goal/current switch) and details on the right, using more of a wide screen. The example-build note is one slim line.

### Fixed
- **PoE 2 between leagues.** With the last PoE 2 league over and Forbidden Rites not yet started, GGG lists only Standard and Hardcore, and the app was left with no PoE 2 league. It now uses Standard (Hardcore for hardcore players) until the next league starts, and switches to the new league on launch day.

## [1.50.1] - 2026-12-06

### Changed
- **poe.ninja prices only through the hourly copy.** poe.ninja's API rules ask desktop apps to go through their own backend instead of calling poe.ninja from players' PCs. The app now never calls poe.ninja itself: if the hourly copy is late it shows the last copy (up to 7 days old), and for a brand-new league it says prices aren't in yet (they appear within about an hour).
- The hourly price job now covers every league poe.ninja lists, asks poe.ninja only for what changed since last hour (conditional requests), and names a contact in its User-Agent. The app's own User-Agent now always links this repository.
- SSF and Ruthless leagues use their trade league's prices (they have no market of their own), instead of finding no prices.

## [1.50.0] - 2026-12-06

### Added
- **Alerts on your phone or Discord** (Trading → History and alerts): trade requests and sales, other whispers, price alerts and new listings from search watch go to your own Discord channel (webhook) or phone (the free ntfy app). Send them only when you're away (no input or the game in the background for 1–15 minutes) or always. Includes a test button and step-by-step help. Discord messages never ping anyone; at most one alert every few seconds and 30 an hour. The address is encrypted on your PC and kept out of backups and problem reports.
- **Market movers** (Trading → Market): the items climbing and falling most in your league over the last 24 hours or 7 days, from poe.ninja, for PoE 1 and PoE 2. Filter by category; cheap and thinly traded items are left out so the list isn't noise.

### Fixed
- The chat scanner's example placeholder showed odd characters instead of `\b`.

## [1.49.1] - 2026-12-06

### Changed
- **Account & stash in PoE 2 mode:** Live character sync and Net worth now say plainly that PoE 2 characters and stashes aren't available yet (GGG shares that data only with apps approved for their official sign-in, and the app is waiting for approval), with a button to the PoE 2 Build page for importing your build from Path of Building for PoE 2. Before, they quietly showed your PoE 1 characters. Vendor recipes and Stash finds (PoE 1 only) are hidden in PoE 2 mode.

## [1.49.0] - 2026-12-06

### Added
- **HUD widgets:** the overlay now comes as small widgets that sit right on the game window: zone and level (with the map timer, deaths and XP penalty), act steps, next tree notables, trade requests with Invite/Trade/Sold buttons, session stats, now playing, and a small menu. Clicks go through to the game except on widget buttons.
- **Move widgets:** drag widgets anywhere (they snap to the edges and centre), make them bigger or smaller, more see-through, or hide them. Open it from the menu widget or Desktop tools → Overlay → Move widgets; Esc or Done to finish.
- **Layouts per place:** campaign, maps, and town/hideout each remember which widgets they show, so the screen changes with what you're doing. Widgets with nothing to show fade away.
- **Overlay style:** Desktop tools → Overlay → Style: Widgets (new default), Panel (the classic side panel with pages) or Both. In widget style the Panel button on the menu widget or the page hotkey still opens the full panel.
- Game-style frames and fade animations on the widgets (calmer with Windows' reduce-motion setting).

## [1.48.0] - 2026-12-06

### Added
- **Overlays follow the game window:** the overlay moves with the Path of Exile window and keeps its place relative to it. All overlays (overlay, price window, stash grid, cheat sheet, alerts) step aside when you alt-tab to another program and come back when the game is in front again. The app only asks Windows which window is in front and where it is; it doesn't read anything from the game. Turn it off under Desktop tools → Overlay → Immersive mode.
- **Hover to click:** hover a button, tab or search on the overlay and you can click it right away, without the click-mode hotkey. Everywhere else, clicks still go through to the game.
- **In-game alerts:** trade requests, a buyer arriving, search-watch hits and chat matches slide in at the top of the game window in the game's style, with a button where it helps (e.g. copy whisper). They fade out by themselves and stay while you hover them. While you're not in the game they come as Windows notifications. Choose "always over the game" or "Windows notifications" in Desktop tools → Overlay, and try it with **Show a test alert**.

### Fixed
- **Price cache:** GitHub ran the "hourly" price job only every 6–9 hours, so prices fell back to asking poe.ninja directly. Each run now refreshes the prices every hour for about 6 hours. If the copy is ever older than 3 hours and poe.ninja can't be reached, the app uses the older copy (up to a day) instead of showing no prices.

## [1.47.0] - 2026-12-06

### Added
- **Tree stage on the overlay** (Build page): which of your guide's passive trees fits your level, and the notables the next tree adds. It reads tree titles like "Level 30" or "Act 5".
- **Vendor recipes on the overlay** (Session page, PoE 1): chaos and regal sets ready from your last stash snapshot, and what the next set needs.
- **Trials of Ascendancy checklist** (Campaign page, PoE 1): normal, cruel, merciless and uber trials, next to the daily Labyrinth link.
- **PoE 2 guide** (Play → PoE 2 guide, PoE 2 mode):
  - your zone, area level and level from the game log
  - an ascendancy trial checklist with Trial of the Sekhemas and Trial of Chaos tips
  - endgame pointers (waystone check and search, tablets, atlas tree)
  - loot filters: FilterBlade for PoE 2, NeverSink's PoE 2 filter, and a button that opens your PoE 2 filter folder
  The zone-by-zone campaign steps come after PoE 2 1.0 (Dec 11).

## [1.46.0] - 2026-12-06

### Added
- **Item info hotkey (Ctrl+Alt+D, after Ctrl+C):** the price window shows the item without searching the trade site:
  - its mods (with tiers when you copy with Ctrl+Alt+C) and the crafting panel (PoE 1)
  - poe.ninja's value and 7-day chart for uniques, currency and cards
  - Path of Building numbers and the map/waystone check
  - links to the wiki, poedb and Craft of Exile
  - **Price check this** runs the normal price check.
  Change the key under Settings → General → Hotkeys.
- **PoE 2 waystone check:** price-checking a waystone marks common dangerous mods (lower max resistances, less recovery, Temporal Chains and other curses, extra elemental or chaos damage, extra projectiles, monster crits and more) and shows rarity, pack size and waystone chance. Click a mod to mark it yourself, warning → danger → clear. PoE 2 marks are kept apart from PoE 1's.
- **PoE 2 waystone search** (Economy → Trading in PoE 2 mode): tick mods to avoid, set minimum rarity, pack size and waystone chance, or add your own words, then copy a stash search that hides the bad waystones. It counts against the game's 250-character limit.
- **Zone level and XP everywhere:** the overlay shows the area level in maps and in PoE 2 too, not just in the campaign. PoE 1 shows your XP % (monsters above level 70 count at their lower effective level); PoE 2 shows how many levels the area is above or below you.

### Fixed
- The wiki hotkey opens the PoE 2 wiki in PoE 2 mode.
- Waystones and maps no longer get an item-level filter chip.

## [1.45.0] - 2026-12-06

### Added
- **Trade history and profit** (Economy → Trading):
  - Finished whisper trades are logged by themselves. A sale is logged when the game says "Trade accepted" after a buyer from your trade requests joins you; a purchase after you visit a seller you whispered.
  - Shows sold, bought and net for today, 7 days or all time, your best sellers and the list of trades.
  - Add or remove trades yourself, and export everything as CSV. PoE 1 sales worked out from stash snapshots are included (the separate Sales card is merged in).
  - The overlay's Trades page shows today's totals.
- **Search watch:** press **Watch** in a price check (or on a saved trade search) and the app re-runs that search every 3–30 minutes. You get an alert on the overlay, a Windows notification and a sound when new listings appear, with the newest item, its price and a copy-whisper button. Up to 5 searches. It's the normal trade search within GGG's rate limits (it waits when the limit is close), with no sign-in or live feed.
- **Trade requests:**
  - Sounds for new requests, with a different one for bulk offers and one when the buyer arrives, with their own volume.
  - **Ignore** a player.
  - **Mark sold** for trades the log can't see.

### Changed
- **Live trading moved to Economy → Trading:** trade requests, stash highlight, trade history, search watch, price alerts and the chat scanner, above the search tools, with "On this page" links. Desktop tools keeps the setup (game log, overlay, price check, Path of Building, streaming, phone).

## [1.44.0] - 2026-12-06

### Changed
- **The price check works like Awakened PoE Trade and Exiled Exchange 2:**
  - **Filter chips** above the mods: this base or any base of the kind, item level, quality, gem level, map/waystone tier, links (PoE 1) or rune sockets (PoE 2), and corrupted / not corrupted / either. Click a chip to switch it on or off and type the number in it.
  - **Trade options, remembered between checks:** listing type (PoE 2: instant buyout + in person, instant buyout only, in person only; PoE 1: online, online in league), how recently it was listed, the price currency (e.g. exalted or divine only) and one listing per seller.
  - **Results** show price, value in your currency, stack, item level, how long ago it was listed and the seller with an online/AFK dot. The same seller asking the same price several times shows once with a count, and your own listings are greyed out and left out of the price. Click a row to see that item's mods and copy the whisper. **Show more** loads the next 10, up to 50.
  - **Currency and other stackables** show the live **bulk exchange**: the best ratio, each seller's offer and stock, paying with exalted, divine or chaos, with a copy-whisper button. Plus poe.ninja's value and a **7-day price chart**. PoE 1 essences, oils, fossils, omens and divination cards now get poe.ninja values too.
  - **Mods:** roll range as Exact, −10% or −20%. Mods that aren't ticked say why (e.g. "rarely changes the price"), and the mod list folds away. Press Enter in any number to search.
  - **Auto-hide:** the window closes when you move the mouse away from the item and the window, like Awakened's auto-hide mode. The 📌 button keeps it open.
- **Cleaner menus and pages:**
  - The goal and current build chips at the top sit on one line.
  - The example-builds banner shows only on the Home and Character pages, with a "Not now" button.
  - The "On this page" section links in Settings and Desktop tools look like buttons.
  - Sliders, checkboxes, file pickers and date fields match the app's colours.
  - Buttons next to "What to do next" steps line up.
  - Sub-tabs renamed: Settings → **General**, Account → **Account & stash**, Media → **Media player**.
- **PoE 2 mode Home page** shows your PoE 2 character, not the PoE 1 build and campaign cards. Its quick actions point at PoE 2 pages.

### Fixed
- PoE 2 base-item price checks put item level in the right filter group.
- The overlay's map timer no longer shows "NaN:NaN" before a map start time is known.

## [1.43.0] - 2026-12-04

### Added
- **Path of Building for PoE 2.** In PoE 2 mode the price check shows what a PoE 2 item does to your PoE 2 build (DPS, life, energy shield, EHP, resistances, spirit), calculated by your own **Path of Building for PoE 2**. It's a separate program from the PoE 1 one; the app finds it in the usual places, or pick its folder under Desktop tools → Path of Building numbers.
- **Your PoE 2 build** (Build page, PoE 2 mode): paste a Path of Building for PoE 2 code or a pobb.in link. It's kept apart from your PoE 1 builds and shows class, level, main skill, DPS, life, ES, EHP, spirit and resistances.
- **PoE 2 upgrade finder** (Build page, PoE 2 mode): searches PoE 2's trade site for a slot within your budget, has Path of Building for PoE 2 check the top 10 against what you wear, and ranks them by value per divine, with prices in exalted orbs and a copy-whisper button.
- The Windows test run checks Path of Building for PoE 2 for real: a new build, its numbers, and a ring compared against it (typed in and from trade-site JSON).

### Changed
- **Prices come from an hourly copy** instead of every computer calling poe.ninja, as poe.ninja asks of desktop apps. A scheduled job in this repository saves the poe.ninja prices the app uses (both games, every league poe.ninja lists) once an hour, and the app reads that copy. The app asks poe.ninja directly only if the copy is missing or more than 3 hours old.

## [1.42.0] - 2026-12-03

### Added
- **PoE 1 / PoE 2 switch** in the top bar. The desktop app follows both games' `Client.txt` and **switches by itself to the game you launch** (turn this off under Desktop tools → Live game log). Each game keeps its own league.
- **PoE 2 price checks:** Ctrl+C then Ctrl+D on a PoE 2 item searches PoE 2's trade site (trade2) and values uniques and currency with poe.ninja's PoE 2 prices, shown in **exalted orbs**. Rune, augment and desecrated mods are matched too. Waystones are priced by tier.
- In PoE 2 mode, trade whispers, the overlay's trade requests, the stash highlight, the chat scanner, the phone screen and Twitch work as before. Trade fair-price hints and stash values use PoE 2 prices. The Browser page and Trading page link to the PoE 2 trade site, currency exchange, poe.ninja, wiki and poe2db.
- Pages built on PoE 1 data (shopping list, progress, trees, build tools, campaign, maps, atlas, League, crafting, craft lab and loot filter) are hidden in PoE 2 mode. The Build page notes that Path of Building for PoE 2 comes next.
- The Windows test run now checks that a line in PoE 2's log switches the app and that a real PoE 2 price check returns listings in exalted orbs.

## [1.41.0] - 2026-11-23

### Added
- **Upgrade finder ranked by Path of Building** (Character → Build tools): the top trade results for a slot now go through your own Path of Building and are ranked by real value per divine (DPS% + 0.7 × EHP%), with DPS, EHP, life and resistance changes for each item compared with what you wear. Items that don't beat your gear are left out. Turn it off to rank by stat weights as before.
- **Support gems by Path of Building** (Build tools → Support gems): what each support in your main skill really adds, what one more level of the skill gem is worth, and every compatible support tried in place of your weakest one, with poe.ninja prices. "Total" and "Hits" are shown separately, and supports whose gain comes mostly from an added damage-over-time effect (like Decay) are flagged so they don't mislead.
- The Windows test run checks both with the real Path of Building: trade items read exactly like Ctrl+C text, and the build is restored after the gem comparison.

## [1.40.0] - 2026-11-23

### Changed
- **Desktop tools is organised into sections** with buttons at the top to jump to each: In game (game log, overlay, price check, Path of Building numbers, cheat sheets), Trading (trade requests, stash highlight, chat scanner, price alerts), Streaming and phone (OBS page, phone screen, Twitch) and News and rules.
- The phone screen, Twitch and Path of Building cards moved from Settings to Desktop tools, where the 1.36–1.39 notes said they were. **Settings** now holds only settings: general, hotkeys, characters, account and data, updates, backups and sync, also in sections.
- The newer cards (Path of Building numbers, stash highlight, chat scanner, phone screen, Twitch, characters, game data, playing by the rules) got their "?" explanations.

## [1.39.0] - 2026-11-23

### Added
- **Path of Building numbers in the price check:** when you price check gear (rings, amulets, belts, armour, weapons, shields, quivers), the popup shows what it would do to your build: DPS, life, energy shield, EHP, resistances and movement speed, for the best slot it fits (and the other ring slot), compared with what you wear. The numbers come from your own Path of Building Community install, run in the background against your imported current character (or your goal build), so they match Path of Building's own item comparison. The first check after starting takes a few seconds while Path of Building loads; after that it's almost instant. Turn it off or pick Path of Building's folder in Desktop tools → Path of Building numbers. (This shipped quietly inside 1.38.0; these are its proper notes.)
- The app now includes LuaJIT (MIT) and two small headless helper files from Path of Building (MIT) to run it; see THIRD_PARTY_NOTICES.md.
- The Windows test run now downloads Path of Building and checks an item comparison end to end.

## [1.38.0] - 2026-11-23

### Added
- **Loot per map** (Play → Session): pick up to four tabs you drop loot into, and each time you enter a new map the app counts what was added since the previous map and prices it with poe.ninja. You get each map's loot (top items, rares counted separately, time spent) and a "Which maps pay" table with average loot, average time and value per hour by map. Re-entering the same map through a portal doesn't count again; "Count this map now" closes the last map when you stop. It reads one tab per map entry (needs your POESESSID), and each character keeps its own history.
- The Windows test run now also checks that the Twitch client ID can start a sign-in.

## [1.37.0] - 2026-11-23

### Added
- **Twitch chat commands** (Desktop tools → Twitch chat commands): sign in with Twitch (a short code you approve on twitch.tv/activate) and your chat can use **!build** (class, main skill and your guide link), **!level**, **!map**, **!deaths**, **!profit**, **!league** and **!commands**, plus your own text commands (like !discord). Each command can be turned off, with a cooldown and an optional mods-only mode; replies are threaded to the person who asked. Sign in with a separate bot account and set your channel if you prefer. The app only reads chat and posts those replies.
- !build uses the pobb.in / pastebin link you imported your goal build from (or one you set), per character.
- The Windows test run now also opens an anonymous Twitch chat connection.

## [1.36.0] - 2026-11-22

### Added
- **Phone screen** (Desktop tools → Phone screen): see the overlay's information on your phone while you play: where you are, leveling steps and gems, this map, your session and goal, mods you skip, trade requests, net worth, build progress and price alerts. Scan the QR code with your phone's camera on the same Wi-Fi. It's off by default and read-only; the link carries a private key (New link makes the old one stop working), and only devices on your home network are answered. If Windows asks about the firewall, allow private networks only.
- The Windows test run now also checks that the phone screen refuses requests without the key.

## [1.35.1] - 2026-11-22

### Fixed
- **Price check stuck on the previous item, or doing nothing.** Checks could overlap: a slow earlier check finished last and drew over the new item, and the new item's name only appeared once side lookups had finished. Now each Ctrl+D shows the new item at once, and an older check stops (no more trade requests) and can never draw over it.
- The automatic "loosen the search" for rares now makes at most two extra searches and skips them when the trade site's rate limit is close, so a few checks in a row no longer use up GGG's limit.
- When the trade site's rate limit makes a check wait, the popup says so with a countdown instead of looking stuck.
- Ctrl+D without a new Ctrl+C now says "No new item copied" and keeps the current result instead of quietly searching the last item again; pressing it again on the same item within a minute doesn't search again.
- Closing the app normally, or restarting for an update, could count as a failed start, so a couple of quick restarts started the app in safe mode with hotkeys off. Only real crashes count now.

## [1.35.0] - 2026-11-22

### Added
- **Automatic cheat sheets** (Desktop tools → Cheat sheets → Open automatically): choose a sheet for the Labyrinth, Heist contracts, Delve, the Sanctum, Simulacrum, any map, your hideout, or any zone whose name contains a word. It opens when you enter one and closes when you leave (optional). The hotkey still cycles through all your sheets.

## [1.34.0] - 2026-11-22

### Added
- **Sell in bulk** (Economy → Trading → Dump-tab pricer): after pricing a tab, group the same items, untick what you're keeping, set a bulk discount, and copy a ready post for TFT / Discord (each item, price each, total, divine rate and your character name) or a trade-chat line that fits the chat limit. Rares, unpriced items and Chaos Orbs are left out. You post it yourself.

## [1.33.0] - 2026-11-22

### Added
- **Chat scanner** (Desktop tools): alerts when trade, global, local, party or guild chat mentions your keywords, on the overlay, as a Windows notification and/or with a sound. Keywords match anywhere in any case; add `-word` to skip messages with that word, or write `/regex/`. Recent matches have Copy whisper and Ignore buttons, and repeated messages alert once. It reads chat from your game log only and never sends anything.
- The game log reader now understands public chat lines (with guild tags) without mistaking debug lines for chat.

## [1.32.0] - 2026-11-22

### Added
- **Stash highlight for trades:** when someone buys from you, the app outlines the item on a see-through grid over your stash, using the tab and position from their whisper, with the item, price and buyer beside it. Line the grid up with your stash once (Desktop tools → Stash highlight); after that, "Show in stash" on a trade request, Ctrl+Shift+G (latest trade; press again to hide), or automatically when the buyer arrives in your hideout. Quad tabs work by name, and any position past 12 uses the quad grid. It only draws over the game and never reads your screen.

## [1.31.0] - 2026-11-22

### Added
- **Gwennen gambling search** (Economy → Trading): from today's poe.ninja prices, a search for Gwennen's shop that highlights only the bases that can be a valuable unique. Choose the price and whether any unique or every unique on the base must reach it; the table shows each base's best unique and how many uniques share it. 6-links, replicas and relics aren't counted, and the search never matches common tooltip words.
- **Every gem in your goal build** as stash/vendor searches in the trading tools (the Campaign page still has the ones you can buy by your current act).
- **More searches on the overlay's Tools page:** your latest Gwennen search, your build's gems and the leveling vendor searches sit next to your saved searches, ready to copy in game.

## [1.30.0] - 2026-11-22

### Changed
- **Fonts are bundled** with the app (Cinzel and Source Sans 3, SIL Open Font License) instead of loading from Google Fonts, so the app looks the same offline and starts without that request. The pages no longer allow any font or style from Google.
- **The main window's code is split** into a stylesheet and ten scripts by area (`app/css/app.css`, `app/js/`), down from one 620 KB file. Nothing changes in how the app works; future fixes are smaller and safer. Checked page by page (same text on all 20 pages, same functions) and with the Windows test run.

## [1.29.0] - 2026-11-22

### Added
- **Characters:** keep several characters, each with its own goal and current builds, campaign progress, atlas, owned gear, boss notes, level times and map log. Prices, trading, the loot filter and settings stay shared. Switch from the character button in the top bar, Ctrl+K ("Switch to …"), or Settings → Characters, where you can also rename and remove them (with undo).
- When the game log shows you playing another saved character, the app offers to switch, and that character's level-ups aren't recorded on the one you have open.
- The Windows test run now also creates a second character and switches back.

## [1.28.0] - 2026-11-22

### Added
- **Windows test run:** every release is now opened on a real Windows machine (GitHub Actions) before it's published. The test goes through every page, the overlay, price check, pinned browser and media player windows, reading a game log, Windows' media controls and the text size settings, and the release stops if anything fails or logs an error. Pull requests (such as the weekly data update) get the same test.
- **Overlay text size** (Settings → Look and feel), separate from the app's. The overlay window grows or shrinks to fit when you change it.

### Fixed
- At text sizes other than 100%, the in-app browser was placed in the wrong spot. Text size now scales each window by itself (main window, price check, overlay), and the old zoom from 1.27 is reset once.
- The price check popup now grows with the text size instead of cutting content off.

## [1.27.0] - 2026-11-22

### Added
- **Text size** (Settings → Look and feel): 90% to 150%, or Ctrl + plus / minus / 0 anywhere in the app. Applies to the main window and the price check popup.
- **Higher contrast:** brighter secondary text and borders, a stronger focus outline, and items you already own are no longer dimmed as much.
- **Colorblind-friendly colors:** good/bad/warning become blue/orange/yellow across the app, the tree view, the overlay and the price check. Changes apply to open windows straight away.
- **Keyboard and screen readers:** a "Skip to the page" link, arrow keys (and Home/End) to move between sections and pages, pages announced as tab panels, and every field now has a name screen readers can read.

### Fixed
- A saved state with missing parts (an old or damaged save) could crash the Home page; missing parts now get their defaults.
- The tour's spotlight is placed correctly at any text size.

## [1.26.0] - 2026-11-22

### Added
- **Local log:** errors from every app window, page crashes, stalls and startup times go to `logs\app.log` in the app's folder (redacted as written, two 512 KB files at most). Settings → Open log folder; Report a problem now includes the last lines.
- **Crash recovery:** a window that crashes reloads by itself and you get a notice. If it keeps crashing (3 times in 5 minutes), it stops and suggests safe mode.
- **Safe mode:** if the app doesn't finish starting twice in a row, it starts without the overlay, price window, hotkeys, media, Discord, streaming and graphics acceleration, and Home explains what happened. Settings has Restart in safe mode / Restart normally. Updates still install in safe mode, so a fix can arrive.

### Changed
- The startup check now also runs the app's "ready" code in normal and safe mode.

## [1.25.0] - 2026-11-22

### Added
- **Starter mode:** new installs show only the main pages (Home, Build, Progress, Campaign, Maps, Session, Settings). Opening any other page from Ctrl+K or a link unlocks it; "＋ All pages" in the top bar or Settings → Look and feel shows everything. Existing installs keep all pages.
- **"No build yet?"** in the setup wizard: links to Maxroll, Mobalytics and poe.ninja builds with a short explanation of where to find a Path of Building code, plus "Just leveling for now" to continue without a build.
- **Guided tour:** an 8-step spotlight walk through sections, search and the Home cards, offered at the end of the wizard and available in Settings and Ctrl+K ("Take the tour").
- **In-game hints:** one-time overlay hints on your first zone (overlay hotkeys) and first map (price check and quick tools), using your configured hotkeys. Reset them in Settings.

### Changed
- The startup check now also verifies that `UI` and `GAME` are declared before any top-level use.

## [1.24.0] - 2026-11-22

### Added
- **Game data pipeline:** a weekly GitHub Actions job fetches GGG's passive and atlas tree exports, the RePoE game-data export and Path of Building's timeless and cluster jewel data. It regenerates the app's data files, runs all checks and opens a pull request when something changed, noting a new patch and what to review. Files whose data didn't change are left alone, so quiet weeks produce nothing. The same update runs locally with `scripts/update-data.sh`, and `data/sources.json` records what was used.
- `scripts/trees.py` regenerates the passive and atlas tree data (it reproduces the shipped files exactly).
- Settings → Game data now reads each data set's version from the data itself.

### Changed
- The tree data files record their GGG export version. The cluster jewel generator picks Path of Building's newest tree automatically.

## [1.23.0] - 2026-11-22

### Added
- **Follows new leagues automatically:** the app checks GGG's league list at startup and every 6 hours. When a new challenge league launches, or the one you use has ended, price checks and prices switch to it and you get a notification. Tick **Keep this league** in Settings to stay on one (for example Standard or Hardcore). Before this, the league saved on first run was kept forever.
- **New-league checklist on Home:** confirm the new league (or stay on the old one), check for game data updates, start a fresh session (the old league's map count and net worth are archived), import this league's build and reset campaign progress, each with undo.
- **Game data that updates between releases** (`data/game.json`): the patch label, atlas farming strategies, progression tips, map-mod wording and short announcements on Home. As with league data, only checked text and numbers are used, and older or malformed files are ignored.
- **Settings → Game data:** every data set the app uses, where it comes from and its version, with anything built for an older patch flagged, plus a "Check for data updates" button.
- The title bar shows the current patch and your league.

## [1.22.0] - 2026-11-22

### Changed
- **Price checks now start with Ctrl+C, then Ctrl+D** (or your price hotkey). GGG's developer guidelines allow reading the clipboard only once per manual key press. The old automatic mode read it in the background several times a second, so it has been removed. The hotkey reads it once, when you press it.
- GGG's disclaimer ("This product isn't affiliated with or endorsed by Grinding Gear Games in any way.") now shows at the bottom of the app.
- README rewritten: everything the app does as of this release, and a section on how it follows GGG's Terms of Use and developer guidelines.

## [1.21.0] - 2026-11-22

### Added
- **Overlay Tools page** on **Ctrl+Shift+Space** (changeable in Settings): opens the overlay straight into click mode with
  - your **saved stash searches** from the Trading page plus chaos/regal recipe searches, copied with one click to paste into the stash search box;
  - a **stopwatch** with laps;
  - **notes** that are kept between sessions.
  Press the hotkey again to leave click mode. It's also reachable with the overlay's page hotkey.

### Fixed
- The overlay's now-playing bar no longer shows empty buttons when nothing is playing.

## [1.20.0] - 2026-11-22

### Added
- **Trade companion upgrades** (Desktop tools → Trade requests, and the overlay):
  - **You're buying:** whispers you send to sellers are listed too, with copy buttons to visit their hideout, ask if it's still for sale, or say thanks.
  - **Price hints from poe.ninja:** bulk offers that are well under market are flagged, and so is your own listing if it's priced far below market.
  - **Custom quick replies:** add, rename or remove reply buttons, with {name}, {item} and {price} filled in for each request.
- **Vendor recipe tracker** (Account page): counts full rare sets for the Chaos Orb recipe (lowest item level 60–74) and Regal Orb recipe (all 75+) in the tabs you include in net worth, with the payout (doubled for unidentified sets), what the next set still needs, and stash searches to copy that highlight the pieces.

## [1.19.0] - 2026-11-22

### Added
- **Mark map mods in the price window:** Ctrl+C a map, then click any mod to mark it as a warning (⚠), then danger (⛔), then clear. Marks are remembered by wording for every map, and danger marks (plus your build's avoid list) turn the verdict to "Reroll it". The Maps page lists your marks so you can remove them.
- The map check also shows quality, delirious and "More …" rewards (currency, maps, divination cards, Threads) next to quantity, rarity and pack size.
- **Item links in the price window:** **poedb** next to Wiki, and **Craft lab**, which opens the item in the main window's Craft lab with its base, item level, influences and mods filled in.

## [1.18.1] - 2026-11-22

### Fixed
- **Price check now finds items with similar prefixes and suffixes**, not just the same base. The first search ticks every matched prefix and suffix (except low-value ones such as reduced attribute requirements or light radius) and asks for listings with most of them, using the trade site's "count" filter. "Open on trade site" opens that same search. You can switch between **at least N** and **all** of the ticked mods.
- Mods whose wording differs slightly from the trade site's (signs, "(Local)", "reduced" vs "increased") are now matched instead of being silently dropped. "Reduced" mods are searched as the negative values the trade site expects.
- If nothing is listed, the search loosens step by step (fewer mods needed, then minimums lowered by 20%) and tells you what it changed, instead of returning nothing.
- If an item's mods can't be matched at all, the popup now says so instead of quietly searching by base only.
- **Magic items** are searched by their mods too (they used to get no search). The base is worked out from the name ("Glinting Ruby Ring of the Lynx" → Ruby Ring).

## [1.18.0] - 2026-11-22

### Added
- **League data updates between releases:** the League page (Betrayal rewards, Threads, Expedition) now checks this project's GitHub repo for newer data (`data/league.json`), so mid-league corrections arrive without installing anything. Only checked text and lists are used; anything malformed or older is ignored. The Betrayal card shows which data version you're on.
- **Saved trade searches** (Economy → Trading): every trade search you open in the app's browser goes into a recent list. Click **☆ Save search** in the browser bar (or Save in the list) to keep one, rename it and open it again later.
- **Net worth graph:** choose 24 hours, 7 days or all, in divines (at each snapshot's divine price) or chaos, with the change over the range and the average per day. Home shows your latest net worth and the 24-hour change.

## [1.17.0] - 2026-11-22

### Added
- **Media page** (Settings → Media, desktop app):
  - **Now playing:** shows what's playing anywhere in Windows (Spotify, Apple Music, Netflix or YouTube in your browser, Stremio…) with previous, play/pause and next, using Windows' own media controls. The overlay shows it too; its buttons work in click mode. It can be turned off.
  - **Mini player over the game:** an always-on-top player for YouTube, YouTube Music, Twitch, Kick and SoundCloud, opened with **Ctrl+Shift+M** or from the Media page. Paste a link, play/pause, skip, mute, set the volume and how see-through it is. **Click-through** lets clicks pass to the game. It opens without taking focus from the game and remembers its size and position. It signs in separately from your Path of Exile sites.
  - New optional hotkeys in Settings: play/pause music, and mini player click-through.
- Netflix, Hulu, Paramount+, Disney+, Apple Music and similar can't play in the mini player (they need copy protection the app doesn't have). Play them in your browser or their app and control them under Now playing.

## [1.16.0] - 2026-11-22

### Added
- **Deeper price checks for rare items** in the price popup:
  - A **maximum** next to each mod's minimum, so you can search a range.
  - **Tier and roll badges** (for example "T1 S" with a bar showing where the roll sits in its range) when you copy the item with **Ctrl+Alt+C**. A tip appears when you use plain Ctrl+C.
  - **Range presets** (80%, 90%, 100%) that reset every minimum at once.
  - **Totals for life and resistances:** combines the ticked life and resistance mods into the trade site's total life, total elemental resistance and total chaos resistance, the way most people search for rings, amulets and armour.
  - **Item level** (this level or higher) and **any base** (search the whole item class instead of this exact base) filters.

## [1.15.0] - 2026-11-22

### Added
- **Upgrade finder** (top of Character → Build tools): scores each gear slot (helmet, body, gloves, boots, belt, amulet, rings) by the stats your build values. Weights start from your goal build: life or energy shield, resistances you haven't capped, attack or spell stats for your main skill, movement speed on boots. You can change any of them. **Search** or **Check all slots** asks the trade site for items scoring at least 10% more than what you wear, with an optional max price, and ranks them by score gained per divine. Copy a seller's whisper or open the search on the trade site.

### Changed
- Trade site requests are now paced using the rate limits GGG publishes with each response, so price checks and searches wait their turn instead of getting the app temporarily blocked.

## [1.14.0] - 2026-11-21

### Added
- **Three themes** (Settings → Look and feel), switched instantly and remembered:
  - **Dark minimal** (new default): near-black with one gold accent, flat panels, more spacing, plain headings.
  - **Modern:** neutral charcoal with a blue accent.
  - **Path of Exile:** the gold-trimmed, game-style look from earlier versions.
- **Light animations:** pages and cards fade in, sub-menus slide in, dialogs and notices pop in, buttons press down. They turn off with the new Animations switch or when Windows "reduce motion" is on.
- **Loading feedback:** a thin bar at the top while the app fetches prices or data, and shimmering placeholders while a page loads.
- **Minimal sounds:** a soft click on buttons and a short cue (plus a shake) when a required field is left empty. On by default at low volume; switch them off or set the volume in Settings. The sounds are generated in the app, with no audio files.

### Changed
- Checkbox labels keep the box next to the text instead of wrapping it onto its own line.
- The overlay, price window and pinned browser keep their own compact style for now.

## [1.13.0] - 2026-11-21

### Added
- **Browser over the game:** press **Ctrl+Shift+B**, or click **Pin over game** on the Browser page, to show the in-app browser in an always-on-top window over Path of Exile (Windowed Fullscreen). It has back, forward, reload, an address bar, a see-through slider and a button to move the page back into the app. **Esc** or the hotkey hides it. It shares the in-app browser's sign-ins, uses the same site allowlist and sandbox, and only shows and hides: nothing is sent to the game. The hotkey can be changed in Settings.
- **Recent price checks** on Home: the last 20 items you copied in game. Click one to open its price check again without hovering it. Kept in memory only and cleared when the app closes.
- **Session goals** (Session page): set a target in divines, chaos, maps or hours. Progress counts maps you log and stash sales from when you set it, and shows on Home, the Session page and the overlay. You get a notification once it's reached (or when your planned time is up).
- Search (Ctrl+K) entries: "Set a session goal", "Recent price checks", "Pin the browser over the game".

## [1.12.0] - 2026-11-21

### Added
- **Build tools page** (Character → Build tools):
  - **Timeless jewels:** pick Lethal Pride, Brutal Restraint, Militant Faith, Elegant Hubris or Heroic Tragedy, a seed, a conqueror and a jewel socket. You see what every notable and keystone in its radius becomes, and what the small passives get. Timeless jewels in your goal build fill in with one click. **Find seeds** ranks all seeds by how many notables (or only the ones in your goal tree) get the results you tick. **Search this seed on trade** opens the trade search. Uses Path of Building's lookup tables, loaded only when you open the tool (8 MB). Glorious Vanity isn't included yet.
  - **Cluster jewels:** every enchant for small, medium and large cluster jewels, the notables each one can roll, how likely each notable is and the item level it needs. Enchants that fit your goal build's skill are suggested, and notables that match its damage type are highlighted.
  - **Gem levelling profit:** gems worth buying low and selling levelled, or levelled with 20% quality, from uncorrupted poe.ninja prices including the Gemcutter's Prism cost. Filter by skill, support or awakened gems, and set a minimum number of listings.
  - **Meta check:** opens poe.ninja's builds for your goal build's main skill, next to a summary of your build's main links, uniques and keystones to compare. poe.ninja doesn't allow apps to read its build data, so the comparison happens on their page.
- Search (Ctrl+K) entries for the timeless jewel lookup, cluster jewel notables and gem levelling profit.

### Changed
- Imported Path of Building builds now remember which tree socket each jewel sits in.

## [1.11.0] - 2026-11-21

### Added
- **League page** (Play → League), built for 3.30's Threads:
  - **Threads per map:** set what goes in the map device and see the cost per map from poe.ninja prices. Free Threads from a Shaped Region of the same type come off the cost. Warns when you go over the 8-Thread cap, or use more than one type with Unwavering Vision. Shows the Frayed Thread price next to the average Thread price.
  - **What your maps return:** uses your session log to show, per strategy, average profit, Thread spend, return per chaos spent on Threads, and profit per hour.
  - **Betrayal board:** the 3.30 reward table for all 17 members, with 3.30 changes highlighted. Record each member's current division and rank and where you want them, or pick a starter plan (Threads and Ancient Orbs, crafting benches, gems, uniques). The page then lists the moves you still need.
  - **Expedition:** what 100 Exotic Coinage, Burial Medallions, Scrap Metal and Astragali are worth, plus the 3.30 vendor changes (Gwennen, Rog, Tujen).
  - **Heist, Labyrinth and Thread sources:** 3.30 notes (Whakano, Blueprints, Rogue's Markers), a poelab shortcut, and where Threads drop.
- Search (Ctrl+K) entries: "Plan Threads per map" and "Betrayal board".

### Fixed
- The first time the Browser page opened from a shortcut (for example "Open poe.ninja"), it could load the default site instead of the one you picked.
- The trading map search leaves "More Threads" map lines alone, and the loot filter preview uses a Thread sample in place of a Scarab.

## [1.10.0] - 2026-11-21

- **New: Trading page** (Economy → Trading).
  - **Map search builder:** tick the map mods you won't run and set a minimum quantity, rarity or pack size; it writes the shortest search that hides every tier of those mods and nothing else, worked out from the 3.30 mod texts and all 232 map names (like poe.re). Shows the length against the game's 250-character limit, and saves searches.
  - **Vendor and stash searches:** ready-made searches for 3- and 4-links, the chromatic recipe, movement speed, +1 gems and 6-sockets.
  - **Dump-tab pricer:** prices every item in a stash tab with poe.ninja and gives a `~b/o` note (chaos or divines, with an undercut you choose) to copy onto each item; lists what's worth vendoring and what needs a Ctrl+C check (desktop).
  - **Currency flip watcher:** currencies with the biggest gap between buyers and sellers, filtered by gap and number of listings, with optional notifications every 15 minutes (desktop).
  - **Collections:** divination card set progress (and what it costs to finish) and the uniques you own, from your stash (desktop).
- **Fixed** before release: two name clashes with the Maps page that would have mixed up checkboxes and data.

## [1.9.2] - 2026-11-21

- **Fixed:** Cloudflare's "verify you are human" check still looped in the in-app browser. The browser presented itself as plain Chrome, and Cloudflare rejects that inside Electron apps because the browser's other signals don't match. It now uses Electron's own identity, which passes. A release check keeps it that way.

## [1.9.1] - 2026-11-21

- **Fixed:** the in-app browser looped on Cloudflare's "verify you are human" check (for example on the trade site). The browser's site guard also blocked frames inside the page, including Cloudflare's checkbox; it now only applies to the page itself, as a normal browser does. A release check covers this.
- **New:** while Cloudflare's check is showing, the browser bar offers **Open in my browser** in case it gets stuck.

## [1.9.0] - 2026-11-21

- **New: in-app browser** (Economy → Browser). The trade site, currency exchange, poe.ninja, the wiki, poedb, poelab, Craft of Exile, FilterBlade, poe.re and pobb.in open inside the app, with back, forward, reload, an address bar that also searches the wiki, and quick links.
- **Links open there:** "Open on trade" in the price window, trade and wiki links across the app, and the wiki hotkey all open in the app's browser and bring the app to the front. Switch this off in Settings → Web links to keep using your own browser.
- **Stays signed in:** log into pathofexile.com once and the trade site remembers you, inside the app only. Settings → **Clear browser data** signs you out.
- **Isolated:** web pages run in their own sandboxed session with no access to the app, your files or your saved POESESSID. Only the sites above load in the app; any other link asks first and opens in your own browser. Downloads and pop-up windows are blocked; the trade site's "copy whisper" button still works.
- **Checks:** the release checks now start main.js with a stand-in for Electron, so a startup error can't ship.

## [1.8.1] - 2026-11-21

- **Fixed:** picking a filter in the loot filter editor did nothing for files with an apostrophe in the name, which includes every NeverSink filter ("NeverSink's filter - …"). The same fix applies to the Shopping list's filter add-on.
- **New:** the editor shows the exact folder it reads filters from, with **Refresh list**, **Open filter folder** and **Choose file…** (for a filter stored somewhere else, such as a OneDrive Documents folder). If a filter can't be read, it says why.

## [1.8.0] - 2026-11-21

- **New: Loot filter editor** (Economy → Loot filter). Open the NeverSink filter you use (from your game's filter folder, or any .filter file in the web version) and:
  - browse every rule by section, with a preview label for each and a search;
  - show, hide or minimise a rule and change its text size, text, border and background colours, drop sound and volume, light beam and minimap icon;
  - see a **loot preview** of 36 typical endgame drops run through the edited filter, including which ones it hides; click a label to edit the rule that styles it;
  - **re-tier** currency, divination cards and uniques with today's poe.ninja prices, choosing which moves to apply (desktop);
  - highlight your goal build's bases, uniques and gems, hide weapon types your build doesn't use, and hide the lowest tiers of currency, cards, uniques or maps.
- Saves as `ExileCompanion-<name>.filter` next to the original, which is never changed. Edits are remembered per filter, with undo and reset.

## [1.7.1] - 2026-11-21

- **Fixed:** the Craft lab simulator now notices target mods you tick after opening the page (it kept saying "tick target mods first").
- **Improved:** "Bench craft instead" lists only the best bench craft for each target instead of every tier.
- **Docs:** a full README with screenshots and the roadmap, this changelog, contributing and security guides, and issue templates. Release notes now come from this changelog.

## [1.7.0] - 2026-11-21

Crafting emulator and simulator in the Craft lab.

- **Emulator:** a game-style item you craft on with Transmutation, Alteration, Augmentation, Regal, Alchemy, Chaos, Exalted, Annulment, Scouring, Divine, any essence that fits, the fossils you ticked and bench crafts. Mods roll real values, target mods are marked, every step can be undone and spending is tallied.
- **Simulator:** build a plan from up to 8 steps (an action plus "once" or "until N targets hit") or start from a preset (Chaos spam, Alt → Regal → Exalt, Alt → Regal → bench craft, essence spam, fossil spam). It finishes 2,000 items with the plan and reports the average, median and lucky and unlucky 1-in-10 costs, plus the average currency used.

## [1.6.1] - 2026-11-21

- **Fixed:** a second Ctrl+C on the same item opens a price check again. Electron 45 reads the clipboard in a way that undid the marker the app uses to tell repeat copies apart; the app now uses a marker that survives it. An automated test covers both clipboard behaviours.

## [1.6.0] - 2026-11-21

- **Updated:** Electron 33 → 45 and electron-builder 25 → 26, with clipboard and encryption code updated for the new versions. Secrets saved by earlier versions still decrypt.
- **Changed:** releases are uploaded with GitHub's own CLI; pre-release versions are marked as pre-releases so auto-update skips them.
- **Changed:** builds run on Node 22 with the latest pinned GitHub Actions.

## [1.5.0] - 2026-11-21

- **New: Craft lab** (Economy → Craft lab). Mod pools from the game files (patch 3.30.0.4) for any base, item level and up to two influences, with tiers, roll ranges, required item level, spawn weights and share of rolls. Tick target mods and the lowest tier you'd accept for the chance per try and average cost of Chaos spam, essences that force a target, fossil combos, Alteration spam and Alt + Regal. Bench crafts covering a target are listed.
- **New:** "Work out the odds in the Craft lab" on the Crafting page loads that item with its mods as targets.

## [1.4.0] - 2026-11-21

- **New: Report a problem** (Settings or Ctrl+K). Describe what went wrong; the app adds its version, your system, status, settings and recent errors, shows you exactly what's included, and lets you copy it, save it or open a GitHub issue. POESESSID, sign-in tokens, user names and e-mail addresses are removed.
- **New:** the first error in a session offers a "Report it" button.
- **New:** a GitHub issue template.

## [1.3.0] - 2026-11-21

- **New:** splash screen while the app loads; every window and the taskbar use the app icon.
- **New:** hover any gear item for a game-style tooltip with item level, influences, implicits and explicit, crafted and fractured mods.
- **New:** icons on the section buttons, pages and card titles.
- **New:** compact mode for small screens and side monitors.
- **Improved:** phone layout of the web version: a header that tucks away while scrolling, one card per row, bigger buttons, a reachable search button.

## [1.2.0] - 2026-11-21

- **New:** first-run setup wizard (goal build, current character, Client.txt, overlay hotkey test).
- **New:** Settings page with a hotkey recorder, your GGG account, Discord and notifications, updates, backups, phone sync and the stream overlay.
- **New:** empty cards explain what's missing with a button that fixes it; every card has a ? explainer.
- **New:** undo for removed map log entries, cleared sessions, cheat sheets, price alerts, dismissed trade requests and a removed current character.

## [1.1.0] - 2026-11-21

- **New:** pages grouped into Home, Character, Play, Economy and Settings.
- **New:** Home page with character progress, what to do next, session stats, live status and quick actions.
- **New:** Ctrl+K (or /) searches every page, card, gear item and action.

## [1.0.1] - 2026-11-21

- **Fixed:** a price check opened only once when the same item was copied again.

## [1.0.0] - 2026-11-21

First public release of the Windows app, installed from GitHub with automatic updates.

- **Builds:** goal and current builds from Path of Building codes or pobb.in and pastebin links; progress toward the goal; shopping list; passive and atlas tree viewers.
- **Leveling:** a 10-act speed route with gem rewards, act splits from the game log and quest-gem reminders.
- **Mapping:** atlas strategy for your build, map mods to avoid, map completion, a pinnacle boss checklist and divination cards by map.
- **In game:** overlay, live game log, Ctrl+C price checks with an upgrade check, map checker, crafting helper, wiki lookup, trade whispers and cheat sheets.
- **Account:** live character sync, stash net worth, stash finds, currency trends, price alerts and a sales tracker.
- **Also:** notifications, Discord status, session recaps, backups, phone sync and an OBS stream overlay.

[1.10.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.10.0
[1.9.2]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.9.2
[1.9.1]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.9.1
[1.9.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.9.0
[1.8.1]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.8.1
[1.8.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.8.0
[1.7.1]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.7.1
[1.7.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.7.0
[1.6.1]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.6.1
[1.6.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.6.0
[1.5.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.5.0
[1.4.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.4.0
[1.3.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.3.0
[1.2.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.2.0
[1.1.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.1.0
[1.0.1]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.0.1
[1.0.0]: https://github.com/nickolusliquori/exile-companion/releases/tag/v1.0.0
