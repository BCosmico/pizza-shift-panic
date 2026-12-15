import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'game-notices',
    generateBundle() {
      const files = [
        'LICENSE',
        'art/effects/fonts/OFL.txt',
        'node_modules/@babylonjs/core/NOTICE.md',
        'node_modules/@babylonjs/core/license.md',
        'node_modules/@babylonjs/loaders/license.md',
        'node_modules/babylonjs-gltf2interface/license.md',
      ];
      const source = files.map(file => readFileSync(file, 'utf8')).join('\n\n');
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source });
    },
  }],
});
