export const faces = {
  Book: "Georgia, serif",
  Italic: "Georgia, serif",
  Modern: '"Inter Variable", sans-serif',
  Bold: '"Inter Variable", sans-serif',
  Mono: "Menlo, monospace",
  Line: "PixelLine",
  Square: "PixelSquare",
};
export type Typography = {
  face: keyof typeof faces;
  size: number;
  tracking: number;
  color: string;
  align: "left" | "center" | "right";
  y: number;
  fadeIn: number;
  fadeOut: number;
  shadow: boolean;
};
export const presets: Record<string, Typography> = {
  Feature: {
    face: "Book",
    size: 9,
    tracking: 12,
    color: "#fff4dc",
    align: "center",
    y: 50,
    fadeIn: 0.55,
    fadeOut: 0.45,
    shadow: true,
  },
  Editorial: {
    face: "Italic",
    size: 10,
    tracking: 0,
    color: "#ffffff",
    align: "left",
    y: 77,
    fadeIn: 0.3,
    fadeOut: 0.35,
    shadow: true,
  },
  Festival: {
    face: "Bold",
    size: 12,
    tracking: -4,
    color: "#ff593b",
    align: "center",
    y: 50,
    fadeIn: 0.08,
    fadeOut: 0.1,
    shadow: false,
  },
  Documentary: {
    face: "Modern",
    size: 5,
    tracking: 3,
    color: "#ffffff",
    align: "left",
    y: 83,
    fadeIn: 0.25,
    fadeOut: 0.25,
    shadow: true,
  },
  Archive: {
    face: "Mono",
    size: 5,
    tracking: 8,
    color: "#ffda76",
    align: "right",
    y: 16,
    fadeIn: 0,
    fadeOut: 0,
    shadow: true,
  },
  "Night shift": {
    face: "Square",
    size: 8,
    tracking: 6,
    color: "#cefa98",
    align: "center",
    y: 74,
    fadeIn: 0.15,
    fadeOut: 0.4,
    shadow: true,
  },
};
export function validateType(p: Typography) {
  const between = (n: number, min: number, max: number) =>
    Number.isFinite(n) && n >= min && n <= max;
  if (
    !Object.hasOwn(faces, p.face) ||
    !["left", "center", "right"].includes(p.align) ||
    !/^#[0-9a-f]{6}$/i.test(p.color) ||
    !between(p.size, 2, 20) ||
    !between(p.tracking, -5, 40) ||
    !between(p.y, 5, 95) ||
    !between(p.fadeIn, 0, 5) ||
    !between(p.fadeOut, 0, 5) ||
    typeof p.shadow !== "boolean"
  )
    throw Error("Invalid title typography or timing.");
}
