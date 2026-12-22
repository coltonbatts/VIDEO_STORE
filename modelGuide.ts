import {
  defaults,
  pricedSeedance, seedanceOutput,
  lengths,
  money,
  price,
  sizes,
  supports,
  type Clip,
  type Model,
} from "./shared.ts";

export type ModelTier =
  "sketch" | "study" | "specialist" | "hero" | "unavailable";

export type GoalFilter =
  | "all"
  | "sketch"
  | "budget"
  | "audio"
  | "analog43"
  | "long"
  | "uhd"
  | "favorites";

export type ModelProfile = {
  tagline: string;
  bestFor: string;
  watchOut?: string;
};

export type TrackRecord = {
  clips: number;
  favorites: number;
};

export type ModelInfo = {
  model: Model;
  shortName: string;
  provider: string;
  profile?: ModelProfile;
  tagline: string;
  bestFor: string;
  watchOut?: string;
  usable: boolean;
  canText: boolean;
  canImage: boolean;
  modesLabel: string;
  minPrice: number | null;
  minSpec: string;
  rateSummary: string;
  audioPricing: "none" | "included" | "extra";
  durationsLabel: string;
  maxDuration: number;
  resolutions: string[];
  aspects: string[];
  hasAudio: boolean;
  has43: boolean;
  has4k: boolean;
  tier: ModelTier;
  tierLabel: string;
  unavailableReason?: string;
  isNew: boolean;
};

export const TIER_LABELS: Record<ModelTier, string> = {
  sketch: "Quick sketch",
  study: "Sweet spot",
  specialist: "Specialist",
  hero: "Hero take",
  unavailable: "Unavailable",
};

