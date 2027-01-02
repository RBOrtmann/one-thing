import { readoutFor } from "@one-thing/api/readouts";
import { SharedView } from "@one-thing/api/contract";
import { useEffect, useState } from "react";
import { weekRange } from "../words.ts";
import { CompletionDevice } from "./completion-device.tsx";
import { Device, Mark } from "./hardware.tsx";
import { usePlayer, type SoundSource } from "./use-player.ts";
import { WholeWords } from "./whole-words.tsx";

/** Without a slash at the end, so addresses can be added to it. */
const link = window.location.pathname.replace(/\/+$/, "");
const source: SoundSource = { addressOf: (file) => `${link}/files/${file}`, onFailure: () => undefined };

type State = { readonly type: "loading" | "gone" | "failed" } | { readonly type: "shown"; readonly shared: SharedView };

async function load(): Promise<State> {
  try {
    const response = await fetch(`${link}/about`);
    if (response.status === 404) return { type: "gone" };
    return response.ok ? { type: "shown", shared: SharedView.parse(await response.json()) } : { type: "failed" };
  } catch (error) {
    console.error(error);
    return { type: "failed" };
  }
}

/** What a friend sees. It has no way into the rest of the app. */
export function SharedPage() {
  const [state, setState] = useState<State>({ type: "loading" });
  useEffect(() => {
    void load().then(setState);
  }, []);
  return (
    <div className="wall finish finish-case mx-auto flex min-h-dvh max-w-[1100px] flex-col px-4 pb-12 sm:px-14">
      <header className="flex items-center gap-4 px-2 py-8 text-[17px] font-bold tracking-[0.02em] uppercase">
        <Mark />
        One Thing
      </header>
      <main>
        <Content state={state} />
      </main>
    </div>
  );
}

function Content({ state }: { readonly state: State }) {
  switch (state.type) {
    case "loading":
      return null;
    case "gone":
      return <Message title="Nothing here" text="This link was turned off, or part of it is missing." />;
    case "failed":
      return <Message title="That didn’t work" text="This can't be opened right now. Try again in a moment." />;
    case "shown":
      return <Achievement shared={state.shared} />;
  }
}

function Message({ title, text }: { readonly title: string; readonly text: string }) {
  return (
    <Device finish="case" pad={18} bolts={15}>
      <div className="screen px-7 py-12">
        <h1 className="title text-[25px]">{title}</h1>
        <p className="mt-4 text-sub">{text}</p>
      </div>
    </Device>
  );
}

function Achievement({ shared }: { readonly shared: SharedView }) {
  const player = usePlayer(source);
  const { objectiveId, title, kind, step, monday, sunday, proofs } = shared;
  const { current } = player;
  const week = `${weekRange(monday, sunday)}, ${sunday.slice(0, 4)}`;
  return (
    <>
      <CompletionDevice
        readout={readoutFor({ id: objectiveId, kind, step })}
        heading={
          <div>
            <h1>
              <WholeWords text={title} className="title text-[22px] sm:text-[30px]" />
            </h1>
            <p className="mt-3 text-sub">Done in the week of {week}</p>
          </div>
        }
        note={null}
        proofs={proofs}
        week={week}
        player={player}
        addressOf={source.addressOf}
        hidesSingleName
      />
      {current?.status === "failed" && (
        <p role="alert" className="mt-6 px-2">
          {current.track.name} can't be played here.
        </p>
      )}
    </>
  );
}
