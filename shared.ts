export type Model = {
  id: string;
  name: string;
  created: number;
  supported_resolutions: string[] | null;
  supported_durations: number[] | null;
  supported_aspect_ratios: string[] | null;
  supported_frame_images: string[] | null;
  required_input_modalities: string[];
  supported_tasks: string[] | null;
  generate_audio: boolean | null;
  pricing_skus: Record<string, string>;
};
export type Draft = {
  model: string;
  prompt: string;
  duration: number;
  resolution: string;
  aspect_ratio: string;
  generate_audio: boolean;
  image?: string;
};
export type Clip = Draft & {
  id: string;
  at: number;
  demo: boolean;
  estimate: number;
  cost?: number;
  status: string;
  favorite?: boolean;
  reactions?: { id: string; at: number; text: string }[];
  thumbnail?: string;
  noteUrl?: string;
  syncError?: string;
  video?: string;
  note?: string;
  experiment?: string;
  slot?: number;
  revealed?: boolean;
  experimentName?: string;
};
export type Budget = {
  demo: boolean;
  remaining: number;
  held: number;
  lifetimeRemaining?: number;
  error?: string;
};
export const WARN_AT = 0.25,
  MONTH = 20;
export function supports(m: Model, image: boolean) {
  return (
    (!m.supported_tasks?.length || m.supported_tasks.includes("generate")) &&
    !!m.required_input_modalities?.every(
      (x) => x === "text" || (image && x === "image"),
    ) &&
    (!image || !!m.supported_frame_images?.includes("first_frame"))
  );
}
export const lengths = (m: Model) =>
  (m.supported_durations ?? []).filter((x) => x > 0).sort((a, b) => a - b);
export const sizes = (m: Model) =>
  [...(m.supported_resolutions ?? [])].sort(
    (a, b) =>
      parseInt(a) * (a.endsWith("K") ? 1000 : 1) -
      parseInt(b) * (b.endsWith("K") ? 1000 : 1),
  );
export function defaults(m: Model): Draft {
  return {
    model: m.id,
    prompt: "",
    duration: lengths(m)[0],
    resolution: sizes(m)[0],
    aspect_ratio: m.supported_aspect_ratios?.[0]!,
    generate_audio: false,
  };
}
export function price(m: Model, d: Draft, image = !!d.image) {
  if (
    !supports(m, image) ||
    m.id !== d.model ||
    !lengths(m).includes(d.duration) ||
    !sizes(m).includes(d.resolution) ||
    !m.supported_aspect_ratios?.includes(d.aspect_ratio) ||
    typeof d.generate_audio !== "boolean" ||
    (d.generate_audio && !m.generate_audio)
  )
    return null;
  const p = m.pricing_skus ?? {},
    r = d.resolution.toLowerCase();
  let rate = NaN,
    extra = 0;
  const only = (pattern: RegExp) =>
    Object.keys(p).every((k) => pattern.test(k));
  if (only(/^(duration_seconds|input_video_seconds)(_\d+p)?$/))
    rate = Number(p["duration_seconds_" + r] ?? p.duration_seconds);
  else if (
    only(/^cents_per_video_output_second_\d+p$|^cents_per_image_input$/)
  ) {
    rate = Number(p["cents_per_video_output_second_" + r]) / 100;
    if (image) extra = Number(p.cents_per_image_input ?? 0) / 100;
  } else if (
    m.id.startsWith("google/veo-") &&
    only(/^duration_seconds_(with|without)_audio(_(720p|1080p|4k))?$/)
  ) {
    const k =
      "duration_seconds_" + (d.generate_audio ? "with" : "without") + "_audio";
    rate = Number(p[k + "_" + r] ?? (r === "4k" ? undefined : p[k]));
  } else if (only(/^cents_per_second_output$/))
    rate = Number(p.cents_per_second_output) / 100;
  const amount = rate * d.duration + extra;
  return rate > 0 && extra >= 0 && Number.isFinite(amount)
    ? Math.ceil(amount * 1e8 - 1e-7) / 1e8
    : null;
}
export function money(n: number) {
  return "$" + n.toFixed(8).replace(/(\.\d\d\d*?)0+$/, "$1");
}
export function budget(
  clips: Clip[],
  key?: {
    limit: number;
    limit_reset: string | null;
    limit_remaining: number;
    usage_monthly?: number;
  },
  now = Date.now(),
): Budget {
  const month = new Date(now).toISOString().slice(0, 7);
  let held = 0,
    spent = 0;
  for (const c of clips)
    if (!c.demo) {
      if (c.cost === undefined) held += c.estimate;
      else if (new Date(c.at).toISOString().startsWith(month)) spent += c.cost;
    }
  const lifetime = key?.limit_reset === null;
  if (key) {
    const validCap = lifetime ? 50 : MONTH;
    if (
      !Number.isFinite(key.limit) ||
      key.limit <= 0 ||
      key.limit > validCap ||
      (!lifetime && key.limit_reset !== "monthly") ||
      !Number.isFinite(key.limit_remaining) ||
      key.limit_remaining > key.limit
    )
      throw Error("Use a dedicated key capped at $20 monthly or $50 lifetime.");
    if (lifetime) {
      const usage = key.usage_monthly;
      if (typeof usage !== "number" || !Number.isFinite(usage) || usage < 0)
        throw Error("Unable to verify monthly key usage.");
      // The local ledger and provider usage cover the same completed jobs.
      spent = Math.max(spent, usage);
    }
  }
  return {
    demo: !key,
    lifetimeRemaining: lifetime ? key.limit_remaining : undefined,
    remaining: Math.max(
      0,
      Number(
        (Math.min(MONTH - spent, key?.limit_remaining ?? MONTH) - held).toFixed(
          8,
        ),
      ),
    ),
    held,
  };
}
