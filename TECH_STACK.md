# Proposed tech stack

| Area | Choice | Why it fits the prototype |
| --- | --- | --- |
| Engine and language | Babylon.js (`@babylonjs/core`) with TypeScript | Use the engine for the scene, camera, materials, and low-poly geometry. Keep movement and stage rules in TypeScript. |
| Renderer and HUD | WebGL 2 and HTML/CSS | Render the 3D world in a canvas and keep the timer, results, and start controls at native browser resolution. |
| Art | Procedural Babylon.js meshes | Build the scooter, traffic, buildings, awnings, and signs from original geometry. Blender and glTF remain options for future stages. |
| Audio | Web Audio API, ZzFX and FFmpeg | [Render the score and cues offline](art/audio/README.md). Mix synchronized loops, engine pitch and tire scrub in the browser. |
| Build and hosting | Vite, npm, Git, and static HTTPS hosting | Commit the lockfile and serve the production `dist/` build from a link. The local single-player game needs only static files. |

## Gameplay implementation

- Run a custom bike controller at a fixed 60 Hz with interpolated rendering. Use simple collision shapes for walls, vehicles, and triggers. Expose acceleration, braking, steering versus speed, lateral grip, and collision recovery as editable values. Keep bike lean on the visual rig so it never tips the collider.
- Map keyboard events and analog Gamepad API input to the same actions. Unlock audio on the Play gesture, clear held inputs when focus is lost, and pause the simulation and delivery timer when the tab is hidden. Keep camera damping, look-ahead, and field of view independently tunable.
- Trigger crossing traffic as the player approaches and reset vehicle phase, timer, and bike state on each retry. Keep timer, collisions, and finish rules in a pure simulation that can run in Node.js.
- Share ramp locations and profiles between the simulation and renderer. Integrate the jump at the same fixed rate as the bike. Peak height controls the landing speed kick and the turbo time a landing adds, and obstacle checks use the rider’s height above the road.
- Generate each new stretch from its delivery number. Build and batch its geometry across frames during scoring, then render it beyond the existing connector in the same scene. Keep one chase camera and release the outgoing geometry once the rider clears the tunnel.
- Start the 3D canvas at 480 × 270 and scale it with CSS pixelated filtering. Preserve the aspect ratio and render the HTML HUD independently. Tune resolution against hazard readability. The renderer has no vertex jitter or dithering pass. The PS1 look comes from the [textures](art/ps1-look/README.md), and smoke and dust carry their dither pattern in the art.
- Report finish time, route choice, and hits on the results screen. Use deterministic inputs in simulation tests to compare route timings when handling changes.

## References

- [Babylon.js with Vite and TypeScript](https://doc.babylonjs.com/guidedLearning/usingVite/)
- [Babylon.js WebGL 2 support](https://doc.babylonjs.com/setup/support/webGL2/)
- [Vite production builds](https://vite.dev/guide/build)
