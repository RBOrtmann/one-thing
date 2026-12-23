import { localDateAt, monthOf, type LocalDate, type MonthId, type TimeZone } from "./calendar.ts";
import type { Objective } from "./objective.ts";
import type { WebLink } from "./proof.ts";
import type { Track } from "./track.ts";
import type { Completion } from "./week.ts";

export type Releases = {
  /** What was published last, and when it was recorded. The title is null if it wasn't a track with a name. */
  readonly last: { readonly title: string | null; readonly on: LocalDate; readonly url: WebLink } | null;
  /** Whether something went out on SoundCloud in a week of this month. */
  readonly onSoundCloudThisMonth: boolean;
};

type Published = {
  readonly completions: readonly Completion[];
  readonly objectives: readonly Objective[];
  readonly tracks: readonly Track[];
};

export function releases({ completions, objectives, tracks }: Published, month: MonthId, zone: TimeZone): Releases {
  const published = completions.flatMap((completion) => {
    if (completion.kind !== "publish") return [];
    const links = completion.proofs.flatMap((proof) => (proof.type === "link" ? [proof.url] : []));
    const [url] = links;
    return url === undefined ? [] : [{ completion, url, links }];
  });
  const last = published.at(-1);
  const trackId = objectives.find((each) => each.id === last?.completion.objectiveId)?.trackId ?? null;
  return {
    last:
      last === undefined
        ? null
        : {
            title: tracks.find((each) => each.id === trackId)?.title ?? null,
            on: localDateAt(last.completion.completedAt, zone),
            url: last.url,
          },
    onSoundCloudThisMonth: published.some(
      ({ completion, links }) => monthOf(completion.weekId) === month && links.some(isOnSoundCloud),
    ),
  };
}

function isOnSoundCloud(url: WebLink): boolean {
  return /^https?:\/\/(?:[^/?#]+\.)?soundcloud\.com(?::\d+)?(?:[/?#]|$)/i.test(url);
}
