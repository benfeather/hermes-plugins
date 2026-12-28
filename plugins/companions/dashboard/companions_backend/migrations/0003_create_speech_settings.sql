CREATE TABLE companion_voice (
  profile TEXT NOT NULL,
  provider TEXT NOT NULL,
  voice TEXT NOT NULL,
  PRIMARY KEY (profile, provider)
) STRICT;
CREATE TABLE spoken_style (
  profile TEXT PRIMARY KEY
) STRICT;
CREATE TABLE conversation_section (
  conversation_id TEXT PRIMARY KEY,
  section TEXT NOT NULL
) STRICT;
-- A conversation that started without a section never gains one
INSERT OR IGNORE INTO conversation_section SELECT session_id, '' FROM current_session;
