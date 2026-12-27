import type { SpinnersView, SpinnerType, SpinnerView } from "@one-thing/api/contract";
import { useEffect, useRef, useState } from "react";
import { api, type Answer } from "../api.ts";
import { ended, prefersStill } from "../motion.ts";
import type { Ground } from "@one-thing/api/prints";
import { errorText, fullDayName } from "../words.ts";
import { Button } from "./button.tsx";
import { Drawing, groundLook } from "./drawing.tsx";
import { SpinnerDialog } from "./spinner-dialog.tsx";

type Props = { readonly spinner: SpinnerView; readonly reload: () => Promise<Answer<SpinnersView>> };

const looks: Readonly<Record<SpinnerType, { readonly name: string; readonly about: string; readonly ground: Ground }>> = {
  loop: { name: "Loop", about: "A genre, a tempo and a twist, for 8 bars.", ground: "marigold" },
  sound: { name: "Sound", about: "A sound and a limit, for a sound design session.", ground: "olive" },
};

const duration = 2400;
const slice = 360 / 12;

/** One wheel, what it landed on, and the lists it picks from. */
export function Spinner({ spinner, reload }: Props) {
  const { type, spin, today } = spinner;
  const { name, about, ground } = looks[type];
  const wheel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  /** The spinner as it was when the wheel started, so nothing gives away the result before it stops. */
  const [turning, setTurning] = useState<SpinnerView | null>(null);
  /** The name that is passing by. */
  const [passing, setPassing] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isTurning = turning !== null;
  const { left } = turning ?? spinner;

  // The names go by fast at first, then slower, like the wheel.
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
    if (wheel.current === null || prefersStill()) return;
    const from = angle.current;
    angle.current = from + 360 * 4 + slice * Math.floor(Math.random() * 12);
    await ended(
      wheel.current.animate([{ rotate: `${from}deg` }, { rotate: `${angle.current}deg` }], {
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
    <section aria-label={name} aria-busy={isTurning} className={`on-print sheet grid gap-6 px-5 py-9 sm:px-10 ${groundLook[ground]}`}>
      <div>
        <h2 className="headline text-[clamp(34px,4.4vw,56px)]">{name}</h2>
        <p className="mt-2">{about}</p>
      </div>
      <div className="relative mx-auto w-full max-w-[300px] pt-4">
        <div ref={wheel}>
          <Drawing name="wheel" />
        </div>
        <span aria-hidden="true" className="wheel-pointer absolute top-0 left-1/2 h-14 w-11 -translate-x-1/2 bg-ink" />
        <span aria-hidden="true" className="wheel-pointer absolute top-1 left-1/2 h-10 w-[30px] -translate-x-1/2 bg-paper" />
      </div>
      <div ref={result} tabIndex={-1} className="min-h-[150px] outline-none">
        {isTurning ? (
          <p aria-hidden="true" className="headline text-[clamp(30px,3.4vw,42px)]">
            {passing.replace(/, \d+(-\d+)?$/, "")}
          </p>
        ) : (
          spin !== null && (
            <>
              {spin.day !== today && <p className="mb-2">From {fullDayName(spin.day)}</p>}
              <p className="headline text-[clamp(30px,3.4vw,42px)] text-balance">{spin.idea}</p>
              {spin.tempo !== null && <p className="mt-2 text-[25px] leading-tight font-extrabold tracking-[-0.035em]">{spin.tempo} BPM</p>}
              <p className="mt-2 text-[21px] leading-tight font-extrabold tracking-[-0.025em]">{spin.twist}</p>
            </>
          )
        )}
      </div>
      <div>
        {problem !== null && (
          <p role="alert" className="mb-3">
            {problem}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3.5">
          {(left > 0 || isTurning) && (
            <Button ref={button} look="main" aria-label={`${left === 1 ? "Spin again" : "Spin"} for a ${type}`} aria-disabled={isTurning} onClick={() => void start()}>
              {left === 1 ? "Spin again" : "Spin"}
            </Button>
          )}
          <Button
            aria-label={`Edit the ${type} lists`}
            onClick={() => {
              setIsEditing(true);
            }}
          >
            Edit lists
          </Button>
        </div>
        <p className="mt-3">{leftText(left)}</p>
      </div>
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
