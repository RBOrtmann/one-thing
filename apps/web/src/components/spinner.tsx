import type { SpinnersView, SpinnerType, SpinnerView } from "@one-thing/api/contract";
import { useEffect, useRef, useState } from "react";
import { api, type Answer } from "../api.ts";
import { useIsNarrow } from "../is-narrow.ts";
import { ended, prefersStill } from "../motion.ts";
import type { Finish } from "@one-thing/api/readouts";
import { errorText, fullDayName } from "../words.ts";
import { Button } from "./button.tsx";
import { Device, Dial, Icon, Knob } from "./hardware.tsx";
import { SpinnerDialog } from "./spinner-dialog.tsx";
import { WholeWords } from "./whole-words.tsx";

type Props = { readonly spinner: SpinnerView; readonly reload: () => Promise<Answer<SpinnersView>> };

const looks: Readonly<Record<SpinnerType, { readonly name: string; readonly about: string; readonly finish: Finish }>> = {
  loop: { name: "Loop", about: "A genre, a tempo and a twist, for 8 bars.", finish: "olive" },
  sound: { name: "Sound", about: "A sound and a limit, for a sound design session.", finish: "case" },
};

const duration = 2400;
const notch = 360 / 12;
/** Where the knob points before the first spin. */
const resting = -45;

/** One knob, what it landed on, and the lists it picks from. */
export function Spinner({ spinner, reload }: Props) {
  const { type, spin, today } = spinner;
  const { name, about, finish } = looks[type];
  const isNarrow = useIsNarrow();
  const knob = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const angle = useRef(resting);
  /** The spinner as it was when the knob started, so nothing gives away the result before it stops. */
  const [turning, setTurning] = useState<SpinnerView | null>(null);
  /** The name that is passing by. */
  const [passing, setPassing] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isTurning = turning !== null;
  const { left } = turning ?? spinner;

  // The names go by fast at first, then slower, like the knob.
  useEffect(() => {
    if (turning === null || prefersStill()) return;
    const { ideas } = turning;
    const started = performance.now();
    let timer = 0;
    const next = () => {
      setPassing(ideas[Math.floor(Math.random() * ideas.length)] ?? "");
      timer = window.setTimeout(next, 60 + 260 * ((performance.now() - started) / duration) ** 2);
    };
    next();
    return () => {
      window.clearTimeout(timer);
    };
  }, [turning]);

  const turn = async () => {
    if (knob.current === null || prefersStill()) return;
    const from = angle.current;
    angle.current = from + 360 * 4 + notch * Math.floor(Math.random() * 12);
    await ended(
      knob.current.animate([{ rotate: `${from}deg` }, { rotate: `${angle.current}deg` }], {
        duration, easing: "cubic-bezier(0.15, 0.7, 0.1, 1)", fill: "forwards",
      }),
    );
  };
  const ask = async () => {
    const answer = await api.spin(type);
    // Also after a failure. It may have been spun in another window, or been saved without its answer reaching me.
    const fresh = await reload();
    if (answer.ok || answer.error === "no_spins_left") return answer;
    const isSaved = fresh.ok && fresh.value.spinners.some((each) => each.type === type && each.left < left);
    return isSaved ? { ok: true as const } : answer;
  };
  const start = async () => {
    if (isTurning) return;
    setProblem(null);
    setPassing("");
    setTurning(spinner);
    const [answer] = await Promise.all([ask(), turn()]);
    setTurning(null);
    if (!answer.ok) setProblem(errorText(answer.error));
    // The button says something else now, or is gone. The result takes the focus, unless I moved on.
    else if (document.activeElement === button.current || document.activeElement === document.body) {
      requestAnimationFrame(() => result.current?.focus({ preventScroll: true }));
    }
  };

  return (
    <section aria-label={name} aria-busy={isTurning}>
      <Device finish={finish} radius={44} pad={isNarrow ? 19 : 26} bolts={isNarrow ? 16 : 19} bodyClassName="flex flex-col gap-5">
        <div ref={result} tabIndex={-1} className="screen flex min-h-[250px] flex-col justify-center gap-4 px-6 py-7 outline-none sm:min-h-[290px] sm:px-9">
          {isTurning ? (
            <p aria-hidden="true" className="title text-[27px]">
              {passing.replace(/, \d+(-\d+)?$/, "")}
            </p>
          ) : spin === null ? (
            <p className="text-sub">{about}</p>
          ) : (
            <>
              {spin.day !== today && <p className="text-[13px] text-sub">From {fullDayName(spin.day)}</p>}
              {spin.tempo !== null && (
                <p className="label mb-2 flex items-end gap-3.5 text-sub">
                  <span className="number -ml-0.5 text-[clamp(56px,16vw,98px)] text-accent sm:text-[98px]">{spin.tempo}</span> BPM
                </p>
              )}
              <p>
                <WholeWords text={spin.idea} className="title text-[25px]" />
              </p>
              <p>{spin.twist}</p>
            </>
          )}
        </div>
        <h2 className="label text-center text-[15px]">{name}</h2>
        <div className="-my-4 self-center max-[389px]:[zoom:0.9] max-[359px]:[zoom:0.8]">
          <Dial share={0} size={178}>
            <Knob ref={knob} angle={resting} size={178} />
          </Dial>
        </div>
        {problem !== null && <p role="alert">{problem}</p>}
        <div className={`flex items-center gap-3 ${left === 0 && !isTurning ? "pb-7" : ""}`}>
          {(left > 0 || isTurning) && (
            <Button
              ref={button}
              look="main"
              className="flex-1"
              aria-label={`${left === 1 ? "Spin again" : "Spin"} for a ${type}`}
              aria-disabled={isTurning}
              onClick={() => void start()}
            >
              {left === 1 ? "Spin again" : "Spin"}
            </Button>
          )}
          {left === 0 && !isTurning && <p className="flex-1 text-sub">{leftText(left)}</p>}
          <Button
            shape="round"
            aria-label={`Edit the ${type} lists`}
            onClick={() => {
              setIsEditing(true);
            }}
          >
            <Icon name="pencil" />
          </Button>
        </div>
        {left > 0 && <p className="text-center text-sub">{leftText(left)}</p>}
      </Device>
      {isEditing && (
        <SpinnerDialog
          spinner={spinner}
          onClose={() => {
            setIsEditing(false);
          }}
          reload={reload}
        />
      )}
    </section>
  );
}

function leftText(left: number): string {
  if (left === 0) return "That’s the one. You can spin again tomorrow.";
  return left === 1 ? "Not feeling it? You have one more spin today." : "Two spins a day.";
}
