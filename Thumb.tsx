import { useEffect, useRef, useState } from "react";
import type { Asset } from "./assets";

const canHover = () =>
  matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)")
    .matches;

/** Loads a frame only while the thumbnail is on screen. */
export function LazyFrame({ src }: { src: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, set] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => set(e.isIntersecting), {
      rootMargin: "200px",
    });
    seen.observe(ref.current!);
    return () => seen.disconnect();
  }, []);
  return (
    <span className="frame" ref={ref} aria-hidden="true">
      {near && (
        <video muted playsInline preload="metadata" src={src + "#t=0.5"} />
      )}
    </span>
  );
}

/** The shape to reserve before the picture loads. */
export function shape(a: Asset) {
  if (a.file?.width && a.file.height) return a.file.width / a.file.height;
  const [w, h] = (a.clip?.aspect_ratio ?? "").split(":").map(Number);
  return w && h ? w / h : 4 / 3;
}

/** A Store tile's picture: uncropped, playing silently while hovered. */
export function Cover({
  asset: a,
  poster,
  onShape,
  onMissing,
}: {
  asset: Asset;
  poster?: string;
  onShape: (ratio: number) => void;
  onMissing: () => void;
}) {
  const [hover, set] = useState(false);
  const [near, setNear] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const timer = useRef(0);
  const video = useRef<HTMLVideoElement>(null);
  const inlineVideo = !!(a.take || a.film);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!inlineVideo || !box.current) return;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setNear(true);
      },
      { rootMargin: "250px" },
    );
    seen.observe(box.current);
    return () => seen.disconnect();
  }, [inlineVideo]);
  function enter() {
    if (!a.playable || !canHover()) return;
    timer.current = window.setTimeout(() => {
      if (inlineVideo) video.current?.play().catch(() => {});
      else set(true);
    }, 140);
  }
  function leave() {
    window.clearTimeout(timer.current);
    set(false);
    if (inlineVideo && video.current) {
      video.current.pause();
      video.current.currentTime = 0.1;
    }
  }
  return (
    <span ref={box} className="picture" onMouseEnter={enter} onMouseLeave={leave}>
      {inlineVideo ? (
        near ? (
          <video
            ref={video}
            muted
            loop
            playsInline
            preload="metadata"
            src={a.src + "#t=0.1"}
            aria-label={a.name}
            onLoadedMetadata={(e) =>
              onShape(e.currentTarget.videoWidth / e.currentTarget.videoHeight)
            }
          />
        ) : null
      ) : (
        <img
          loading="lazy"
          src={poster}
          alt={a.name}
          onLoad={(e) =>
            onShape(
              e.currentTarget.naturalWidth / e.currentTarget.naturalHeight,
            )
          }
          onError={onMissing}
        />
      )}
      {hover && (
        <video muted loop autoPlay playsInline src={a.src} aria-hidden="true" />
      )}
    </span>
  );
}
