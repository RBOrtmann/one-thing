/** Each entry upgrades the database by one version. Never edit one that has been released: add another. */
export const migrations: readonly string[] = [
  `
  CREATE TABLE owners (id TEXT NOT NULL PRIMARY KEY, version INTEGER NOT NULL) STRICT;
  CREATE TABLE milestones (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, note TEXT, position INTEGER NOT NULL,
    PRIMARY KEY (owner_id, id)
  ) STRICT;
  CREATE TABLE objectives (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL, size TEXT NOT NULL,
    accepted_proofs TEXT NOT NULL, counts_as_ableton INTEGER NOT NULL, progress TEXT NOT NULL, optional INTEGER NOT NULL,
    milestone_id TEXT, prerequisites TEXT NOT NULL, position INTEGER NOT NULL,
    PRIMARY KEY (owner_id, id),
    FOREIGN KEY (owner_id, milestone_id) REFERENCES milestones (owner_id, id)
  ) STRICT;
  CREATE TABLE weeks (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, menu TEXT NOT NULL, offered TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('open', 'won', 'missed')), won_by TEXT,
    PRIMARY KEY (owner_id, id),
    FOREIGN KEY (owner_id, won_by) REFERENCES completions (owner_id, id) DEFERRABLE INITIALLY DEFERRED,
    CHECK ((status = 'won') = (won_by IS NOT NULL))
  ) STRICT;
  CREATE TABLE completions (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, week_id TEXT NOT NULL, objective_id TEXT NOT NULL, title TEXT NOT NULL,
    kind TEXT NOT NULL, counts_as_ableton INTEGER NOT NULL, completed_at TEXT NOT NULL, note TEXT, proofs TEXT NOT NULL,
    PRIMARY KEY (owner_id, id),
    FOREIGN KEY (owner_id, week_id) REFERENCES weeks (owner_id, id),
    FOREIGN KEY (owner_id, objective_id) REFERENCES objectives (owner_id, id)
  ) STRICT;
  `,
  `
  CREATE TABLE uploads (
    owner_id TEXT NOT NULL, file TEXT NOT NULL, proof TEXT NOT NULL, PRIMARY KEY (owner_id, file)
  ) STRICT;
  `,
  // Tracks. Also moves the first SoundCloud release to the front of a roadmap that was loaded before it moved.
  // Titles, progress and history stay as they are.
  `
  CREATE TABLE tracks (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('original', 'remix')),
    status TEXT NOT NULL CHECK (status IN ('current', 'set_aside', 'released')),
    PRIMARY KEY (owner_id, id)
  ) STRICT;
  CREATE UNIQUE INDEX one_current_track ON tracks (owner_id) WHERE status = 'current';
  ALTER TABLE objectives ADD COLUMN track_id TEXT;
  ALTER TABLE objectives ADD COLUMN track_step TEXT;
  UPDATE objectives SET track_step = CASE id
    WHEN 'short-original' THEN 'arrange'
    WHEN 'publish-short-original' THEN 'publish'
    WHEN 'complete-arrangement' THEN 'arrange'
    WHEN 'mix-original' THEN 'mix'
    WHEN 'export-master' THEN 'master'
  END;
  UPDATE milestones SET position = CASE id WHEN 'publish-on-soundcloud' THEN 1 ELSE 2 END
    WHERE id IN ('publish-on-soundcloud', 'become-releasable');
  UPDATE objectives SET milestone_id = 'become-releasable' WHERE id = 'refresh-soundcloud';
  UPDATE objectives SET position = CASE id
    WHEN 'short-original' THEN 1
    WHEN 'publish-short-original' THEN 2
    WHEN 'artist-name' THEN 3
    WHEN 'soundcloud-profile' THEN 4
    WHEN 'artist-email' THEN 5
    WHEN 'check-spotify-names' THEN 6
    WHEN 'search-name' THEN 7
    WHEN 'claim-handles' THEN 8
    WHEN 'compare-distributors' THEN 9
    WHEN 'create-distributor-account' THEN 10
    WHEN 'save-covers' THEN 11
    WHEN 'pick-colors' THEN 12
    WHEN 'text-logo' THEN 13
    WHEN 'texture-photos' THEN 14
    WHEN 'make-profile-images' THEN 15
    WHEN 'shortlist-designers' THEN 16
    WHEN 'refresh-soundcloud' THEN 17
  END
    WHERE id IN ('short-original', 'publish-short-original', 'artist-name', 'soundcloud-profile', 'artist-email', 'check-spotify-names', 'search-name', 'claim-handles', 'compare-distributors', 'create-distributor-account', 'save-covers', 'pick-colors', 'text-logo', 'texture-photos', 'make-profile-images', 'shortlist-designers', 'refresh-soundcloud');
  `,
  // An objective taken off the roadmap is kept, so it can be put back and history can still point to it.
  `
  ALTER TABLE objectives ADD COLUMN removed INTEGER NOT NULL DEFAULT 0;
  `,
  // The spinners. A row appears once one is spun or edited. Its lists stay empty while the app's own are used.
  `
  CREATE TABLE spinners (
    owner_id TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('loop', 'sound')), lists TEXT, spin TEXT,
    PRIMARY KEY (owner_id, type)
  ) STRICT;
  `,
  // Links that friends can open. Turning one off removes its row, and a new link gets a new ID.
  `
  CREATE TABLE shares (
    id TEXT NOT NULL PRIMARY KEY, owner_id TEXT NOT NULL, completion_id TEXT NOT NULL,
    UNIQUE (owner_id, completion_id),
    FOREIGN KEY (owner_id, completion_id) REFERENCES completions (owner_id, id)
  ) STRICT;
  `,
  // Songs that were set down for a while, and the devices to tell when they are ready. A rest that is over loses its row.
  // It is for a track, or for a completion that isn't one yet and has a name of its own.
  `
  ALTER TABLE tracks ADD COLUMN started_from TEXT;
  CREATE TABLE rests (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, track_id TEXT, completion_id TEXT, title TEXT,
    set_down_on TEXT NOT NULL, back_on TEXT NOT NULL, note TEXT, nudged INTEGER NOT NULL,
    PRIMARY KEY (owner_id, id),
    UNIQUE (owner_id, track_id),
    UNIQUE (owner_id, completion_id),
    FOREIGN KEY (owner_id, track_id) REFERENCES tracks (owner_id, id),
    FOREIGN KEY (owner_id, completion_id) REFERENCES completions (owner_id, id),
    CHECK ((track_id IS NULL) = (completion_id IS NOT NULL)),
    CHECK ((title IS NULL) = (completion_id IS NULL))
  ) STRICT;
  CREATE TABLE devices (
    owner_id TEXT NOT NULL, address TEXT NOT NULL, public_key TEXT NOT NULL, secret TEXT NOT NULL,
    PRIMARY KEY (owner_id, address)
  ) STRICT;
  `,
  // The last day a weekly reminder was sent, so each one comes once.
  `
  ALTER TABLE owners ADD COLUMN reminded_on TEXT;
  `,
];
