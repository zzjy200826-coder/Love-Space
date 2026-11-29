import type { CapacitorConfig } from "@capacitor/cli";
import { KeyboardResize, KeyboardStyle } from "@capacitor/keyboard";
import { Style as StatusBarStyle } from "@capacitor/status-bar";

const config: CapacitorConfig = {
  appId: "com.lovespace.app",
  appName: "Love Space",
  webDir: "dist",
  server: {
    androidScheme: "https"
  },
  plugins: {
    App: {
      disableBackButtonHandler: false
    },
    Keyboard: {
      resize: KeyboardResize.Body,
      style: KeyboardStyle.Dark,
      resizeOnFullScreen: true
    },
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: "#17101e",
      style: StatusBarStyle.Dark
    }
  }
};

export default config;
