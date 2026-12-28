CREATE TABLE kept_reply (
  position INTEGER PRIMARY KEY,
  session_id TEXT NOT NULL,
  -- The hash of the text as Hermes stores it
  stored TEXT NOT NULL,
  -- NULL for a text without markers, which is stored as it was written
  written TEXT
) STRICT;
CREATE INDEX kept_reply_of_session ON kept_reply (session_id, position);
