import { FileView, ThisWeekView, type CompleteInput, type ObjectiveView } from "@one-thing/api/contract";
import { expect, type APIRequestContext } from "@playwright/test";

type ProofType = ObjectiveView["acceptedProofs"][number];
type Sample =
  | { readonly name: string; readonly content: Buffer; readonly waveform?: number[] }
  | { readonly url: string }
  | { readonly text: string };

/** Completes something on this week's menu that accepts this type of proof, without using the screen. */
export async function completeWith(request: APIRequestContext, type: ProofType, samples: readonly Sample[], note = "") {
  const week = ThisWeekView.parse(await (await request.get("/api/this-week")).json());
  const objective = [...week.menu, ...week.onTheSide].find((each) => each.acceptedProofs.includes(type));
  if (objective === undefined) throw new Error(`Nothing on the menu accepts ${type}`);
  const proofs: CompleteInput["proofs"] = [];
  for (const sample of samples) {
    if ("url" in sample) proofs.push({ type: "link", url: sample.url });
    else if ("text" in sample) proofs.push({ type: "note", text: sample.text });
    else {
      const response = await request.post(`/api/uploads?name=${encodeURIComponent(sample.name)}`, {
        headers: { "Content-Type": "application/octet-stream" },
        data: sample.content,
      });
      const { file } = FileView.parse(await response.json());
      proofs.push({ type: "upload", file, waveform: sample.waveform ?? null });
    }
  }
  const response = await request.post("/api/completions", { data: { objectiveId: objective.id, note, proofs } });
  expect(response.ok(), await response.text()).toBe(true);
  return objective.title;
}
