import { uploadLimit, type ObjectiveView, type ThisWeekView } from "@one-thing/api/contract";
import { fileEndings, monthName, proofText, sizeText } from "../words.ts";

type Props = { readonly objective: ObjectiveView; readonly ableton: ThisWeekView["ableton"] };

/** What it takes to complete an objective, before anything is added. */
export function Facts({ objective, ableton }: Props) {
  const { acceptedProofs, kind } = objective;
  return (
    <ul aria-label="What it takes" className="mt-6 flex flex-wrap gap-x-8 gap-y-3.5">
      <Fact value={proofText(acceptedProofs)} label="Proof" />
      {fileEndings(acceptedProofs).length > 0 && <Fact value={sizeText(uploadLimit)} label="Limit per upload" />}
      {kind === "ableton" && (
        <Fact value={`${ableton.won} of ${ableton.required}`} label={`Ableton weeks in ${monthName(ableton.month)}`} />
      )}
    </ul>
  );
}

function Fact({ value, label }: { readonly value: string; readonly label: string }) {
  return (
    <li>
      <span className="block text-[21px] leading-tight font-black tracking-[-0.025em]">{value}</span>{" "}
      <span className="text-[15px]">{label}</span>
    </li>
  );
}
