"use client";

import { useEffect, useRef, useState } from "react";

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export default function VideoPlayer({
  src,
  autoPlay = false,
  fullscreen = false,
}: {
  src: string;
  autoPlay?: boolean;
  fullscreen?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPlaying(false);
    setDuration(0);
    setCurrentTime(0);
    setError(null);
    const video = videoRef.current;
    if (!video) return;
    const syncMetadata = () => {
      if (Number.isFinite(video.duration)) setDuration(video.duration);
      setCurrentTime(video.currentTime || 0);
    };
    if (video.readyState >= 1) syncMetadata();
    video.addEventListener("loadedmetadata", syncMetadata);
    return () => video.removeEventListener("loadedmetadata", syncMetadata);
  }, [src]);

  useEffect(() => {
    if (!autoPlay) return;
    const video = videoRef.current;
    if (!video) return;
    const promise = video.play();
    if (promise) promise.catch(() => {});
  }, [autoPlay, src]);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (video.ended) video.currentTime = 0;
      const promise = video.play();
      if (promise) promise.catch(() => setError("Video tidak dapat diputar."));
    } else {
      video.pause();
    }
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  }

  function handleSeek(value: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = value;
    setCurrentTime(value);
  }

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      className={
        fullscreen
          ? "relative w-full max-w-5xl overflow-hidden rounded-lg bg-black"
          : "relative h-[320px] w-full overflow-hidden bg-black"
      }
    >
      <video
        ref={videoRef}
        src={src}
        playsInline
        preload="metadata"
        onClick={togglePlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(event) => {
          setDuration(event.currentTarget.duration || 0);
        }}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime);
        }}
        onError={() => setError("Video gagal dimuat.")}
        className={
          fullscreen
            ? "block max-h-[calc(100vh-11rem)] w-full cursor-pointer bg-black object-contain"
            : "block h-full w-full cursor-pointer bg-black object-contain"
        }
      />

      {error ? (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 px-4 text-center text-sm text-white">
          {error}
        </div>
      ) : null}

      <div
        className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pb-2.5 pt-8 text-white"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "Jeda video" : "Putar video"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 transition-colors hover:bg-white/25"
          >
            {playing ? (
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="currentColor"
                aria-hidden="true"
              >
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M7 4.5v15l12-7.5-12-7.5Z" />
              </svg>
            )}
          </button>

          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.01}
            value={Math.min(currentTime, duration || 0)}
            onChange={(event) => handleSeek(Number(event.target.value))}
            aria-label="Posisi video"
            className="video-seek min-w-0 flex-1"
            style={
              { "--video-seek-fill": `${progress}%` } as React.CSSProperties
            }
          />

          <span className="shrink-0 text-xs tabular-nums">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Bunyikan video" : "Bisukan video"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 transition-colors hover:bg-white/25"
          >
            {muted ? (
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M11 5 6 9H3v6h3l5 4V5Z" />
                <path d="m16 9 5 6M21 9l-5 6" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M11 5 6 9H3v6h3l5 4V5Z" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                <path d="M18.5 5.5a9 9 0 0 1 0 13" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
