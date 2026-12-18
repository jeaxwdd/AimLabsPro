import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// singlefile: JS + CSS tek bir index.html icine gomulur.
// Boylece dosyaya cift tiklayarak (file://) tarayicida acilabilir.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  server: {
    port: 3000,
    open: false
  }
});
