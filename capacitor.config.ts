import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.barya.ledger',
  appName: 'Barya',
  webDir: 'dist',
  server: {
    // Runs Android WebView in a secure HTTPS origin (required for Web Crypto Ed25519)
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#FAF7F2',
    allowMixedContent: false,
    captureInput: true,
    // Keep production Android WebView debugging disabled (Security Check #20)
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 900,
      launchAutoHide: true,
      backgroundColor: '#FAF7F2',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#FAF7F2',
      overlaysWebView: false,
    },
  },
};

export default config;
