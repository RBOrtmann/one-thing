import type { Milestone, NonEmpty, Objective, OwnerId, ProofType, Roadmap, TrackStep } from "@one-thing/domain";
import { MilestoneIdText, ObjectiveIdText } from "./parsing.ts";

type Item = {
  readonly id: string;
  readonly title: string;
  readonly proofs: NonEmpty<ProofType>;
  readonly kind?: Objective["kind"];
  readonly tiny?: true;
  readonly optional?: true;
  readonly done?: true;
  readonly after?: readonly string[];
  /** The step of a track that finishes this too. */
  readonly step?: TrackStep;
};

const screenshot: NonEmpty<ProofType> = ["document"];
const research: NonEmpty<ProofType> = ["document", "note"];
const page: NonEmpty<ProofType> = ["document", "link"];
const bounce: NonEmpty<ProofType> = ["audio"];

const stages: readonly { id: string; title: string; note: string | null; items: readonly Item[] }[] = [
  {
    id: "publish-on-soundcloud",
    title: "Publish something small on SoundCloud",
    note: null,
    items: [
      { id: "short-original", title: "Make a short original from scratch, rough edges allowed", proofs: bounce, kind: "ableton", step: "arrange" },
      { id: "publish-short-original", title: "Publish the short original on SoundCloud", proofs: ["link"], kind: "publish", step: "publish", after: ["short-original"] },
    ],
  },
  {
    id: "become-releasable",
    title: "Become releasable",
    note: null,
    items: [
      { id: "artist-name", title: "Choose a working artist name", proofs: research, done: true },
      { id: "soundcloud-profile", title: "Create a SoundCloud profile", proofs: page, done: true },
      { id: "artist-email", title: "Create a dedicated email account", proofs: screenshot, done: true },
      { id: "check-spotify-names", title: "Open each artist with my name on Spotify, and note their genre and whether they are still releasing", proofs: research },
      { id: "search-name", title: "Search the name on Apple Music, SoundCloud, YouTube, Instagram and the USPTO trademark database", proofs: research },
      { id: "claim-handles", title: "Claim matching handles, including a YouTube channel", proofs: page },
      { id: "compare-distributors", title: "Compare distributors, including how each keeps artists with the same name apart", proofs: research },
      { id: "create-distributor-account", title: "Create the distributor account", proofs: screenshot, after: ["compare-distributors"] },
      { id: "save-covers", title: "Save 15 covers, logos or posters I like, and write one line on what they share", proofs: research },
      { id: "pick-colors", title: "Pick two colors and one typeface from that board", proofs: research, after: ["save-covers"] },
      { id: "text-logo", title: "Set the name in five typefaces and choose one as a text-only logo", proofs: screenshot, tiny: true },
      { id: "texture-photos", title: "Take 20 photos of textures, lights or gear that could become cover art", proofs: ["document", "archive"], tiny: true },
      { id: "make-profile-images", title: "Make a profile image, a banner and one reusable cover template", proofs: ["document", "archive"], after: ["pick-colors", "text-logo"] },
      { id: "shortlist-designers", title: "Shortlist three designers whose work fits the board, and ask each for a price, revisions, source files and usage rights", proofs: research, optional: true, after: ["save-covers"] },
      { id: "refresh-soundcloud", title: "Refresh the SoundCloud profile with the new image and bio", proofs: page, after: ["make-profile-images"] },
    ],
  },
  {
    id: "release-an-original",
    title: "Release one original on streaming services",
    note: "Check the distributor's current requirements before each step.",
    items: [
      { id: "start-original", title: "Start a new original using only sounds I made or whose license I have checked", proofs: bounce, kind: "ableton" },
      { id: "list-samples", title: "List every sample used, its source and its license", proofs: research, after: ["start-original"] },
      { id: "complete-arrangement", title: "Complete the arrangement from start to end", proofs: bounce, kind: "ableton", step: "arrange", after: ["start-original"] },
      { id: "mix-original", title: "Finish a mix pass, and compare it with two reference tracks", proofs: bounce, kind: "ableton", step: "mix", after: ["complete-arrangement"] },
      { id: "export-master", title: "Export a final master", proofs: bounce, kind: "ableton", step: "master", after: ["mix-original"] },
      { id: "cover-art", title: "Create cover art that meets the distributor's requirements", proofs: screenshot, after: ["make-profile-images"] },
      { id: "write-credits", title: "Write down songwriter credits and splits", proofs: research, after: ["complete-arrangement"] },
      { id: "choose-new-artist", title: "When submitting the first release, choose the option for a new artist, not an existing profile with the same name", proofs: screenshot, after: ["create-distributor-account", "export-master", "cover-art", "write-credits", "list-samples"] },
      { id: "submit-release", title: "Upload with a release date at least 4 weeks out", proofs: screenshot, after: ["choose-new-artist"] },
      { id: "claim-spotify", title: "Claim the Spotify for Artists profile, and check that the release is not on another artist's page", proofs: page, after: ["submit-release"] },
      { id: "pitch-track", title: "Pitch the track in Spotify for Artists at least 7 days before release", proofs: screenshot, after: ["claim-spotify"] },
    ],
  },
  {
    id: "collect-earnings",
    title: "Collect what it earns",
    note: "Check current requirements before acting on any legal, tax or royalty item.",
    items: [
      { id: "join-pro", title: "Join a performing rights organization as a songwriter", proofs: screenshot },
      { id: "join-mlc", title: "Join The MLC", proofs: screenshot },
      { id: "join-soundexchange", title: "Register with SoundExchange", proofs: screenshot },
      { id: "register-track", title: "Register the released track with each one", proofs: screenshot, after: ["submit-release", "join-pro", "join-mlc", "join-soundexchange"] },
    ],
  },
  {
    id: "make-it-a-habit",
    title: "Make it a habit",
    note: "Starting target: something on SoundCloud each month, and an original on streaming services each quarter.",
    items: [
      { id: "review-target", title: "After three months, compare the target with what I actually did and adjust it", proofs: research, after: ["submit-release"] },
      { id: "reserve-track", title: "Keep one finished track in reserve", proofs: bounce, kind: "ableton", after: ["submit-release"] },
      { id: "decide-llc", title: "Decide whether income or risk justifies an LLC", proofs: research, after: ["submit-release"] },
    ],
  },
];

