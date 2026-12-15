-- 179: five wrong passwords lock the email for a while.
--
-- One row per email: how many tries have failed and, once the fifth one has, the
-- moment the lock runs out. A correct password deletes the row.

CREATE TABLE IF NOT EXISTS LoginAttempt (
  Email       TEXT PRIMARY KEY,
  Fails       INTEGER NOT NULL DEFAULT 0,
  FirstAt     TEXT NOT NULL,
  LockedUntil TEXT NULL
);
