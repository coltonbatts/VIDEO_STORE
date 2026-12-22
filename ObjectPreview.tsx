import { useEffect, useRef, type RefObject } from "react";
import type { Mix } from "./mixing";

// The existing screen video remains the single audio and playback clock.
export function ObjectPreview({
  video,
  m,
}: {
  video: RefObject<HTMLVideoElement | null>;
  m: Mix;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const v = video.current,
      c = canvas.current?.getContext("2d");
    if (!v || !c) return;
    let timer = 0;
    function draw() {
      if (!v || !c || v.readyState < 2) return;
      const w = Math.min(v.videoWidth, v.videoHeight * 1.5),
        h = w / 1.5;
      const effect = (m.effect ?? 50) / 100;
      const angle =
        m.motion === "Still" ? 0 : (2 * Math.PI * v.currentTime) / m.seconds;
      c.resetTransform();
      c.clearRect(0, 0, 640, 720);
      c.translate(320, 360);
      function picture(
        x: number,
        y: number,
        width: number,
        height: number,
        top = 0,
        fraction = 1,
      ) {
        c!.drawImage(
          v!,
          (v!.videoWidth - w) / 2,
          (v!.videoHeight - h) / 2 + h * top,
          w,
          h * fraction,
          x,
          y,
          width,
          height,
        );
      }
      function box(
        x: number,
        y: number,
        width: number,
        height: number,
        color: string,
        radius = 0,
      ) {
        c!.fillStyle = color;
        c!.beginPath();
        c!.roundRect(x, y, width, height, radius);
        c!.fill();
      }
      if (m.asset === "Feedback") {
        for (let i = 0; i <= 1 + Math.round(3 * effect); i++) {
          box(-320, -204, 640, 408, "#d7c8ac", 25);
          box(-300, -184, 600, 368, "#282824", 12);
          box(-286, -156, 456, 312, "#aaa59a", 12);
          picture(-267, -141, 418, 282);
          for (const y of [-108, -18]) box(187, y - 39, 78, 78, "#bfbab0", 39);
          for (let j = 0; j < 9; j++) box(182, 46 + j * 14, 90, 4, "#d7c8ac");
          c.translate(-58, 0);
          c.scale(0.49, 0.49);
          c.rotate(0.06 * Math.sin(angle + i));
        }
      } else if (m.asset === "Mercury") {
        c.scale(-1, 1);
        for (let i = 0; i < 220; i++) {
          const t = i / 110 - 1,
            phase = t * 9 - angle;
          const width = 608 * (1 - 0.16 * t * t + 0.05 * Math.sin(-6 * t));
          const x = -width / 2 + effect * 26 * Math.sin(phase);
          const y = 2 * i - 220;
          box(x - 6, y, width + 12, 3, "#c5d5e1");
          picture(
            x,
            y,
            width,
            3,
            Math.max(
              0,
              Math.min(0.99, i / 220 + effect * 0.05 * Math.cos(phase)),
            ),
            0.01,
          );
          box(
            x,
            y,
            width,
            3,
            "rgba(224,241,255," + (0.14 + 0.13 * Math.cos(phase)) + ")",
          );
        }
      } else if (m.asset === "Atrium") {
        box(-142, -314, 118, 628, "#928576");
        for (let i = 0; i < 3; i++) {
          const x = (i === 1 ? -1 : 1) * (16 + 76 * effect),
            y = (i - 1) * 188;
          box(x - 220, y - 75, 440, 150, "#28271e");
          picture(x - 216, y - 68, 432, 136, i / 3, 1 / 3);
          for (let j = -2; j <= 2; j++)
            box(x + j * 110 - 6, y - 75, 12, 150, "#bfb7a4");
          for (const offset of [-85, 74])
            box(x - 250, y + offset, 500, 24, "#ded5c2");
          for (let j = 0; j < 6; j++)
            box(x - 233 + j * 32, y + 98 + j * 17, 35, 10, "#baab98");
        }
      } else if (m.asset === "Coil") {
        for (let i = 0; i < 17; i++) {
          const t = (8 - i) / 8;
          const yaw =
            t * (0.22 + effect * 1.9) + 0.46 * Math.sin(angle + t * 2.7);
          const width = (616 - 124 * t * t) * Math.abs(Math.cos(yaw));
          box(-width / 2 - 7, -264 * t - 13, width + 14, 26, "#b4b8ba", 4);
          if (width > 1)
            picture(-width / 2, -264 * t - 11, width, 22, i / 17, 1 / 17);
        }
      }
    }
    function frame() {
      draw();
      if (!v?.paused) timer = requestAnimationFrame(frame);
    }
    function start() {
      cancelAnimationFrame(timer);
      frame();
    }
    start();
    v.addEventListener("loadeddata", start);
    v.addEventListener("play", start);
    v.addEventListener("seeked", draw);
    return () => {
      cancelAnimationFrame(timer);
      v.removeEventListener("loadeddata", start);
      v.removeEventListener("play", start);
      v.removeEventListener("seeked", draw);
    };
  }, [m, video]);
  return <canvas ref={canvas} width={640} height={720} aria-hidden />;
}
