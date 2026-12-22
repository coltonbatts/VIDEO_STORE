export type Model = {
  id: string;
  name: string;
  created: number;
  supported_sizes?: string[] | null;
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
  frameHash?: string;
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
// Native Seedance 2.0 output dimensions from BytePlus ModelArk, not the
// nominal OpenRouter supported_sizes. Portrait formats swap axes.
// https://docs.byteplus.com/en/docs/modelark/create-video-generation-task-api
type Pixels = readonly [number, number];
const seedanceSizes: Record<string, Record<string, Pixels>> = {
  "480p": {
    "1:1": [640, 640],
    "4:3": [752, 560],
    "16:9": [864, 496],
    "21:9": [992, 432],
  },
  "720p": {
    "1:1": [960, 960],
    "4:3": [1112, 834],
    "16:9": [1280, 720],
    "21:9": [1470, 630],
  },
  "1080p": {
    "1:1": [1440, 1440],
    "4:3": [1664, 1248],
    "16:9": [1920, 1080],
    "21:9": [2206, 946],
  },
  "4k": {
    "1:1": [2880, 2880],
    "4:3": [3326, 2494],
    "16:9": [3840, 2160],
    "21:9": [4398, 1886],
  },
};
export const seed26 = "bytedance/seedance-2.6";
export function pricedSeedance(id?: string) {
  return id === seed26 || id === "bytedance/seedance-2.0" || id === "bytedance/seedance-2.5" || id === "bytedance/seedance-2.5-flash";
}

export function seedanceOutput(
  d: Pick<Draft, "resolution" | "aspect_ratio" | "duration" | "model">,
) {
  const ratio = d.aspect_ratio;
  const landscape = ratio === "3:4" ? "4:3" : ratio === "9:16" ? "16:9" : ratio;
  const resolution = d.resolution.toLowerCase();
  const modern = d.model !== "bytedance/seedance-2.0";
  // Only quote 1080p shapes where provider and native dimensions agree.
  if (d.model === seed26 && resolution === "480p") return null;
  if (d.model !== seed26 && modern && (resolution === "4k" || (resolution === "1080p" && landscape !== "16:9"))) return null;
  // OpenRouter /videos/models advertises these 2.6 dimensions.
  const sizes26: Record<string, Record<string, Pixels>> = {
    "1080p": {"16:9":[1920,1080],"4:3":[1440,1080],"1:1":[1080,1080],"21:9":[2520,1080]},
    "4k": {"16:9":[3840,2160],"4:3":[2880,2160],"1:1":[2160,2160],"21:9":[5040,2160]},
  };
  const pair = d.model === seed26 && resolution !== "720p" ? sizes26[resolution]?.[landscape] : modern && resolution === "480p" && landscape === "16:9"
    ? [854, 480] : seedanceSizes[resolution]?.[landscape];
  if (!Array.isArray(pair)) return null;
  const [width, height] = landscape === ratio ? pair : [pair[1], pair[0]];
  // Include the starting frame. A four-second 24 fps render has 97 frames.
  const frames = d.duration * 24 + 1;
  return {
    width,
    height,
    frames,
    tokens: Math.ceil((width * height * frames) / 1024),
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
  // https://openrouter.ai/bytedance/seedance-2.0
  if (pricedSeedance(m.id)) {
    if (
      (image && m.id !== seed26) ||
      !only(/^video_tokens(_1080p|_4k)?(_with_video_input|_without_audio)?$/)
    )
      return null;
    const output = seedanceOutput(d);
    if (!output) return null;
    if (m.id === seed26 && !m.supported_sizes?.includes(output.width + "x" + output.height)) return null;
    const key = ["480p", "720p"].includes(r)
      ? "video_tokens"
      : "video_tokens_" + r;
    const unit = Number(
      d.generate_audio ? p[key] : (p[key + "_without_audio"] ?? p[key]),
    );
    const amount = output.tokens * unit;
    return amount > 0 && Number.isFinite(amount)
      ? Math.round(amount * 1e8) / 1e8
      : null;
  }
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
