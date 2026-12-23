import type { ThisWeekView } from "@one-thing/api/contract";
import { monthName } from "../words.ts";

export function AbletonCount({ ableton }: { readonly ableton: ThisWeekView["ableton"] }) {
  const { won, required, mode } = ableton;
  const month = monthName(ableton.month);
  return (
    <div className="sm:text-right">
      <div aria-hidden className="mb-2 flex gap-2 sm:justify-end">
        {Array.from({ length: required }, (_, index) => (
          <span
            key={index}
            className={`size-3 rounded-full border ${index < won ? "border-lamp bg-lamp" : "border-edge bg-off"}`}
          />
        ))}
      </div>
      <p>
        {won} of {required} Ableton weeks in {month}
      </p>
      {mode === "short" && <p className="text-muted">{month} will end short. Anything can win this week.</p>}
    </div>
  );
}
