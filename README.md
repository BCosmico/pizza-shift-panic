# Turbo Slice

*90s-style 3D arcade delivery game*

You’re on the dinner shift at a corner pizzeria when the neighborhood’s night market spills into the street. Thread a delivery scooter through traffic, duck down a service alley, and line up with the gold delivery bay before the clock runs out. Each delivery sends you into another generated street with a fresh clock.

## Play locally

Use Node.js 24 LTS and a browser with WebGL 2. Run these commands from the project directory.

```sh
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and select **Deliver**. Line up with the amber-edged ramps and steer through the traffic. Pass close to traffic and the turbo fires at once. Close calls, smashed crates, cleared events, landings and checkered Oven Rush pads all add time to it, and higher landings add more. The mint ring around the speed dial shows how long it will last. Fill the ring to light **Super Turbo**: blue flames and 202 km/h until it runs out. A wipeout takes it all away.

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Steer | A/D or ←/→ | Left stick or D-pad |
| Restart | R | Start |
| Switch graphics | G | — |

The main menu shows your courier waiting outside the pizzeria, drawn live with the paint, helmet, box and jacket you have equipped. The gear icon at the top right opens **Settings**, with Graphics, Controls, Feedback and the version.

Preview two graphics modes in Settings. **Retro** keeps the original chunky pixels and CRT scanlines and can help on slower devices. **Sharp** (default) removes the scanlines and matches the game area in physical display pixels, preserving its aspect ratio up to 1920 × 1080 in landscape or 1080 × 1920 in portrait. The game remembers your choice when browser storage is available.

On high-density touchscreens, Sharp reduces the rendering resolution to one pixel per CSS pixel after two consecutive two-second windows below 28 FPS. Switching modes or reloading resets this temporary limit. Retro remains available manually.

Settings lists the keyboard, gamepad, and touch controls. Selecting **Deliver** enters fullscreen where the browser supports it. Otherwise the game fills the browser viewport. The on-screen steering arrows sit along the bottom of the road view. During a delivery, tap **Sharp** or **Retro** next to **Restart** and **Sound** or press **G** to switch graphics while the clock keeps running.

The scooter accelerates on its own. On every device, hold either arrow to steer — the keyboard, the on-screen buttons, and a gamepad all work the same way. Acceleration, boost, and delivery braking are automatic.

## Pizza on Fire

Link close calls, crate smashes, scored landings and freight or mega-event clears less than four seconds apart. Each action refills the meter under the score. A rooftop landing or collapse escape counts once. Clearing a truck builds the chain even though the clear itself pays zero.

Close calls are not only for traffic. Skim a falling container, the wrecking ball, a freight gate, cargo, a market awning or the tour bus without touching it and it counts too. So does riding the edge of a Street Collapse hole. Pass close to the planter in front of a bay and its turbo comes with you into the next delivery.

| Chain | Action points | Extra at the gold bay |
| --- | --- | --- |
| 0–1 | ×1 | 0 |
| 2–3 | ×1.5 | 50 |
| 4–5 | ×2 | 100 |
| 6–7 | ×3 | 200 |
| 8–9 | ×4 | 300 |
| 10+ · Pizza Inferno | ×5 | 400 |

The action that reaches a tier gets its multiplier immediately. Reach the bay while the meter is live to collect the extra points. A wipeout, fall, missed bay or timeout breaks the chain. Pausing freezes it. Each delivery starts fresh. Pads, pizza catches, tips and the regular delivery and time awards keep their usual values.

## Records, tips and achievements

The first countdown lasts 2.5 seconds. In ordinary shifts, Play Again, Restart, R and gamepad Start give you a fresh route after a 0.8-second countdown. Open Personal bests, Tip breakdown or Achievements on the results screen for details.

Each delivery earns 50 tips, plus 15 if you used the alley. The first rooftop landing per course pays 15. A truck, flood or helicopter clearance or a collapse escape pays 15, with 25 instead for a perfect escape. Close calls pay 5. Each of the 17 achievements awards 25 once. Tips are banked as you earn them, including before a manual restart. The Garage offers eight scooter paints from 250 to 10,000 tips, two helmets (350 or 900 tips) and two delivery boxes (500 or 1,200 tips). Select a category and preview with the arrows. Buy & Equip saves a choice. Back cancels the preview. Switch owned items for free. Cosmetics never change handling or scoring.

### Courier tickets

Three goals are always open. Tap the rank strip on the main menu to see them. Finish them in any order, in ordinary shifts or the Daily run. They have no timer. A ticket "in a shift" starts from zero each shift, and one "in total" keeps its progress. Each finished ticket pays 30 tips. Finishing all three raises your courier rank, pays 100 more and unlocks an item at once. The next three start counting with your next shift.

| Rank | Tickets | Unlock |
| --- | --- | --- |
| 1 | Deliver 1 pizza · 3 close calls in a shift · 3 jumps in a shift | Flame jacket print |
| 2 | Beat 2 mega events in total · Reach ×2 fire · 15 close calls in total | Lightning bolt jacket print |
| 3 | Deliver 3 pizzas in total · 15 jumps in total · Beat 5 mega events in total | Hot Streak helmet |
| 4 | One delivery without a crash · Reach ×3 fire · Complete 1 special order | Crown jacket print |
| 5 | Deliver 3 pizzas in a shift · Score 6,000 in a shift · Collect 5 slices in total | Riviera scooter paint |

You can skip one ticket per rank from the main menu. A skipped ticket pays no tips of its own, but the rank bonus and the unlock still count. Ranks start at 0 for everyone, so earlier play is not counted. Jacket prints are in the garage's **Jacket** tab and replace the pizza slice on the rider's back.

From delivery two, look for an optional order on the connector. Deliver without a wipeout (+15), take Market Alley (+10 on top of the usual 15), finish with at least five seconds left (+20), spend three seconds airborne (+20), make four close calls (+25) or smash six individual crates (+25). Only goals demonstrated on a simulated route are offered. Some courses have no offer. A missed bay keeps progress, but the order only pays on delivery. Orders and daily medals can both pay. Doubling shift tips includes both.

At timeout the game gives you one title based on this shift. For example, three deliveries without a wipeout earn Flawless Courier. Titles are just for fun and never change your balance.

Choose **Daily run** for a route that is the same for everyone that day, with three medals to earn in one attempt. Each medal pays once per UTC day.

| Medal | Goal | Tips |
| --- | --- | ---: |
| Bronze | Deliver 1 pizza | 50 |
| Silver | Deliver 3 pizzas, crashes allowed | 150 |
| Gold | Deliver 5 pizzas without a crash | 500 |

A day with any medal also stamps your card. Seven stamps, from any seven days, unlock the Extra Cheese helmet, which cannot be bought. Missing a day costs nothing, and days you already played before medals existed count too.

A crash rules out gold for that attempt only, and retries are unlimited. Daily retries keep the original route and date across midnight. Return to the main menu for a new challenge. The seed is unsigned 32-bit FNV-1a over the ASCII string `v1-YYYY-MM-DD` using the UTC calendar date. The prefix identifies the challenge rules.

Use Tab and Enter or the D-pad and A to navigate. In the garage use left and right to preview and up and down to focus buttons. Escape or gamepad B returns to the menu. The first delivery includes steering, mega event and bay hints. New records trigger a short chime and a banner, with the final bests listed after timeout.

Records track peak score before crash deductions, consecutive deliveries, highest landed jump, longest ride and fastest delivery, plus lifetime pizzas and perfect escapes. Ride time includes connectors and excludes countdowns, pauses, tallies and penalty seconds. Delivery time includes penalties. Times compare at hundredths of a second and ties keep the existing record.

Progress saves in this browser on this site. Clearing site data removes it. If storage is unavailable, you can still earn rewards during the current page session.

See [LICENSE](LICENSE) for permissions and [audio credits](art/audio/README.md#sources-and-rights) for source details.

## Districts and freight

Each delivery takes you through one of four districts, chosen at random from the shift seed and never the same twice in a row: Downtown, Port Electric with container stacks, low warehouses and orange cranes, the Neon Night Market with striped stall awnings, lanterns and steaming food carts, or Beach Boulevard between seafront hotels and the sand. Every delivery also opens with one randomly chosen mega event (see below), never the same one twice in a row. From delivery two, look for a second warning at 350 m. Follow the mint lane through the district's freight obstacle.

- **Closing gates** Downtown. Line up down the middle before the gates close at 420 m.
- **Cargo drop** in Port Electric. Steer away from the descending container to the marked side.
- **Stall squeeze** in the Neon Night Market. Two awnings fold down from opposite sides at 410 and 434 m. The HUD names the open side first (`SQUEEZE · LEFT THEN RIGHT` or the mirror). Slalom from one side to the other between them.
- **Tour bus pull-out** on Beach Boulevard. A long open-top tour bus signals and pulls out of a hotel bay, settling angled across one half of the road. The HUD reads `BUS PULLING OUT · KEEP LEFT` or the mirror. Pass on the open side.
- The market alley, when present, stays open as a bypass. Clearing any freight obstacle earns 300 points. A hit costs the usual two seconds and you keep steering.

The Neon Night Market also has its own obstacles. Runaway food carts ring a handbell and roll from curb to curb at the top of a downhill grade. Hold your line and it passes just ahead. Lean into its path for a close call, but steer too far toward the side it is rolling to and you hit it. A full jump clears it. Stall fronts narrow the road by 1.5 m on each side along some stretches, marked by a bright painted curb.

Beach Boulevard has its own obstacles too. Beach balls bounce across the road; watch the shadow. A low ball knocks you about 1.5 m sideways and ends your Pizza on Fire streak, but it is not a wipeout and costs no time. Ride under a high one for a close call. Sand blown onto the road slows the scooter to about 80% while you are in it, and there is always a clean line around it.

## Mega events

Each delivery begins with one mega event, drawn from the shift seed and never repeated back to back. A retry replays the same event.

- **Oncoming truck.** Follow the cyan markings to the small jump ramp.
- **Street Collapse.** Cross two failing lanes, then take the cyan ramp past the falling bus. Escaping earns 250 points, or 500 for a perfect escape.
- **Flash Flood.** Manhole geysers burst and a wall of water carries cars, dumpsters and market stalls down the street. Steer onto the construction scaffold and ride it above the flood. Staying dry earns 300 points. Touching the water is a wipeout and slows you to a crawl.
- **Helicopter Disaster.** A helicopter carries a shipping container down the street and drops it three times. Watch for the glowing red zone and follow its arrows into the opposite lane. Dodging all three earns 300 points. A hit costs a wipeout, and the container finally crashes behind you.
- **Bridge Opening.** Line up with the rising cyan leaf and steer onto the steel landing deck across the canal. A clean landing adds 300 base points to your jump award. Missing the deck costs two seconds.
- **Runaway Train.** A locomotive runs alongside, then its rails cut across the street. Take the loading ramp on the far side and jump the flat wagon. Landing it adds 300 points. Hitting the gate or a wagon costs two seconds.
- **Wrecking Ball.** A crane beside the road hauls its ball back, smashes a breakaway facade, then swings it across the street. Follow the arrows out of the glowing red zone into the opposite lane and pass behind it. Clearing both passes adds 300 points. Touching the ball costs two seconds.
- **Cloud Hop.** A ramp across the whole road throws you high above the street, and clouds puff into being ahead. Steer from one to the next as each bounces you on. Every cloud is worth 50 points, and landing them all adds 300. Missing one drops you to the road and costs two seconds.
- **Slice Trail.** On a little under half of deliveries a SLICE RAMP scatters five pizza slices down the road. Each one you ride through pays 2 tips and 50 points; all five pay 10 more tips and 200 points. A missed slice costs nothing, and the trail takes nothing away from the course.

**v0.51.0** gives every rider a new look. All twelve have new heads, hair and bodies, and their faces now change: a smirk on the road, a big grin when you deliver and wide-eyed shock when you crash. Hats and outfits still fit everyone. Roads, clocks, scores and saves do not change. [Riders](art/courier/rework/cast.jpg), [delivery](art/courier/rework/delivery.mp4), [crash](art/courier/rework/crash.mp4).

**v0.50.1** brings the camera in close when you deliver. It swings round to the front of the scooter while your courier cheers, with the happy customer in view. On an upright phone you see the customer catch the pizza first, then the camera moves in on the courier. Reduced motion holds one still shot. Roads, clocks, scores and saves do not change. [Desktop](art/delivery/close-up/landscape.mp4), [phone](art/delivery/close-up/portrait.mp4).

**v0.50.0** fills the garage and adds Mystery Boxes. Pick one of several riders, then mix outfits, hats, pizza boxes, flames and scooter patterns. Outfits never change your hat. Now and then a glowing purple box waits on the road. Grab it and it is yours whatever happens next, even if you crash, run out of time or close the game. It opens after the shift with an item for the garage, or tips once you have them all. Boxes are never sold, and the garage shows the odds. The Daily run has none. Roads and clocks do not change, and your save carries over. [Riders](art/rider-concepts/riders-in-game.mp4), [scooters](art/rider-concepts/scooters-in-game.mp4), [Mystery Box](art/rider-concepts/mystery-box-in-game.mp4)

**v0.49.0** makes every close call one you choose. Ride the edge of a Street Collapse hole and it counts. The planter in front of some bays now adds turbo too, which comes with you into the next delivery. Jumping the truck or the train still pays for the clear and the landing, but is no longer a close call, so Super Turbo is a little harder to light. Roads, clocks and saves do not change. [Skimming a hole](art/turbo/footage/hole.mp4)

**v0.48.0** keeps your turbo through a delivery. The moment the delivery animation ends, the rider pops a quick wheelie and leaves at the speed they braked from. Leftover turbo waits through the tunnel and only starts to drain when the next course and its clock begin. Without turbo you now leave the bay at full riding speed. Wipeouts and missed bays still take your turbo away. Strong riders will get more deliveries out of a shift. Roads, clocks and saves do not change. [Keeping Super Turbo](art/turbo/footage/keep-super.mp4)

**v0.47.1** fixes the title screen sometimes opening without the scooter and its rider. The big button now reads LOADING and fills up while the game loads, then becomes DELIVER once everything is ready. If something can't be downloaded, a Try again button appears. Roads, clocks, scores and saves do not change.

**v0.47.0** gives every turbo the same speed, 173 km/h, so bigger risks now earn more time instead of more speed. Fill the ring around the dial to light the new **Super Turbo**: 202 km/h with blue flames, stronger speed lines and its own sound. Normal riding is a little faster at 120 km/h, and the ramp in Market Alley is a little lower. Strong riders will get more deliveries out of a shift. The clock and saves do not change. [Super Turbo](art/turbo/footage/super.mp4)

**v0.46.1** repaints the three jackets you earn (flame, bolt and crown) and the pizza that fills up as you collect slices. The slice ramp now shows that whole pizza, so it's easy to tell from the pizza ramp.

**v0.46.0** repaints the whole game in a clean 90s PlayStation style: brick walls, curtained windows and lit shopfronts, a new pizza, shaded vehicles and containers, and new faces, clothes and helmets. Lawns and fences now fill the empty ground behind the houses. The events have new planks, water and round clouds, and flames, smoke, sand and coins are new too. The floating SLICE RAMP sign is gone, so the slice ramp looks like the others. On very short screens the Garage button no longer slips off the menu in the last hour before a new daily run. Roads, clocks, scores and saves do not change. [Districts](art/ps1-look/final/districts.mp4) · [Events 1](art/ps1-look/final/events-1.mp4) · [Events 2](art/ps1-look/final/events-2.mp4)

**v0.45.0** pays close calls for event obstacles too. Skim a falling container, the wrecking ball, a freight gate, cargo, a market awning or the tour bus and you get the points, tips and turbo that traffic gives. Every clean jump over the oncoming truck or the runaway train counts as well, with its turbo added when you land. Scores run a little higher. Roads, clocks and saves do not change. [Container](art/turbo/footage/container.mp4) · [Wrecking ball](art/turbo/footage/ball.mp4) · [Cargo](art/turbo/footage/freight.mp4) · [Truck](art/turbo/footage/truck.mp4)

**v0.44.1** polishes the menu and HUD. The scooter, trophy, helmet, medal, stamp, sound and settings icons are now glossy 90s-style renders, the neon sign is made of bent tubes, and **Deliver**, **Play again**, Tips and the Pizza on Fire chain use the lettering of the big messages. Small text is easier to read, and the shift title above "Time's up!" is gone. Gameplay is unchanged.

**v0.44.0** turns the main menu into a title screen. Your courier waits on the scooter outside a neon pizzeria at night, wearing whatever you have equipped, and the camera pushes in when you hit **Deliver**. The Daily run is now a paper ticket with its medals, stamps and the time to the next route, the ticket goals fold into one rank strip, and sound and settings sit at the top right.

**v0.43.1** tidies the shift results. Each ticket finished in the shift now shows the tips it paid, and a new courier rank shows its bonus beside the name. The separate bonus box is gone, and achievement and medal tips are listed under Tips earned. Tip amounts, routes and scores are unchanged.

**v0.43.0** makes every close call fire the turbo at once. Close calls, smashed crates, cleared events, landings and boost pads now add time to a running turbo, so a run of risks keeps it lit. A wipeout takes it all away. Sparks fly from the side you skimmed, the flame grows as time stacks, and a ring around the speed dial shows how long is left. Rides are faster, so scores, traffic timing and some order offers change. Top speed and saves do not. [First close call](art/turbo/footage/first.mp4) · [Chain](art/turbo/footage/chain.mp4) · [Running out](art/turbo/footage/runout.mp4) · [Wipeout](art/turbo/footage/wipeout.mp4) · [With Pizza on Fire](art/turbo/footage/fire.mp4)

**v0.42.0** opens each shift with a camera move: a swoop past the front wheel, a pizza box slammed onto the rack, a dive from above the street, or three hard cuts on the count. Retries get one quick move. The scooter now kicks off the line at GO. Steer or tap to skip to the riding view. Countdown lengths, routes, collisions and scores are unchanged, and reduced motion keeps the still view. [Swoop](art/countdown-camera/footage/swoop.mp4) · [Slam](art/countdown-camera/footage/slam.mp4) · [Crane](art/countdown-camera/footage/crane.mp4) · [Cuts](art/countdown-camera/footage/cuts.mp4) · [Retry](art/countdown-camera/footage/retry.mp4)

**v0.41.1** fixes the garage opened from the results. It now shows the scooter parked at the start of the next course, so a shift that ends mid-air or falling into a gap no longer hides the rider. Play Again starts that same course. Routes, collisions and scores are unchanged.

**v0.41.0** adds bronze, silver and gold medals to the Daily run, worth 50, 150 and 500 tips. Any medal stamps the day on a card, and seven stamps from any days unlock the Extra Cheese helmet. Daily runs you already played count. The garage opened from the results now shows the helmet instead of the rider's chest. Routes, collisions and course scores are unchanged, and existing saves carry over. [Medal](art/daily-medals/footage/medal.mp4) · [Seventh stamp](art/daily-medals/footage/seventh-stamp.mp4)

**v0.40.0** adds [courier tickets](#courier-tickets): three goals that carry over between shifts and five courier ranks. The ranks unlock three jacket prints, the Hot Streak helmet and the Riviera paint. Routes, collisions and course scores are unchanged, and existing saves keep their tips, items, records and daily history. [Rank-up](art/courier-tickets/footage/rank-up.mp4) · [Full outfit](art/courier-tickets/footage/full.mp4)

**v0.39.2** replaces the thin outline in Helicopter Disaster and Wrecking Ball with a glowing red danger zone. Its walls show from far away, its arrows flow to the safe side, and it follows bends and hills in the road. Routes, collisions and scores are unchanged. [Helicopter](art/mega-events/danger-zone-helicopter.mp4) · [Wrecking Ball](art/mega-events/danger-zone-wrecking-ball.mp4)

**v0.39.0** adds the Slice Trail bonus ramp. Courses are otherwise unchanged, so shift seeds and daily routes keep their layouts. **v0.39.1** moves the first slice farther from the landing and celebrates a full set on the slice counter instead of over the road.

**v0.38.0** adds Cloud Hop to the rotation. The eight-event pool changes the opening sequence for some existing shift seeds, including daily routes. Retries within this build repeat the same route, and saved records and daily rewards carry forward. [Cloud hops](art/cloud-hop/clear-landscape.mp4) · [A miss](art/cloud-hop/miss.mp4)

**v0.37.1** pays the usual 15-tip clean escape bonus for beating Wrecking Ball and Runaway Train. Both had been left out. Routes, scores and saved profiles are unchanged.

**v0.37.0** adds Runaway Train to the rotation. The seven-event pool changes the opening sequence for some existing shift seeds, including daily routes. Retries within this build repeat the same route, and saved records and daily rewards carry forward. [Train jump](art/runaway-train/runaway-train-jump.mp4) · [Gate hit](art/runaway-train/runaway-train-gate-hit.mp4)

**v0.34.0** adds Wrecking Ball to the rotation. The six-event pool changes the opening sequence for some existing shift seeds, including daily routes. Retries within this build repeat the same route, and saved records and daily rewards carry forward. [Wrecking Ball clear](art/wrecking-ball/footage/final-clear.mp4) · [Wrecking Ball hit](art/wrecking-ball/footage/final-hit.mp4)

**v0.32.0** adds Bridge Opening to the rotation. The five-event pool changes the opening sequence for some existing shift seeds, including daily routes. Retries within this build repeat the same route, and saved records and daily rewards carry forward. [Bridge crossing](art/mega-events/bridge-clear.mp4) · [Canal splash](art/mega-events/bridge-splash.mp4)

Wipeouts cost the usual two seconds. The route hint and cue text name the safe side or the scaffold.

## Feedback

Settings and the results screen have a **Feedback** link that opens a prefilled GitHub issue on this repository in a new tab, with the game version (and, from results, the shift seed and delivery). Issues are public and need a GitHub account. The game itself sends nothing.

## Local playtest report

After a shift, choose **Main menu → Records → Save session report** to download JSON for the current page visit. The game keeps this report in memory only. Reloading clears it. No report is sent to a server. Downloaded copies remain on the device until deleted. The persistent gameplay profile is separate.

The report includes the build, controls, route seeds and variants, encounter outcomes, wipeouts, missed bays, shortcuts, unlocks, retries, visible riding time and frame statistics. Slow frames exceed 34 ms. Frame buckets cover the openings, freight, connectors and remaining district sections. Exclude reports marked `test` and other developer sessions from human playtests. No player identifier or cross-day tracking is included. This voluntary sample cannot establish visitor conversion or retention. Review portal rules and privacy requirements before adding any remote collection.

## Build and test

```sh
npm test
npx playwright install chromium firefox
npm run test:e2e
npm run build
npm run preview
```

The simulation tests exercise both routes, traffic timing, crate collisions, jump clearance, landing boost scaling, delivery recovery, and timeout. Playwright serves the production build and checks rendering, the keyboard, audio controls, and restart in Chromium and Firefox. Event tests cover the seeded no-repeat rotation, the flood scaffold and water, and the helicopter swings. It also tests the first jump and landing boost as part of a full delivery in Chromium. The full-delivery test also checks that preloaded freight stays hidden in the connector until its encounter is in range.

The Playwright config runs one worker by default. Parallel workers slow software WebGL enough to miss the short waits, so the suite is not reliable with more. To experiment with parallel runs, pass `--workers=<n>` explicitly.

## GitHub Pages

Play at [bcosmico.github.io/pizza-shift-panic](https://bcosmico.github.io/pizza-shift-panic/). The Pages workflow tests and builds changes pushed to `main`, then publishes `dist/`. Vite emits relative asset URLs for the repository subpath.

[GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Releases

**v0.26.2** brings coins back while you ride. Three coins fly straight from the pizza pack to Tips for close calls, rooftop shortcuts and clean escapes. The counter updates immediately. Only a stopped delivery gets the full coin burst.

**v0.26.1** keeps the road clear when you earn tips. Close calls, rooftop shortcuts and clean escapes share a small gold number beside Tips. Quick gains add together and fade 0.6 seconds after the last one. The coin shower waits until the scooter stops at the delivery pad. Achievement and daily bonuses count immediately and get their own highlight on the results screen.

**v0.26.0** extends the gold delivery pad to 46 metres. Steer into it or land on it and the scooter brakes automatically. If you overshoot, the warning gives you a moment before the six-second penalty. The [customer catches the pizza](art/delivery/after/pose-arms-up-seed6-d1-landscape.mp4) as the rider celebrates. The tips plate below the score shows this shift's earnings. To finish counting the bonus early, release the steering control and press again after the catch. Steering resumes after the 2.8-second celebration.

**v0.22.1** keeps the green delivery lights moving throughout the [score tally](art/delivery-zone/delivery.mp4). Checkered ramps now have a single long arrow, while dash pads have two chevrons. Follow the teal markings through [Market Alley](art/dash-pads/alley.mp4) to hit the first pad just before the ramp and the second on landing. Start merging left as you come down.

**v0.22.0** adds [Oven Rush dash pads](art/dash-pads/ovenride.mp4) with a moving orange and pink wave and a flash on contact. Look for the floating pizza slice over the [delivery bay](art/delivery-zone/delivery.mp4). Gold bands rise around the target, then turn green and lower when you score. Reduced motion keeps the markers still. Boost timing, scoring and automatic braking are unchanged.

**v0.21.2** reworks the Helicopter Disaster into drops: the container hangs above a lane and falls straight down onto it, then is dragged into the roadside. Ride the lane without the container overhead. The warning now reads *CONTAINER DROP!* and the achievement is renamed *Heads Up*.

**v0.21.1** makes the Helicopter Disaster readable without the text: the container now hangs over the lane it is about to strike, so the open lane is the safe one. It no longer waits over the safe lane until just before the swing.

**v0.21.0** adds two mega events and random event selection. **Flash Flood** sends a wall of water down the street. Ride the scaffold above it. **Helicopter Disaster** swings a shipping container across the road like a wrecking ball. Dodge all three swings. Every delivery now draws one of four events at random from the shift seed and never repeats the previous one. New rotor chop, rushing water and clang sounds, new HUD callouts, two achievements (*High and Dry* and *Wrecking Ball Dodger*) and tip payouts for both clears. [Audio notes](art/audio/README.md)

**v0.18.2** lowers the crossing car warning by 6 dB and softens the short honk during a collision. The truck warning keeps its previous volume.

**v0.18.1** brings *Market* to the menu and results, with *Redline* playing throughout the shift. Listen for two short honks from crossing cars, a lower sustained blast from the oncoming truck and tire squeal on hard turns. [Audio workflow and recording credits](art/audio/README.md#freesound-workflow)

**v0.18.0** adds *Hot on the Corner*, an original arcade soundtrack. Interact with the title screen to hear the theme. The groove continues between deliveries and extra percussion kicks in with five seconds left. Listen for new traffic warnings, a revving scooter, tire scrub and a delivery bell. [Audio workflow and editable score](art/audio/README.md)

**v0.17.0** adds [Street Collapse](art/street-collapse/street-collapse.mp4) on even deliveries. Watch for spreading cracks and dust, steer across two failing lanes, then follow the cyan arrows to jump past a falling bus. Earn 250 points for escaping or 500 for a clean run.

**v0.16.2** adds a graphics button and a G shortcut to switch between Sharp and Retro during a delivery.

**v0.16.1** removes CRT scanlines from Sharp and keeps them in Retro.

**v0.16.0** adds a live preview of Retro and Sharp graphics on the start screen. Sharp adapts to your display up to 1080p.

**v0.11.0** assembles every delivery from independently drawn road sections. Uphill Switchback, Market Alley Shortcut, Pizza Ramp Fork, Twin Van Crossing, Rooftop Chain, and Downhill Bay Jump come from Market Mile. They can now appear in the same delivery as Underpass, Roadworks, Drainage Dip, or Delivery Court.

**v0.10.3** gives Market Mile, three original street layouts, and four featured routes equal odds on every delivery, including the first. The oncoming truck is scheduled separately on odd-numbered deliveries.

**v0.10.2** removes Promenade Chicanes and randomly picks one of the four remaining road sections for every delivery after Market Mile. A section can appear twice in a row.

**v0.10.1** puts two new road sections immediately after Market Mile for playtesting.

- **Split-Level Underpass** splits the street into a low route around bridge supports and a raised route with a drop and landing boost.
- **Promenade Chicanes** sends riders around three alternating planters and onto a boost strip at the exit.

**v0.10.0** adds three road sections that rotate after Market Mile, one per delivery.

- **Roadworks Crossover** sends riders left and then right through cone-lined barricades. Flashing arrow boards point to the open lane.
- **Drainage Dip** offers a street line through the channel or a shoulder ramp that earns a landing boost.
- **Delivery Court** widens the final approach into a paved plaza. Pick a side around the planter island, then line up with the gold bay.

**v0.9.1** brings the truck hits closer to the rider. Parked cars tumble through fireballs and debris, and the truck throws sparks as it scrapes building fronts.

**v0.9.0** adds an oncoming truck that wrecks three parked cars on odd-numbered deliveries. Follow the cyan markings to the small jump ramp, which changes position on each attempt.

**v0.8.2** fades out the on-screen arrows when you use a keyboard or gamepad and brings them back when you touch the screen.

**v0.8.1** moves Restart next to Sound, leaving the bottom row for steering.

**v0.8.0** adds fullscreen play, a controls guide on the start screen, and on-screen steering and restart buttons along the bottom of the game.

**v0.5.1** anchors the scooter beam to the headlamp and adjusts the road glow as the bike pitches through jumps.

**v0.5.0** adds warm streetlight pools and PSX-style headlight beams for the scooter, taxis, and vans on night courses.

**v0.4.2** softens falling snow and adds gusts that move flakes together.

**v0.4.1** gives snow more natural drift and makes rain and snow pass the camera faster as the scooter speeds up.

**v0.4.0** shuffles the conditions for successive deliveries.

**v0.3.0** adds dawn, dusk, rain, and snow to the course cycle.

**v0.2.0** adds day and night courses. The sky, fog, and lighting fade through twilight during the delivery tally.

While the game is at `0.x`, minor releases add player-facing features and patch releases cover fixes and polish. See [AGENTS.md](AGENTS.md#versioning) for the release steps.

## What makes a run work

- **A bike you want to ride twice.** Quick turn-in and speed-sensitive steering give every corner a rhythm. The chase camera looks ahead into turns and steadies quickly after bumps.
- **Chaos you can read at speed.** Pedestrians at marked crosswalks, crossing traffic, parked taxis, barrels, and breakable crates are packed between seven ramps. Crosswalk cues give you time to steer or clear pedestrians with a jump.
- **A reason to take the risky line.** The main street gives you a wide, forgiving line. The alley cuts distance but ends in a blind right with a clear warning sign and a visible exit once you commit. Clean cornering and clean deliveries drive repeat attempts.

## Courses and deliveries

Start outside the shop, then read the road as each section comes into view. Each shift starts with **32 seconds** on the clock. Each delivery takes a second off the next course’s starting clock until it reaches **29 seconds**. Wipeouts cost **2 seconds** and slow the scooter. Missing the gold bay costs **6 seconds** and sends you back for another approach if time remains.

1. Launch from a short countdown and hit the center ramp. Watch the air-height readout and feel the boost on touchdown.
2. Read the traffic and choose a line. When the Market Alley Shortcut appears, the alley trades a wide line for a taller jump and a faster exit.
3. Steer between the gold lines into the delivery bay. It alternates sides on successive stretches. The scooter brakes automatically in the bay and the score tally adds 500 delivery points plus 25 points per whole second left.
4. Ride through the connector into the next course. Each delivery draws a variant for each section of the route. Variants can repeat and the score carries over.

The first delivery can start in daylight, dusk, night, dawn, rain, or snow. Each condition appears once per shuffle, and consecutive courses always have different conditions. Conditions blend during the delivery tally. Rain and snow change the sky and visibility while the scooter handles the same way. The browser's reduced-motion preference hides moving precipitation.

### Course data

The [game syntax guide](GAME_SYNTAX.md) lists all variant IDs and explains how to work with course data.

| What the player sees | Repo terminology |
| --- | --- |
| A route assembled per delivery | `makeCourse(section, seed)` draws `Course.sections.opening`, `approach`, `market`, `junction`, `crossing`, `late`, and `finish` from `sectionVariants`. The zero-based `section` is the delivery number minus one. |
| Bridge piers, roadworks, the channel, and the plaza | `Course.features` holds the `RoadFeature` data for the selected approach and finish. |
| Street Collapse | When `Course.event` is `collapse`, follow the safe side twice, then take the cyan ramp past the falling bus. A successful jump earns 250 points, doubled for a clean escape, plus the usual landing boost. A fall costs a wipeout and returns you to solid pavement beyond that break. |
| Oncoming truck | `Course.truck` holds the truck event when `Course.event` is `truck`. |
| Flash Flood | `Course.flood` holds the geysers, surge point, scaffold, water span and debris when `Course.event` is `flood`. |
| Helicopter Disaster | `Course.helicopter` holds the swings, container size, wreck targets and crash point when `Course.event` is `helicopter`. |
| Traffic, pedestrians, ramps, boost strips, and alternate lines | `Course.hazards`, `ramps`, `pads`, `rampForks`, `rooftop`, and `jumps` describe the course contents. `deliveryOffset` sets the bay side. |
| Sky, lighting, rain, and snow | `conditions` in [src/atmosphere.ts](src/atmosphere.ts) controls the weather and time of day. |

Crashes scrub speed and send the rider, wheels, and pizza flying. The scooter snaps back together quickly, and you can keep steering through the wipeout. Missing the bay costs six seconds and sends you back to the approach.

## Controls and presentation

Steering is the only control. Lean into the bends, thread the gaps, and let the automatic throttle carry you through the shift.

Build the stage with chunky geometry, high-contrast road markings and clean low-resolution textures shaded like pre-rendered 1990s console art. Keep walls and road quiet so hazards and signs stand out. The full style is in [Art direction](art/README.md#art-direction). Keep the timer and route cues crisp. Lower the music during warnings and delivery jingles so players can hear them over the scooter.

The first slice is a single-player browser game with keyboard, gamepad, and touch controls. The generated stretches rotate between four districts. Vehicles, campaign progression, multiplayer, and advanced retro shaders are deferred.

- [Proposed tech stack](TECH_STACK.md)
