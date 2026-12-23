import { waveformLength, type FileView } from "@one-thing/api/contract";
import { useRef, useState, type PointerEvent } from "react";
import { clockText } from "../words.ts";
import { PlayButton } from "./play-button.tsx";
import type { Player, Track } from "./use-player.ts";

type Props = {
  readonly file: Extract<FileView, { type: "audio" }>;
  readonly week: string;
  readonly player: Player;
};

// Shown when the browser that uploaded the sound couldn't measure it.
const flat = Array.from({ length: waveformLength }, () => 0);
const secondsPerPress = 5;

/** A sound that plays in place. Its waveform is also the slider for moving through it. */
export function Sound({ file, week, player }: Props) {
  const track: Track = { file: file.file, name: file.name, week };
  const playing = player.current?.track.file === file.file ? player.current : null;
  const slider = useRef<HTMLInputElement>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const played = playing === null || playing.length === null || playing.length === 0 ? 0 : playing.position / playing.length;
  const share = dragged ?? played;
  const levels = file.waveform ?? flat;
  return (
    <div className="flex items-center gap-3">
      <PlayButton
        label={file.name}
        look="outline"
        isPlaying={playing?.status === "playing"}
        onClick={() => {
          player.toggle(track);
        }}
      />
      {/* The sound moves only on release. Scrolling the page with a thumb that starts here cancels the pointer
          instead, because of pan-y. */}
      <div
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragged(shareAt(event));
        }}
        onPointerMove={(event) => {
          if (dragged !== null && event.isPrimary) setDragged(shareAt(event));
        }}
        onPointerUp={(event) => {
          if (dragged === null || !event.isPrimary) return;
          setDragged(null);
          player.seek(track, shareAt(event));
          // So that the arrow keys carry on from here.
          slider.current?.focus({ preventScroll: true });
        }}
        onPointerCancel={() => {
          setDragged(null);
        }}
        className="relative h-11 min-w-0 flex-1 cursor-pointer touch-pan-y rounded-[3px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
      >
        <div aria-hidden="true" className="flex h-full items-center gap-0.5">
          {levels.map((level, index) => (
            <i
              // The bars never move or change, so their place is their identity.
              key={index}
              className={`flex-1 rounded-[1px] ${index / levels.length < share ? "bg-lamp" : "bg-edge"}`}
              style={{ height: `${Math.max(8, level * 0.86)}%` }}
            />
          ))}
        </div>
        <input
          ref={slider}
          type="range"
          min={0}
          max={1}
          // Any other step makes the browser round the position, which counts as another change.
          step="any"
          value={played}
          aria-label={`Position in ${file.name}`}
          aria-valuetext={
            playing?.length == null ? "Not started" : `${clockText(playing.position)} of ${clockText(playing.length)}`
          }
          onChange={(event) => {
            player.seek(track, event.target.valueAsNumber);
          }}
          onKeyDown={(event) => {
            const next = shareAfterKey(event.key, played, playing?.length ?? null);
            if (next === null) return;
            event.preventDefault();
            player.seek(track, next);
          }}
          className="pointer-events-none absolute inset-0 size-full opacity-0"
        />
      </div>
    </div>
  );
}

/** How far along the waveform the pointer is, from 0 to 1. */
function shareAt(event: PointerEvent<HTMLElement>): number {
  const { left, width } = event.currentTarget.getBoundingClientRect();
  return Math.min(1, Math.max(0, (event.clientX - left) / width));
}

/** Where a key moves the sound to, from 0 to 1, or null if the key does nothing here. */
function shareAfterKey(key: string, share: number, length: number | null): number | null {
  const press = length === null || length === 0 ? 0 : secondsPerPress / length;
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return Math.min(1, share + press);
    case "ArrowLeft":
    case "ArrowDown":
      return Math.max(0, share - press);
    case "PageUp":
      return Math.min(1, share + 0.1);
    case "PageDown":
      return Math.max(0, share - 0.1);
    case "Home":
      return 0;
    case "End":
      return 1;
    default:
      return null;
  }
}
