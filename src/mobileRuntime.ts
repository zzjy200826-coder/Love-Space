import { App as CapacitorApp } from "@capacitor/app";
import { Camera, CameraDirection, MediaTypeSelection, type MediaResult } from "@capacitor/camera";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { Filesystem } from "@capacitor/filesystem";
import { Keyboard, KeyboardResize, KeyboardStyle } from "@capacitor/keyboard";
import { StatusBar, Style as StatusBarStyle } from "@capacitor/status-bar";

const KEYBOARD_HEIGHT_VAR = "--keyboard-height";

export type NativeImageAsset = {
  dataUrl: string;
  name: string;
  mimeType: string;
};

export const isNativeApp = () => Capacitor.isNativePlatform();

export const markNativeDocument = () => {
  if (typeof document === "undefined") {
    return;
  }
  const platform = Capacitor.getPlatform();
  document.documentElement.dataset.platform = platform;
  if (isNativeApp()) {
    document.documentElement.classList.add("is-native-app", `is-native-${platform}`);
  }
};

const ignoreNativeError = async (work: Promise<unknown>) => {
  try {
    await work;
  } catch {
    // Native APIs are platform-dependent; unsupported calls should never block the Web UI.
  }
};

const removeListeners = (handles: PluginListenerHandle[]) => {
  for (const handle of handles) {
    void handle.remove();
  }
};

export const setupNativeAppShell = async () => {
  markNativeDocument();
  if (!isNativeApp() || typeof window === "undefined") {
    return;
  }

  const handles: PluginListenerHandle[] = [];

  await ignoreNativeError(StatusBar.setOverlaysWebView({ overlay: false }));
  await ignoreNativeError(StatusBar.setStyle({ style: StatusBarStyle.Dark }));
  await ignoreNativeError(StatusBar.setBackgroundColor({ color: "#17101e" }));
  await ignoreNativeError(Keyboard.setStyle({ style: KeyboardStyle.Dark }));
  await ignoreNativeError(Keyboard.setResizeMode({ mode: KeyboardResize.Body }));
  await ignoreNativeError(Keyboard.setAccessoryBarVisible({ isVisible: false }));

  handles.push(
    await Keyboard.addListener("keyboardDidShow", (info) => {
      document.documentElement.style.setProperty(KEYBOARD_HEIGHT_VAR, `${info.keyboardHeight}px`);
    })
  );
  handles.push(
    await Keyboard.addListener("keyboardDidHide", () => {
      document.documentElement.style.setProperty(KEYBOARD_HEIGHT_VAR, "0px");
    })
  );
  handles.push(
    await CapacitorApp.addListener("backButton", (event) => {
      const handled = !window.dispatchEvent(new CustomEvent("love-space:native-back", { cancelable: true }));
      if (handled) {
        return;
      }
      if (event.canGoBack) {
        window.history.back();
        return;
      }
      void CapacitorApp.minimizeApp();
    })
  );
  handles.push(
    await CapacitorApp.addListener("appRestoredResult", (event) => {
      if (event.pluginId === "Camera" && event.success) {
        window.dispatchEvent(new CustomEvent("love-space:camera-restored", { detail: event.data }));
      }
    })
  );

  window.addEventListener("beforeunload", () => removeListeners(handles), { once: true });
};

const normalizeImageFormat = (format?: string) => {
  const value = (format || "jpeg").toLowerCase();
  return value === "jpg" ? "jpeg" : value;
};

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const mediaResultToDataUrl = async (result: MediaResult) => {
  const format = normalizeImageFormat(result.metadata?.format);
  if (isNativeApp() && result.uri) {
    const file = await Filesystem.readFile({ path: result.uri });
    if (typeof file.data === "string") {
      return `data:image/${format};base64,${file.data}`;
    }
    return blobToDataUrl(file.data);
  }
  if (result.thumbnail) {
    return `data:image/${format};base64,${result.thumbnail}`;
  }
  if (result.webPath) {
    const response = await fetch(result.webPath);
    return blobToDataUrl(await response.blob());
  }
  return "";
};

const nativeImageName = (prefix: string, result: MediaResult) => {
  const format = normalizeImageFormat(result.metadata?.format);
  const extension = format === "jpeg" ? "jpg" : format;
  return `${prefix}-${new Date().toISOString().replace(/[:.]/g, "-")}.${extension}`;
};

const nativeImageOptions = {
  quality: 82,
  targetWidth: 1600,
  targetHeight: 1600,
  correctOrientation: true,
  includeMetadata: true
};

const toNativeImageAsset = async (prefix: string, result: MediaResult): Promise<NativeImageAsset | null> => {
  const dataUrl = await mediaResultToDataUrl(result);
  if (!dataUrl) {
    return null;
  }
  const format = normalizeImageFormat(result.metadata?.format);
  return {
    dataUrl,
    name: nativeImageName(prefix, result),
    mimeType: `image/${format}`
  };
};

export const takeNativePhoto = async () => {
  if (!isNativeApp()) {
    return null;
  }
  const result = await Camera.takePhoto({
    ...nativeImageOptions,
    cameraDirection: CameraDirection.Rear,
    saveToGallery: false
  });
  return toNativeImageAsset("camera", result);
};

export const chooseNativePhoto = async () => {
  if (!isNativeApp()) {
    return null;
  }
  const { results } = await Camera.chooseFromGallery({
    ...nativeImageOptions,
    mediaType: MediaTypeSelection.Photo,
    allowMultipleSelection: false
  });
  const [result] = results;
  return result ? toNativeImageAsset("gallery", result) : null;
};
