import type { ThisWeekView } from "@one-thing/api/contract";
import { dayName, monthName } from "../words.ts";

type Props = {
  readonly releases: ThisWeekView["releases"];
  readonly month: string;
  /** The last day of this week. A release from another year says which one. */
  readonly sunday: string;
};

/** Whether this month has its SoundCloud post, and what went out last. */
export function ReleaseCount({ releases, month, sunday }: Props) {
  const { last, onSoundCloudThisMonth } = releases;
  const day = last === null ? "" : dayName(last.on) + (last.on.slice(0, 4) === sunday.slice(0, 4) ? "" : `, ${last.on.slice(0, 4)}`);
  return (
    <div className="sm:text-right">
      <p className="flex items-center gap-2 sm:justify-end">
        <span aria-hidden="true" className={`lamp size-[18px] flex-none ${onSoundCloudThisMonth ? "bg-flame" : "bg-off"}`} />
        {onSoundCloudThisMonth ? `Posted on SoundCloud in ${monthName(month)}` : `No SoundCloud post in ${monthName(month)} yet`}
      </p>
      <p className="text-muted">
        {last === null ? (
          "Nothing released yet"
        ) : (
          <>
            Last release:{" "}
            <a href={last.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">
              {last.title === null ? day : `${last.title}, ${day}`}
            </a>
          </>
        )}
      </p>
    </div>
  );
}
