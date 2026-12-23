import type { ThisWeekView } from "@one-thing/api/contract";
import { fullDayName, monthName } from "../words.ts";

type Props = { readonly releases: ThisWeekView["releases"]; readonly month: string };

/** Whether this month has its SoundCloud post, and what went out last. */
export function ReleaseCount({ releases, month }: Props) {
  const { last, onSoundCloudThisMonth } = releases;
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
              {last.title === null ? "" : `${last.title}, `}
              {fullDayName(last.on)}
            </a>
          </>
        )}
      </p>
    </div>
  );
}
