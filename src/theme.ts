import type { CSSProperties } from "react";
import type { AppView } from "./domain";

export type ThemeStyle = CSSProperties & Record<string, string | number>;

const hashText = (value: string) =>
  Array.from(value).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 9973, 17);

export const cityThemeVars = (city = "日常"): ThemeStyle => {
  const normalized = city || "日常";
  if (normalized.includes("成都")) {
    return {
      "--city-accent": "#e7b85c",
      "--city-accent-strong": "#b9802f",
      "--city-wash": "rgba(250, 225, 164, 0.42)",
      "--city-paper": "#fff6df"
    };
  }
  if (normalized.includes("重庆")) {
    return {
      "--city-accent": "#e96f43",
      "--city-accent-strong": "#b9472f",
      "--city-wash": "rgba(233, 111, 67, 0.28)",
      "--city-paper": "#fff0e8"
    };
  }
  if (normalized.includes("西安")) {
    return {
      "--city-accent": "#b87956",
      "--city-accent-strong": "#81513c",
      "--city-wash": "rgba(184, 121, 86, 0.26)",
      "--city-paper": "#f8eadf"
    };
  }
  if (normalized.includes("深圳")) {
    return {
      "--city-accent": "#2d8fb7",
      "--city-accent-strong": "#176985",
      "--city-wash": "rgba(45, 143, 183, 0.24)",
      "--city-paper": "#e9f8fb"
    };
  }
  return {
    "--city-accent": "#d7c7a8",
    "--city-accent-strong": "#9c855e",
    "--city-wash": "rgba(247, 239, 226, 0.68)",
    "--city-paper": "#fffaf0"
  };
};

const roomVars: Record<AppView, ThemeStyle> = {
  today: {
    "--room-ink": "#211b21",
    "--room-muted": "#756a68",
    "--room-bg-a": "#fff7e7",
    "--room-bg-b": "#f4fbf7",
    "--room-accent": "#e8b86b",
    "--room-accent-2": "#d85f7d",
    "--room-panel": "rgba(255, 250, 240, 0.78)"
  },
  memory: {
    "--room-ink": "#fff8ef",
    "--room-muted": "rgba(255, 248, 239, 0.7)",
    "--room-bg-a": "#190d15",
    "--room-bg-b": "#2a141b",
    "--room-accent": "#8e2f4e",
    "--room-accent-2": "#f1d8b1",
    "--room-panel": "rgba(255, 248, 239, 0.82)"
  },
  map: {
    "--room-ink": "#203543",
    "--room-muted": "#637b82",
    "--room-bg-a": "#e7f2f6",
    "--room-bg-b": "#effbf1",
    "--room-accent": "#5dcce0",
    "--room-accent-2": "#e8c36c",
    "--room-panel": "rgba(255, 255, 255, 0.78)"
  },
  interaction: {
    "--room-ink": "#3a2330",
    "--room-muted": "#846b72",
    "--room-bg-a": "#fff3f5",
    "--room-bg-b": "#fff8e8",
    "--room-accent": "#d94762",
    "--room-accent-2": "#f4b6c3",
    "--room-panel": "rgba(255, 250, 247, 0.82)"
  },
  more: {
    "--room-ink": "#34291f",
    "--room-muted": "#746354",
    "--room-bg-a": "#f6eadb",
    "--room-bg-b": "#edf6fb",
    "--room-accent": "#b78255",
    "--room-accent-2": "#8fb7d2",
    "--room-panel": "rgba(255, 252, 246, 0.86)"
  }
};

const moodVars: Record<string, ThemeStyle> = {
  sunny: {
    "--mood-accent": "#f0bd63",
    "--mood-wash": "rgba(248, 211, 121, 0.28)",
    "--mood-ink": "#3d2c1f"
  },
  rose: {
    "--mood-accent": "#d85f7d",
    "--mood-wash": "rgba(216, 95, 125, 0.24)",
    "--mood-ink": "#442335"
  },
  quiet: {
    "--mood-accent": "#8fa4b5",
    "--mood-wash": "rgba(143, 164, 181, 0.26)",
    "--mood-ink": "#2e3b46"
  },
  mint: {
    "--mood-accent": "#72c7aa",
    "--mood-wash": "rgba(114, 199, 170, 0.26)",
    "--mood-ink": "#1f463d"
  }
};

export const roomThemeVars = ({
  view,
  moodTone,
  city,
  occasionSoon
}: {
  view: AppView;
  moodTone: string;
  city?: string;
  occasionSoon?: boolean;
}): ThemeStyle => ({
  ...roomVars[view],
  ...moodVars[moodTone],
  ...cityThemeVars(city),
  "--occasion-gold": occasionSoon ? "#d9ad55" : "transparent",
  "--occasion-ribbon": occasionSoon ? "rgba(217, 173, 85, 0.28)" : "transparent"
});

const coverPalettes: Array<[string, string, string]> = [
  ["#d85f7d", "rgba(216, 95, 125, 0.18)", "rgba(216, 95, 125, 0.3)"],
  ["#e8b86b", "rgba(232, 184, 107, 0.2)", "rgba(232, 184, 107, 0.32)"],
  ["#5dcce0", "rgba(93, 204, 224, 0.18)", "rgba(93, 204, 224, 0.3)"],
  ["#9b6b52", "rgba(155, 107, 82, 0.18)", "rgba(155, 107, 82, 0.3)"],
  ["#72c7aa", "rgba(114, 199, 170, 0.18)", "rgba(114, 199, 170, 0.3)"]
];

export const coverPaletteVars = (seed: string): ThemeStyle => {
  const [accent, wash, shadow] = coverPalettes[hashText(seed) % coverPalettes.length]!;
  return {
    "--cover-accent": accent,
    "--cover-wash": wash,
    "--cover-shadow": shadow
  };
};

export const roleClassName = (author?: string) => {
  const value = author ?? "";
  if (value.includes("你")) return "role-chip role-you";
  if (value.includes("我")) return "role-chip role-me";
  return "role-chip role-us";
};
