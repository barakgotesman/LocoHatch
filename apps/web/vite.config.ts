import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The footer on the Settings screen shows the version from package.json, never a typed-in string.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
});
