import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.luckylagoon.games',
  appName: 'Lucky Lagoon',
  webDir: 'dist',
  backgroundColor: '#0b1030',
  android: { allowMixedContent: false },
  plugins: {
    // White signs on the night sky, which goes right to the edges of the screen (index.html: viewport-fit=cover).
    SystemBars: { style: 'DARK', insetsHandling: 'native', initialViewportFitValueHint: 'cover' },
  },
};

export default config;
