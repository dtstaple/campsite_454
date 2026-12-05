/**
 * A screen recording or screenshot in a fixed 16:10 frame (TM05-68), for the homepage.
 *
 * A video's frame is a fixed 16:10, so nothing moves while it loads.
 *
 *   - A video autoplays muted and loops, with a pause button, because a loop longer than
 *     five seconds needs one (WCAG 2.2.2). With prefers-reduced-motion it does not
 *     autoplay; the poster shows with a play button instead. If the video cannot play,
 *     the poster shows as a still image.
 *   - An image is a plain lazy-loaded <img> at its own aspect ratio, so nothing is cut off.
 *
 * If the media cannot load at all, the frame renders nothing.
 */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type Props =
  | {
      kind: "video";
      /** Under public/, e.g. "/media/hero.mp4". */
      src: string;
      /** A still of the first frame, e.g. "/media/hero-poster.jpg". */
      poster: string;
      /** What the recording shows, for screen readers. */
      description: string;
    }
  | {
      kind: "image";
      /** Under public/, e.g. "/media/site-score.jpg". */
      src: string;
      /** What the screenshot shows. */
      alt: string;
      /** Its pixel size, so the frame holds the right shape before the image loads. */
      width: number;
      height: number;
    };

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

export default function FeatureMedia(props: Props) {
  if (props.kind === "image") {
    const { src, alt, width, height } = props;
    return <FeatureImage src={src} alt={alt} size={{ width, height }} />;
  }
  return <FeatureVideo src={props.src} poster={props.poster} description={props.description} />;
}

/** With `size`, the frame takes the image's own aspect ratio rather than the fixed 16:10. */
function FeatureImage({
  src,
  alt,
  size,
}: {
  src: string;
  alt: string;
  size?: { width: number; height: number };
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <div className={`feature-media${size ? " is-natural" : ""}`}>
      <img
        className="feature-media-content"
        src={src}
        alt={alt}
        width={size?.width}
        height={size?.height}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

function FeatureVideo({
  src,
  poster,
  description,
}: {
  src: string;
  poster: string;
  description: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  // React sets `muted` as a property only after mount, too late for some browsers'
  // autoplay check, so set it on the element directly before asking it to play.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    if (reducedMotion) {
      video.pause();
    } else {
      video.play().catch(() => setPlaying(false));
    }
  }, [reducedMotion]);

  if (videoFailed) return <FeatureImage src={poster} alt={description} />;

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  }

  return (
    <div className="feature-media">
      <video
        ref={videoRef}
        className="feature-media-content"
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="metadata"
        autoPlay={!reducedMotion}
        aria-label={description}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setVideoFailed(true)}
      />
      <button
        type="button"
        className={`feature-media-toggle${playing ? "" : " is-paused"}`}
        onClick={toggle}
        aria-label={playing ? `Pause: ${description}` : `Play: ${description}`}
      >
        <svg className="feature-media-icon" viewBox="0 0 12 12" aria-hidden="true">
          {playing ? <path d="M2 1h3v10H2zM7 1h3v10H7z" /> : <path d="M2.5 1l8 5-8 5z" />}
        </svg>
        {playing ? "Pause" : "Play"}
      </button>
    </div>
  );
}