export const PROFILES: Record<string, ModelProfile> = {
  "tbc/mischief-1": {
    tagline: "Ultra-cheap image-to-video motion sketching",
    bestFor:
      "Fast, penny-scale motion tests from a still frame when you want to see if a composition comes alive before paying more.",
    watchOut: "Image-to-video only · 3s or 5s · 16:9 only · no audio.",
  },
  "x-ai/grok-imagine-video-1.5-lite": {
    tagline: "Cheapest text-to-video sandbox with wide framing",
    bestFor:
      "Testing prompts, pacing, and 1–2s composition drafts across 9 aspect ratios—including 4:3 and 21:9—at $0.02/s.",
    watchOut:
      "1080p jumps steeply to $0.14/s; stick to 480p or 720p for quick tests.",
  },
  "x-ai/grok-imagine-video": {
    tagline: "Earlier Grok video generation model",
    bestFor:
      "Quick short clips across wide aspect ratios with native audio when comparing against newer Grok 1.5 runs.",
    watchOut:
      "Usually superseded—1.5 Lite is cheaper for tests, and 1.5 is stronger for quality.",
  },
  "x-ai/grok-imagine-video-1.5": {
    tagline: "Fast turnaround, fluid motion, expressive faces",
    bestFor:
      "Higher-fidelity short studies and image-to-video animation with smooth physics, fast renders, and 9 aspect ratios.",
    watchOut: "1080p runs $0.25/s; 480p–720p keeps short studies affordable.",
  },
  "alibaba/happywan": {
    tagline: "Newest Alibaba all-rounder · up to 45s single takes",
    bestFor:
      "Grounded everyday realism, continuous long shots, and tightly synced ambient sound or dialogue at the same base rate as Wan 3.0.",
  },
  "alibaba/happywan-prime": {
    tagline: "Priority-speed tier of HappyWan (up to 45s)",
    bestFor:
      "Long continuous takes with synced audio when faster turnaround matters more than the +36% rate bump over standard HappyWan.",
    watchOut: "Costs 36% more per second than standard HappyWan.",
  },
  "alibaba/wan-3.0": {
    tagline: "Grounded realism & reliable everyday staging",
    bestFor:
      "Understated human behavior, believable spatial consistency, and baseline A/B comparisons at $0.05/s (480p).",
  },
  "alibaba/wan-3.0-prime": {
    tagline: "Priority-speed tier of Wan 3.0 (up to 30s)",
    bestFor:
      "Faster rendering of Wan 3.0's grounded realism when iterating quickly on longer clips.",
    watchOut: "Costs 36% more per second than standard Wan 3.0.",
  },
  "google/veo-3.1-lite": {
    tagline: "Best-value 720p photorealism & synced audio",
    bestFor:
      "Crisp 720p live-action studies and realistic room tone, SFX, or dialogue starting at just $0.12 for 4 seconds.",
    watchOut: "16:9 and 9:16 only (no 4:3) · audio raises the per-second rate.",
  },
  "runway/gen-4.5": {
    tagline: "Top physical realism & literal camera direction",
    bestFor:
      "Complex cause-and-effect motion, fabric/gravity physics, and prompts with exact camera blocking (slow zoom, dolly, rack focus).",
    watchOut: "720p only · 16:9 / 9:16 only · silent (no native audio).",
  },
  "minimax/hailuo-3-max": {
    tagline: "Strict prompt adherence & expressive character motion",
    bestFor:
      "Tightly scripted scenes, stylized or expressive human movement, and sharp aesthetics with 4:3 support.",
    watchOut:
      "5s minimum duration sets the floor at $0.25 · no audio toggle here.",
  },
  "alibaba/happyhorse-1.1": {
    tagline: "Cinematic framing & multi-shot continuity",
    bestFor:
      "Narrative scenes at 720p–1080p with native audio and strong subject continuity across 7 aspect ratios.",
    watchOut: "Starts at 3s / 720p ($0.30 min); better 1080p rate than 1.0.",
  },
  "alibaba/happyhorse-1.0": {
    tagline: "Earlier HappyHorse narrative model",
    bestFor:
      "Comparing against HappyHorse 1.1 at 720p when testing earlier motion character.",
    watchOut: "Same 720p price as 1.1, but more expensive at 1080p.",
  },
  "google/veo-3.1-fast": {
    tagline: "Faster high-polish Veo with 4K & synced dialogue",
    bestFor:
      "Stepping up from Veo 3.1 Lite when you want higher live-action polish, tighter audio sync, or 4K without full Veo 3.1 pricing.",
    watchOut: "16:9 and 9:16 only (no 4:3) · 4K runs $0.25–$0.30/s.",
  },
  "minimax/hailuo-2.3": {
    tagline: "Image-anchored fluid motion at 1080p",
    bestFor:
      "Locking onto a strong starting image's identity and lighting while adding fluid motion.",
    watchOut:
      "Locked to 6s or 10s at 1080p 16:9 ($0.49 min) · silent (no audio).",
  },
  "google/veo-3.1": {
    tagline: "Flagship live-action lighting, 4K & dialogue",
    bestFor:
      "Final hero takes after proving a prompt on cheaper models—top lighting realism and synced speech/SFX.",
    watchOut:
      "720p and 1080p cost the exact same ($0.20/s silent, $0.40/s audio) — skip 720p. No 4:3.",
  },
  "black-forest-labs/flux-3-1-video": {
    tagline: "High-res BFL video generator (up to 4K, 20s)",
    bestFor:
      "High-detail visual fidelity with low/high quality tiers and audio.",
  },
  "black-forest-labs/flux-3-video": {
    tagline: "BFL FLUX 3 video generator (up to 4K, 20s)",
    bestFor: "High-resolution video generation and continuation.",
  },
  "bytedance/seedance-2.0": {
    tagline: "Slow camera moves and small-town surrealism",
    bestFor:
      "Try a measured zoom, a restrained performance and quiet room tone.",
    watchOut:
      "Text only here. Token estimates vary with frame shape. Guide rates use the default aspect ratio.",
  },
  "bytedance/seedance-2.6": {
    tagline: "Seedance 2.6 · 4–30 seconds up to 4K",
    watchOut: "Paid OpenRouter generation. Token estimates depend on resolution and framing.",
    bestFor: "Timed action, first-frame animation and synchronized sound.",
  },
  "bytedance/seedance-2.5": {
    tagline: "ByteDance flagship multimodal video (up to 30s)",
    watchOut: "Text only here. Use 16:9 or 9:16 for 1080p.",
    bestFor: "Complex choreography, camera motion, and synced audio.",
  },
  "bytedance/seedance-2.5-flash": {
    tagline: "Faster ByteDance Seedance 2.5 variant",
    watchOut: "Text only here. Price depends on frame shape.",
    bestFor: "Quick multimodal clips up to 30s with native audio.",
  },
  "google/gemini-omni-1.2-flash": {
    tagline: "Google multimodal video generator & editor",
    bestFor: "Fast 3–15s audio-visual generation up to 4K.",
  },
  "runway/aleph-2": {
    tagline: "Video-to-video editing & transformation model",
    bestFor: "Modifying existing footage rather than generating from text.",
  },
};

export function shortModelName(m: Pick<Model, "id" | "name">): string {
  return m.name.split(": ").pop() || m.id;
}

