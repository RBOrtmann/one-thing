import type { ThisWeekView, TrackView } from "@one-thing/api/contract";
import { isReadOnly } from "../device.ts";
import { stepName } from "../words.ts";
import { AbletonCount } from "./ableton-count.tsx";
import { Button } from "./button.tsx";
import { angleAt, Device, Dial, Knob } from "./hardware.tsx";
import { TrackMenu, type TrackChange } from "./track-menu.tsx";
import { WholeWords } from "./whole-words.tsx";

type Props = {
  readonly tracks: readonly TrackView[];
  readonly ableton: ThisWeekView["ableton"];
  /** On a phone it is a strip under the week's screen, in the same device. */
  readonly isNarrow: boolean;
  readonly onChange: (change: TrackChange) => void;
};

/** The track I am finishing, how far it has come, and what the month needs from Ableton. */
export function CurrentTrack({ tracks, ableton, isNarrow, onChange }: Props) {
  const track = tracks.find((each) => each.isCurrent) ?? null;
  const next = track?.steps.find((each) => !each.done) ?? null;
  // The knob points at the next step: the first one is a third of the way to the last.
  const share = track === null ? 0 : track.steps.filter((each) => each.done).length / Math.max(1, track.steps.length - 1);
  const steps = track !== null && (
    <ol aria-label="Steps" className="sr-only">
      {track.steps.map(({ step, done }) => (
        <li key={step}>
          {stepName(step)}
          {done ? ", done" : ", to do"}
        </li>
      ))}
    </ol>
  );
  const question = track === null && (
    <p>
      <span className="title block text-[17px] sm:text-[22px]">Which track are you finishing?</span>{" "}
      <span className="mt-2 block text-sub">Name one{isReadOnly && " on your Mac"}, and its next step is on the menu until it is out.</span>
    </p>
  );
  const controls =
    isReadOnly ? null : track === null ? (
      <Button
        onClick={() => {
          onChange("choose");
        }}
      >
        Choose a track
      </Button>
    ) : (
      <TrackMenu onChoose={onChange} />
    );
  return (
    <section aria-label="Current track" className="flex min-w-0">
      {isNarrow ? (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-4 px-2 pt-4 pb-2">
          {track === null ? (
            <div className="w-full">{question}</div>
          ) : (
            <>
              <Knob angle={angleAt(Math.min(1, share))} size={66} />
              <p className="max-w-full flex-1 basis-[90px] wrap-break-word">
                <span className="label block">{track.title}</span>{" "}
                {next !== null && <span className="text-[13px] text-sub">{stepName(next.step)}</span>}
              </p>
            </>
          )}
          {steps}
          {controls}
          <div className="ml-auto">
            <AbletonCount ableton={ableton} isNarrow />
          </div>
        </div>
      ) : (
        <Device finish="olive" radius={44} pad={40} bolts={20} className="flex-1" bodyClassName="flex justify-between gap-3">
          {track === null ? (
            <div className="flex min-w-0 flex-1 flex-col items-start justify-between gap-5">
              {question}
              {controls}
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 flex-col">
              <p>
                <WholeWords text={track.title} className="title text-[22px]" />
              </p>
              {steps}
              <div className="flex flex-1 items-end">
                <div className="mr-auto">{controls}</div>
                <div aria-hidden="true" className="-ml-12 flex flex-none flex-col items-center self-center">
                  <Dial share={Math.min(1, share)} size={172} />
                  <span className="label relative -mt-7 text-[15px]">{next === null ? "Finished" : stepName(next.step)}</span>
                </div>
              </div>
            </div>
          )}
          <AbletonCount ableton={ableton} isNarrow={false} />
        </Device>
      )}
    </section>
  );
}
