import { useCallback, useEffect, useRef, useState } from "react";

export type Track = { readonly file: string; readonly name: string; readonly week: string };

export type Playing = {
  readonly track: Track;
  readonly status: "playing" | "paused" | "failed";
  /** In seconds. The length is null until the browser has read it. */
  readonly position: number;
  readonly length: number | null;
};

export type Player = {
  readonly current: Playing | null;
  readonly toggle: (track: Track) => void;
  /** Moves to a share of the track, from 0 to 1, and starts it if it wasn't the current one. */
  readonly seek: (track: Track, share: number) => void;
  /** Plays several, one after another. Starting any other sound ends it. */
  readonly playAll: (tracks: readonly Track[]) => void;
  /** Ends the sound and takes the player away. */
  readonly stop: () => void;
};

/** Where a page gets its files, and what else to do when one can't be played. Neither may change while the page is open. */
export type SoundSource = { readonly addressOf: (file: string) => string; readonly onFailure: () => void };

/** One audio element for the whole page, so only one sound plays at a time. */
export function usePlayer({ addressOf, onFailure }: SoundSource): Player {
  const [current, setCurrent] = useState<Playing | null>(null);
  const element = useRef<HTMLAudioElement | null>(null);
  const upNext = useRef<readonly Track[]>([]);
  /** Where to start once the browser knows how long the track is. */
  const startAt = useRef<number | null>(null);

  useEffect(() => {
    const audio = new Audio();
    element.current = audio;
    const change = (part: Partial<Playing>) => {
      setCurrent((shown) => (shown === null ? null : { ...shown, ...part }));
    };
    const readPosition = () => {
      change({ position: audio.currentTime, length: Number.isFinite(audio.duration) ? audio.duration : null });
    };
    const listeners = {
      play: () => {
        change({ status: "playing" });
      },
      pause: () => {
        change({ status: "paused" });
      },
      error: () => {
        change({ status: "failed" });
        onFailure();
      },
      loadedmetadata: () => {
        if (startAt.current !== null && Number.isFinite(audio.duration)) audio.currentTime = startAt.current * audio.duration;
        startAt.current = null;
        readPosition();
      },
      durationchange: readPosition,
      timeupdate: readPosition,
      seeked: readPosition,
    };
    for (const [name, listener] of Object.entries(listeners)) audio.addEventListener(name, listener);
    return () => {
      for (const [name, listener] of Object.entries(listeners)) audio.removeEventListener(name, listener);
      audio.pause();
      audio.removeAttribute("src");
      element.current = null;
    };
  }, [onFailure]);

  const start = useCallback((track: Track, share: number | null) => {
    const audio = element.current;
    if (audio === null) return;
    startAt.current = share;
    upNext.current = [];
    setCurrent({ track, status: "paused", position: 0, length: null });
    audio.src = addressOf(track.file);
    play(audio);
  }, [addressOf]);

  const playAll = useCallback((tracks: readonly Track[]) => {
    const [first, ...others] = tracks;
    if (first === undefined) return;
    start(first, null);
    upNext.current = others;
  }, [start]);
  useEffect(() => {
    const audio = element.current;
    if (audio === null) return;
    const playNext = () => {
      playAll(upNext.current);
    };
    audio.addEventListener("ended", playNext);
    return () => {
      audio.removeEventListener("ended", playNext);
    };
  }, [playAll]);

  const stop = useCallback(() => {
    element.current?.pause();
    upNext.current = [];
    setCurrent(null);
  }, []);

  const toggle = (track: Track) => {
    const audio = element.current;
    if (audio === null) return;
    if (current?.track.file !== track.file || current.status === "failed") start(track, null);
    else if (audio.paused) play(audio);
    else audio.pause();
  };

  const seek = (track: Track, share: number) => {
    const audio = element.current;
    if (audio === null) return;
    if (current?.track.file !== track.file || current.status === "failed") start(track, share);
    else if (current.length === null) startAt.current = share;
    else audio.currentTime = share * current.length;
  };

  return { current, toggle, seek, playAll, stop };
}

/** Browsers reject this when a sound is stopped before it starts, or can't be played. The events above cover both. */
function play(audio: HTMLAudioElement): void {
  audio.play().catch(() => undefined);
}