export function formatDurations(durs: number[]): string {
  if (!durs.length) return "—";
  if (durs.length === 1) return durs[0] + "s";
  const contiguous = durs.every((v, i) => i === 0 || v === durs[i - 1] + 1);
  if (contiguous && durs.length > 3)
    return `${durs[0]}–${durs[durs.length - 1]}s`;
  return durs.join(", ") + "s";
}

function unavailableReasonFor(m: Model, imageMode: boolean): string {
  const canText = supports(m, false);
  const canImage = supports(m, true);
  if (!canText && !canImage) {
    const id = m.id.toLowerCase();
    if (id.includes("avatar"))
      return "Talking-avatar model (not standard text/image video generation).";
    if (id.includes("upscale"))
      return "Video upscaler (takes an existing video, not a prompt).";
    if (id.includes("edit") || id.includes("aleph"))
      return "Video-to-video editor (not text/image generation).";
    return "Uses a specialized task outside text/image video generation.";
  }
  if (!imageMode && !canText && canImage) {
    return "Image-to-video only — switch to Image mode to use with a first frame.";
  }
  const skus = Object.keys(m.pricing_skus ?? {});
  if (skus.some((k) => k.startsWith("video_tokens"))) {
    return "Token-billed on OpenRouter; Video Store can't estimate an exact clip price yet.";
  }
  if (skus.some((k) => /_(low|high)_/.test(k))) {
    return "Uses tiered quality pricing on OpenRouter not yet estimated by Video Store.";
  }
  return "Uses an OpenRouter pricing format Video Store doesn't estimate yet.";
}

function buildRateSummary(
  m: Model,
  baseImg: boolean,
): {
  rateSummary: string;
  audioPricing: "none" | "included" | "extra";
} {
  const durs = lengths(m);
  const resList = sizes(m);
  const ratio = m.supported_aspect_ratios?.[0];
  if (!durs.length || !resList.length || !ratio) {
    return { rateSummary: "", audioPricing: "none" };
  }
  const dur = durs[0];
  const rates: { res: string; rate: number }[] = [];
  for (const res of resList) {
    const p = price(
      m,
      {
        model: m.id,
        prompt: "",
        duration: dur,
        resolution: res,
        aspect_ratio: ratio,
        generate_audio: false,
      },
      baseImg,
    );
    if (p !== null) {
      rates.push({ res, rate: Number((p / dur).toFixed(8)) });
    }
  }
  if (!rates.length) return { rateSummary: "", audioPricing: "none" };

  // Group resolutions that share the exact same per-second rate (e.g. Veo 3.1 720p/1080p)
  const grouped: string[] = [];
  const allSame = rates.every((r) => r.rate === rates[0].rate);
  if (allSame && rates.length > 1) {
    grouped.push(
      `${rates.map((r) => r.res).join("/")} ${money(rates[0].rate)}/s`,
    );
  } else {
    for (const r of rates) grouped.push(`${r.res} ${money(r.rate)}/s`);
  }

  let extraImage = "";
  if (supports(m, false) && supports(m, true)) {
    const pText = price(m, defaults(m), false);
    const pImg = price(m, defaults(m), true);
    if (pText !== null && pImg !== null && pImg > pText) {
      extraImage = ` · +${money(Number((pImg - pText).toFixed(8)))}/image`;
    }
  }

  let audioPricing: "none" | "included" | "extra" = "none";
  let audioNote = "";
  if (m.generate_audio) {
    const d0 = defaults(m);
    const pSilent = price(m, { ...d0, generate_audio: false }, baseImg);
    const pAudio = price(m, { ...d0, generate_audio: true }, baseImg);
    if (pSilent !== null && pAudio !== null && pAudio > pSilent) {
      audioPricing = "extra";
      const audioRates = resList
        .map((res) =>
          price(
            m,
            {
              model: m.id,
              prompt: "",
              duration: dur,
              resolution: res,
              aspect_ratio: ratio,
              generate_audio: true,
            },
            baseImg,
          ),
        )
        .filter((x): x is number => x !== null)
        .map((p) => Number((p / dur).toFixed(8)));
      const lo = Math.min(...audioRates);
      const hi = Math.max(...audioRates);
      audioNote =
        lo === hi
          ? ` · audio ${money(lo)}/s`
          : ` · audio ${money(lo)}–${money(hi)}/s`;
    } else {
      audioPricing = "included";
      audioNote = " · audio included";
    }
  }

  return {
    rateSummary: grouped.join(" · ") + extraImage + audioNote,
    audioPricing,
  };
}

function tierFor(minPrice: number | null): ModelTier {
  if (minPrice === null) return "unavailable";
  if (minPrice < 0.1) return "sketch";
  if (minPrice <= 0.15) return "study";
  if (minPrice <= 0.35) return "specialist";
  return "hero";
}

