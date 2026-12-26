CREATE TABLE clip (
  file TEXT PRIMARY KEY,
  profile TEXT NOT NULL,
  state TEXT,
  gesture TEXT,
  UNIQUE (profile, state),
  UNIQUE (profile, gesture),
  CHECK ((state IS NULL) <> (gesture IS NULL))
) STRICT;
