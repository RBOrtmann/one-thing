import { useSignedOut } from "../signed-out.ts";
import { clockText, errorText } from "../words.ts";
import { PlayButton } from "./play-button.tsx";
import type { Player } from "./use-player.ts";

type Props = {
  readonly player: Player;
  /** An open objective covers a phone's tabs, and the line that says I am signed out. */
  readonly isInObjective?: boolean;
};

/** Stays at the bottom of the screen, above a phone's tabs and within reach of a thumb. */
export function PlayerBar({ player, isInObjective = false }: Props) {
  const { current } = player;
  const isSignedOut = useSignedOut();
  if (current === null) return null;
  const { track, status, position, length } = current;
  const failure = isInObjective && isSignedOut ? errorText("signed_out") : "This sound can't be played here.";
  return (
    <section
      aria-label="Player"
      className={`on-ink fixed inset-x-0 z-10 bg-ink text-paper ${isInObjective ? "bottom-0 pb-[env(safe-area-inset-bottom)]" : "bottom-(--tabs) sm:pb-[env(safe-area-inset-bottom)]"}`}
    >
      <div className="mx-auto flex max-w-[1280px] items-center gap-3.5 px-5 py-3.5 sm:px-14">
        <PlayButton
          label={track.name}
          isPlaying={status === "playing"}
          onClick={() => {
            player.toggle(track);
          }}
        />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-extrabold">{track.name}</p>
          <p className="text-muted" role={status === "failed" ? "alert" : undefined}>
            {status === "failed" ? failure : track.week}
          </p>
        </div>
        <p className="flex-none text-muted">
          {clockText(position)}
          {length !== null && ` of ${clockText(length)}`}
        </p>
      </div>
    </section>
  );
}
