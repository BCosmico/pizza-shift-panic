# Pizza Panic Shift

*Working title · 90s-style 3D arcade delivery game*

You’re on the dinner shift at a corner pizzeria when the neighborhood’s night market spills into the street. Thread a delivery scooter through traffic, duck down a service alley, and get a hot pie to a giant blinking rooftop sign before the clock runs out. The original hook is a delivery that ends with a precise stop: the faster you enter the final stretch, the better you have to judge your braking.

## Play locally

Use Node.js 24 LTS and a browser with WebGL 2. Run these commands from the project directory.

```sh
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and select **Start delivery**. Line up with the amber-edged ramps and stay on the throttle. Every landing triggers an automatic boost, with a stronger and longer burst for a higher peak. Close calls, slides, and smashed crates charge the manual boost. Green road strips give the scooter another burst of speed.

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Throttle | W or ↑ | RT |
| Steer | A/D or ←/→ | Left stick or D-pad |
| Brake | S or ↓ | LT |
| Boost | Space | X on an Xbox-style layout |
| Restart | R | Start |

On a phone, portrait mode expands the road vertically and puts the controls at the bottom. The scooter accelerates automatically. Hold either arrow to steer, hold **Brake** to slow down, and press **Boost** when the gauge is ready.

## Build and test

```sh
npm test
npx playwright install chromium firefox
npm run test:e2e
npm run build
npm run preview
```

The simulation tests exercise both routes, traffic timing, crate collisions, jump clearance, landing boost scaling, delivery recovery, and timeout. Playwright serves the production build and checks rendering, the keyboard, audio controls, and restart in Chromium and Firefox. It also tests the first jump and landing boost as part of a full delivery in Chromium.

## GitHub Pages

Play at [bcosmico.github.io/pizza-shift-panic](https://bcosmico.github.io/pizza-shift-panic/). The Pages workflow tests and builds changes pushed to `main`, then publishes `dist/`. Vite emits relative asset URLs for the repository subpath.

[GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## What makes a run work

- **A bike you want to ride twice.** Quick turn-in, speed-sensitive steering, hard braking, and a short, controllable slide give every corner a rhythm. The chase camera looks ahead into turns and steadies quickly after bumps.
- **Chaos you can read at speed.** Crossing traffic, parked taxis, barrels, and breakable crates are packed between seven ramps. Clear cues and repeatable timing give players a chance to dodge, smash, or jump the next obstacle.
- **A reason to take the risky line.** The main street gives you room to brake. The alley cuts distance but ends in a blind right with a clear warning sign and a visible exit once you commit. Clean cornering and clean deliveries drive repeat attempts.

## First stage · Market Mile

One rider, one scooter, one pizza, one customer. Start outside the shop and launch off the first ramp, choose the main street or the service alley, and reunite for a high jump into the final straight. Slow inside the marked gold zone to deliver automatically. Automated runs take about **28–29 seconds** with a **47-second** delivery clock.

1. Launch from a short countdown and hit the center ramp. Watch the air-height readout and feel the boost on touchdown.
2. Read the crossing van and choose a route at the market. The alley trades braking room for a taller jump and a faster exit.
3. Brake into the delivery zone. If you cross it at speed, roll on to reset to the approach and try braking again while time remains.
4. See delivery time, hits, and a medal. A single input restarts from the countdown. On timeout, show the result and offer the same restart.

Light hits scrub speed. After overshooting the delivery zone, keep rolling to return to the approach with a four-second penalty. The bike follows the road’s bends while the rider controls lane position, braking, and boost.

## Controls and presentation

Braking and steering together at speed initiates a slide. Release the brake to restore grip. Building boost through a slide gives riders a way to turn controlled braking into an advantage on the next straight.

Build the stage with chunky geometry, flat lighting, high-contrast road markings, low-resolution textures, and a few bright shop signs. Keep the timer and route cues crisp. Use engine pitch, tire scrub, a crossing cue, and a delivery bell before investing in music or elaborate effects.

The first slice is a single-player browser game with keyboard, gamepad, and touch controls. Additional stages, vehicles, campaign progression, multiplayer, and advanced retro shaders are deferred. Stage layout, characters, signage, and audio are original.

- [Proposed tech stack](TECH_STACK.md)
- [Pending tasks and playtest targets](TASKS.md)
