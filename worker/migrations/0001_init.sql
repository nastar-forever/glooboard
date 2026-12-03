CREATE TABLE notes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT    NOT NULL,
  author      TEXT    NOT NULL,
  rotation    INTEGER NOT NULL,
  x           REAL    NOT NULL,
  y           REAL    NOT NULL,
  classes     TEXT    NOT NULL,
  created_at  REAL    NOT NULL DEFAULT (unixepoch('subsec') * 1000), /* Separated by */
  iphash      TEXT    NOT NULL
);

CREATE INDEX idx_notes_created ON notes(created_at);
CREATE INDEX idx_notes_iphash ON notes(iphash);