export function describeModel(
  m: Model,
  imageMode: boolean,
  now = Date.now(),
): ModelInfo {
  const canText = supports(m, false);
  const canImage = supports(m, true);
  const effectiveImage = imageMode || (!canText && canImage);
  const minPrice = price(m, defaults(m), effectiveImage);
  const durs = lengths(m);
  const resList = sizes(m);
  const aspects =
    m.supported_aspect_ratios?.filter(
      (aspect_ratio) =>
        !pricedSeedance(m.id) ||
        seedanceOutput({ ...defaults(m), aspect_ratio }),
    ) ?? [];
  const profile = PROFILES[m.id];
  const modesLabel =
    canText && canImage
      ? "Text & Image"
      : canImage
        ? "Image only"
        : canText
          ? "Text only"
          : "Specialized";

  const minSpec =
    minPrice !== null
      ? `${defaults(m).duration}s · ${defaults(m).resolution}${!canText && canImage ? " · frame" : ""}`
      : "";

  const baseImg = !canText && canImage;
  const { rateSummary, audioPricing } =
    minPrice !== null
      ? buildRateSummary(m, baseImg)
      : { rateSummary: "", audioPricing: "none" as const };

  const tier = tierFor(minPrice);
  const has43 = aspects.includes("4:3");
  const has4k = resList.some((r) => r.toUpperCase() === "4K");
  const maxDuration = durs.length ? durs[durs.length - 1] : 0;

  const fallbackTagline =
    minPrice !== null
      ? `${modesLabel} · ${formatDurations(durs)}${m.generate_audio ? " with audio" : ""}`
      : unavailableReasonFor(m, imageMode);

  const fallbackBestFor =
    minPrice !== null
      ? `Generates ${formatDurations(durs)} clips at ${resList.join("/")} (${aspects.length} aspect ratios).`
      : unavailableReasonFor(m, imageMode);

  return {
    model: m,
    shortName: shortModelName(m),
    provider: m.id.split("/")[0] || "",
    profile,
    tagline: profile?.tagline ?? fallbackTagline,
    bestFor: profile?.bestFor ?? fallbackBestFor,
    watchOut: profile?.watchOut,
    usable: minPrice !== null,
    canText,
    canImage,
    modesLabel,
    minPrice,
    minSpec,
    rateSummary,
    audioPricing,
    durationsLabel: formatDurations(durs),
    maxDuration,
    resolutions: resList,
    aspects,
    hasAudio: !!m.generate_audio,
    has43,
    has4k,
    tier,
    tierLabel: TIER_LABELS[tier],
    unavailableReason:
      minPrice === null ? unavailableReasonFor(m, imageMode) : undefined,
    isNew: now / 1000 - m.created < 30 * 86400,
  };
}

/**
 * Computes per-model clip & favorite counts strictly from revealed or standalone
 * real clips so unrevealed blind experiments never leak model identities.
 */
export function modelTrackRecord(history: Clip[]): Record<string, TrackRecord> {
  const out: Record<string, TrackRecord> = {};
  for (const c of history) {
    if (c.demo || !c.video) continue;
    if (c.experiment && !c.revealed) continue;
    const entry = (out[c.model] ??= { clips: 0, favorites: 0 });
    entry.clips += 1;
    if (c.favorite) entry.favorites += 1;
  }
  return out;
}

export function matchesGoal(
  info: ModelInfo,
  goal: GoalFilter,
  record?: TrackRecord,
): boolean {
  if (goal === "all") return true;
  if (!info.usable || info.minPrice === null) return false;
  switch (goal) {
    case "sketch":
      return info.minPrice <= 0.1;
    case "budget":
      return info.minPrice <= 0.15;
    case "audio":
      return info.hasAudio;
    case "analog43":
      return info.has43;
    case "long":
      return info.maxDuration >= 15;
    case "uhd":
      return info.has4k;
    case "favorites":
      return (record?.favorites ?? 0) > 0;
  }
}

export function matchesModelSearch(
  info: ModelInfo,
  query: string,
  personalNote = "",
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    info.model.id,
    info.model.name,
    info.tagline,
    info.bestFor,
    info.watchOut ?? "",
    info.tierLabel,
    info.modesLabel,
    info.rateSummary,
    info.unavailableReason ?? "",
    info.has43 ? "4:3 analog camcorder" : "",
    info.has4k ? "4k uhd" : "",
    info.hasAudio ? "audio sound dialogue" : "silent",
    personalNote,
  ]
    .join(" ")
    .toLowerCase();
  return q.split(/\s+/).every((term) => hay.includes(term));
}
