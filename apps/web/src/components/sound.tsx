import { waveformLength, type FileView } from "@one-thing/api/contract";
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
const steps = 1000;

/** A sound that plays in place. Its waveform is also the slider for moving through it. */
export function Sound({ file, week, player }: Props) {
  const track: Track = { file: file.file, name: file.name, week };
  const playing = player.current?.track.file === file.file ? player.current : null;
  const share = playing === null || playing.length === null || playing.length === 0 ? 0 : playing.position / playing.length;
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
      <div className="relative h-11 min-w-0 flex-1 rounded-[3px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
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
          type="range"
          min={0}
          max={steps}
          step={steps / 100}
          value={Math.round(share * steps)}
          aria-label={`Position in ${file.name}`}
          aria-valuetext={
            playing?.length == null ? "Not started" : `${clockText(playing.position)} of ${clockText(playing.length)}`
          }
          onChange={(event) => {
            player.seek(track, event.target.valueAsNumber / steps);
          }}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </div>
    </div>
  );
}
