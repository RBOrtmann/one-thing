import { printFor } from "@one-thing/api/prints";
import { SharedView } from "@one-thing/api/contract";
import { useEffect, useState } from "react";
import { weekRange } from "../words.ts";
import { Drawing } from "./drawing.tsx";
import { ProofList } from "./proof.tsx";
import { Sleeve } from "./sleeve.tsx";
import { usePlayer, type SoundSource } from "./use-player.ts";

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
    <div className="mx-auto flex min-h-dvh max-w-[900px] flex-col px-5 pb-12 sm:px-14">
      <header className="flex items-center gap-2 pt-4 text-[19px] font-black tracking-[-0.04em] sm:py-[22px]">
        <span className="w-7.5 flex-none">
          <Drawing name="mark" />
        </span>
        One Thing
      </header>
      <main className="mt-10 sm:mt-14">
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
    <>
      <h1 className="headline text-[clamp(40px,7vw,72px)]">{title}</h1>
      <p className="mt-4 text-muted">{text}</p>
    </>
  );
}

function Achievement({ shared }: { readonly shared: SharedView }) {
  const player = usePlayer(source);
  const { objectiveId, title, kind, step, monday, sunday, proofs } = shared;
  const { current } = player;
  const hasSounds = proofs.some((each) => each.type === "audio");
  const week = `${weekRange(monday, sunday)}, ${sunday.slice(0, 4)}`;
  return (
    <>
      <Sleeve print={printFor({ id: objectiveId, kind, step })} hasRecord={hasSounds} isPlaying={current?.status === "playing"} />
      <h1 className="headline mt-10 text-[clamp(36px,6.4vw,68px)] text-balance">{title}</h1>
      <p className="mt-4 text-muted">
        Done in the week of {week}
      </p>
      <div className="mt-6">
        <ProofList proofs={proofs} week={week} player={player} addressOf={source.addressOf} hidesSingleName />
      </div>
      {current?.status === "failed" && (
        <p role="alert" className="mt-4">
          {current.track.name} can't be played here.
        </p>
      )}
    </>
  );
}
