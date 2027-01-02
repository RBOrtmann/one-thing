import type { ThisWeekView } from "@one-thing/api/contract";
import { monthName } from "../words.ts";
import { Led, Slider } from "./hardware.tsx";

type Props = { readonly ableton: ThisWeekView["ableton"]; readonly isNarrow: boolean };

/** How many of the month's Ableton weeks are won: a slider, or a few lights where there is less room. */
export function AbletonCount({ ableton, isNarrow }: Props) {
  const { won, required } = ableton;
  const words = <p className="sr-only">{`${won} of ${required} Ableton weeks in ${monthName(ableton.month)}`}</p>;
  if (isNarrow) {
    return (
      <div className="flex flex-none flex-col items-center gap-2">
        {words}
        <span className="flex gap-2.5">
          {Array.from({ length: required }, (_, index) => (
            <Led key={index} isOn={index < won} className="!size-3" />
          ))}
        </span>
        <span aria-hidden="true" className="text-[13px] text-sub">Ableton</span>
      </div>
    );
  }
  return (
    <div className="flex flex-none flex-col items-center gap-4">
      {words}
      <Slider share={required === 0 ? 1 : Math.min(1, won / required)} />
      <span aria-hidden="true" className="label text-center">
        Ableton <span className="block text-sub">{won} of {required}</span>
      </span>
    </div>
  );
}
