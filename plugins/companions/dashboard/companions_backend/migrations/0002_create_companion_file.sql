CREATE TABLE companion_file (
  profile TEXT NOT NULL,
  kind TEXT NOT NULL,
  file TEXT NOT NULL UNIQUE,
  media_type TEXT NOT NULL,
  details TEXT NOT NULL,
  PRIMARY KEY (profile, kind)
) STRICT;
