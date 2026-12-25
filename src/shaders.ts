// Babylon fetches its shaders on demand, as separate files. A slow one left the scooter and rider out of the title
// screen, and a failed one (a dropped connection, or a deploy that replaced the files) left them out for good. Importing
// them here puts them in the main bundle, so they arrive with the game.
import '@babylonjs/core/Shaders/default.vertex.js';
import '@babylonjs/core/Shaders/default.fragment.js';
import '@babylonjs/core/Shaders/pbr.vertex.js';
import '@babylonjs/core/Shaders/pbr.fragment.js';
import '@babylonjs/core/Shaders/postprocess.vertex.js';
import '@babylonjs/core/Shaders/rgbdDecode.fragment.js';
