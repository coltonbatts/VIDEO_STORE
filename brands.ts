import type { CSSProperties } from "react";

// Company names, colors and logo files. Logos live in public/brands:
// <id>.svg sits on the brand color, <id>-light.svg sits on white.
export type Brand = {
  id: string;
  name: string;
  /** Logo width divided by height. */
  ratio: number;
  /** Size correction for logos with small stacked text. */
  weight: number;
  /** Panel background, and text on it. */
  panel: string;
  on: string;
  /** Main button on a white tile, and text on it. */
  accent: string;
  onAccent: string;
};

const brand = (
  id: string,
  name: string,
  ratio: number,
  panel: string,
  on: string,
  accent = "#111113",
  onAccent = "#fff",
): Brand => ({
  id,
  name,
  ratio,
  weight: id === "black-forest-labs" ? 1.3 : 1,
  panel,
  on,
  accent,
  onAccent,
});

export const BRANDS: Record<string, Brand> = Object.fromEntries(
  [
    brand(
      "tbc",
      "The Biological Computing Co.",
      3.65,
      "linear-gradient(160deg, #ddd7cb, #bfb6a6)",
      "#1c1a17",
    ),
    brand(
      "x-ai",
      "SpaceXSI",
      2.62,
      "radial-gradient(120% 90% at 0% 115%, #1c3f9e 0%, #0a1a4a 32%, #000 62%)",
      "#fff",
      "#000",
    ),
    brand(
      "alibaba",
      "Alibaba",
      5.58,
      "#ff6003",
      "#1f0a00",
      "#ff6003",
      "#1f0a00",
    ),
    brand("google", "Google", 3.05, "#fff", "#3c4043", "#1a73e8"),
    brand("runway", "Runway", 4.42, "#e9eded", "#111113"),
    brand(
      "minimax",
      "MiniMax",
      6.04,
      "linear-gradient(135deg, #d3126f, #e2167e 40%, #fe603c)",
      "#fff",
      "#d3126f",
    ),
    brand(
      "bytedance",
      "ByteDance",
      6.13,
      "linear-gradient(135deg, #2a4c9c, #325ab4 45%, #3c8cff)",
      "#fff",
      "#325ab4",
    ),
    brand("meta", "Meta", 4.92, "#0064e0", "#fff", "#0064e0"),
    brand("black-forest-labs", "Black Forest Labs", 4.05, "#5c6b5f", "#fff"),
    brand("heygen", "HeyGen", 4.39, "#f1f3f4", "#111113"),
  ].map((b) => [b.id, b]),
);

export const brandOf = (provider: string): Brand | undefined =>
  BRANDS[provider];

export const brandStyle = (b?: Brand) =>
  (b
    ? {
        "--panel": b.panel,
        "--on": b.on,
        "--accent": b.accent,
        "--on-accent": b.onAccent,
      }
    : {}) as CSSProperties;
