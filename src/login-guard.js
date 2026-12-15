'use strict';
/**
 * 179: five wrong passwords and the door shuts for a while.
 *
 * A demo shop still should not let a stranger try passwords as fast as they can
 * type. Five wrong tries on one email lock that email for fifteen minutes, and
 * the page says how long is left rather than a flat "wrong password", because a
 * person who is locked out needs to know whether to wait or to call someone.
 *
 * The count is kept per email in the database, so it survives a restart and two
 * browsers guessing the same account share one count. A correct password clears
 * it. This is not a rate limit on the whole site: a person who types their own
 * password wrong five times is the case it is for.
 */

const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

/** ISO strings, because every other time in this app is one. */
const iso = (date) => date.toISOString().replace('T', ' ').slice(0, 19);

const key = (email) => String(email || '').trim().toLowerCase();

/**
 * Whether this email is locked right now, and for how many minutes.
 * A lock that has run out clears itself here, so the next try starts at zero.
 */
function lockState(db, email, now = new Date()) {
  const row = db.prepare('SELECT * FROM LoginAttempt WHERE Email = ?').get(key(email));
  if (!row || !row.LockedUntil) return { locked: false, minutes: 0, fails: row ? row.Fails : 0 };
  const until = new Date(`${row.LockedUntil.replace(' ', 'T')}Z`);
  if (Number.isNaN(until.getTime()) || until <= now) {
    db.prepare('DELETE FROM LoginAttempt WHERE Email = ?').run(key(email));
    return { locked: false, minutes: 0, fails: 0 };
  }
  const minutes = Math.max(1, Math.ceil((until - now) / 60000));
  return { locked: true, minutes, fails: row.Fails };
}

/** One wrong password. Returns the state after it, which may now be locked. */
function recordFailure(db, email, now = new Date()) {
  const wanted = key(email);
  const row = db.prepare('SELECT * FROM LoginAttempt WHERE Email = ?').get(wanted);
  const fails = (row ? row.Fails : 0) + 1;
  const lockedUntil = fails >= MAX_FAILS ? iso(new Date(now.getTime() + LOCK_MINUTES * 60000)) : null;
  if (row) {
    db.prepare('UPDATE LoginAttempt SET Fails = ?, LockedUntil = ? WHERE Email = ?').run(fails, lockedUntil, wanted);
  } else {
    db.prepare('INSERT INTO LoginAttempt (Email, Fails, FirstAt, LockedUntil) VALUES (?, ?, ?, ?)').run(
      wanted,
      fails,
      iso(now),
      lockedUntil,
    );
  }
  return lockedUntil
    ? { locked: true, minutes: LOCK_MINUTES, fails }
    : { locked: false, minutes: 0, fails };
}

/** A right password: the count goes away. */
function clear(db, email) {
  db.prepare('DELETE FROM LoginAttempt WHERE Email = ?').run(key(email));
}

/** The sentence the page shows while a lock is on. */
const lockedMessage = (minutes) => `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;

module.exports = { MAX_FAILS, LOCK_MINUTES, lockState, recordFailure, clear, lockedMessage };
