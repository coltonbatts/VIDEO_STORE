// Shared by the picker and the server allowlist. Only these names reach Blender.
export const objects = {
  Receiver: { title: "Receiver" },
  Portal: { title: "Portal" },
  Mercury: { title: "Liquid mirror", control: "Ripples" },
  Feedback: { title: "Recursive TV", control: "Depth" },
  Atrium: { title: "Floating tower", control: "Offset" },
  Coil: { title: "Video helix", control: "Twist" },
} as const;
export type Asset = keyof typeof objects;
export const assets = Object.keys(objects) as Asset[];