const repeatable: readonly Item[] = [
  { id: "new-idea", title: "Start a new 8-bar idea", proofs: bounce },
  { id: "arrangement-sketch", title: "Turn a loop into a full arrangement sketch", proofs: bounce },
  { id: "three-sounds", title: "Save three original sounds from a sound design session", proofs: ["audio", "archive"] },
  { id: "one-plugin", title: "Make something using only one new plugin", proofs: bounce },
  { id: "recreate-sound", title: "Recreate a sound from a reference track", proofs: bounce },
  { id: "remix-session", title: "Work one session on a remix or bootleg (uploading it without permission risks a takedown, including on SoundCloud)", proofs: bounce },
  { id: "mix-pass", title: "Finish a mix pass", proofs: bounce },
  { id: "bounce-old-project", title: "Open an old project and bounce it", proofs: bounce, tiny: true },
  { id: "one-patch", title: "Make one patch and save it", proofs: ["audio", "archive"], tiny: true },
  { id: "fix-one-thing", title: "Open an unfinished track, fix one thing, and bounce it", proofs: bounce, tiny: true },
];

/** The roadmap from SPEC.md. Everything in it can be edited once it is loaded. */
export function seedRoadmap(owner: OwnerId): Roadmap {
  let position = 0;
  const build = (item: Item, milestoneId: Milestone["id"] | null): Objective => {
    const kind = item.kind ?? (milestoneId === null ? "ableton" : "release_setup");
    position += 1;
    return {
      id: ObjectiveIdText.parse(item.id),
      ownerId: owner,
      title: item.title,
      kind,
      size: item.tiny ? "tiny" : "normal",
      acceptedProofs: item.proofs,
      countsAsAbleton: kind === "ableton",
      progress: milestoneId === null ? "repeatable" : item.done ? "done" : "to_do",
      optional: item.optional ?? false,
      milestoneId,
      prerequisites: (item.after ?? []).map((id) => ObjectiveIdText.parse(id)),
      position,
      trackId: null,
      trackStep: item.step ?? null,
    };
  };
  const milestones = stages.map(
    (stage, index): Milestone => ({
      id: MilestoneIdText.parse(stage.id),
      ownerId: owner,
      title: stage.title,
      note: stage.note,
      position: index + 1,
    }),
  );
  return {
    milestones,
    objectives: [
      ...stages.flatMap((stage) => stage.items.map((item) => build(item, MilestoneIdText.parse(stage.id)))),
      ...repeatable.map((item) => build(item, null)),
    ],
  };
}
