import type { ThisWeekView } from "@one-thing/api/contract";
import { fullDayName, monthName } from "../words.ts";
import { Led } from "./hardware.tsx";
import { Plate } from "./plate.tsx";

type Props = { readonly releases: ThisWeekView["releases"]; readonly month: string };

/** Whether this month has its SoundCloud post, and what went out last. */
export function ReleaseCount({ releases, month }: Props) {
  const { last, onSoundCloudThisMonth } = releases;
  return (
    <Plate>
      <p className="flex min-h-11 items-center gap-3.5">
        <Led isOn={onSoundCloudThisMonth} />
        {onSoundCloudThisMonth ? `Posted on SoundCloud in ${monthName(month)}` : `No SoundCloud post in ${monthName(month)} yet`}
      </p>
      <p className="text-sub">
        {last === null ? (
          "Nothing released yet"
        ) : (
          <>
            Last release:{" "}
            <a href={last.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-text underline underline-offset-4">
              {last.title === null ? "" : `${last.title}, `}
              {fullDayName(last.on)}
            </a>
          </>
        )}
      </p>
    </Plate>
  );
}
