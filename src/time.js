'use strict';
/**
 * Time in this app, in one place.
 *
 * What is stored. Every moment is written by nowString() (src/cars.js) as
 * 'YYYY-MM-DD HH:MM' on the server's own clock, and the server runs on UTC, so
 * a stored value is a UTC instant with no zone marker written beside it. This
 * module reads those strings back as UTC, deliberately, and that assumption is
 * the whole contract: a row written by anything else (a hand-typed seed time,
 * an imported sheet) is still read as UTC.
 *
 * What is shown. Every time and date a person reads is rendered in Africa/Cairo,
 * from this module, through Intl so the summer daylight-saving hour is right too
 * (Cairo moves to +3 from the last Friday in April to the last Thursday in
 * October). Two hours of error on a shift start is the difference between an
 * honest timesheet and a staff member accused of lying about their hours.
 *
 * A date with no time on it ('2026-12-15', a shift-note day, a month key) is a
 * calendar day, not an instant, and is never shifted.
 */
const ZONE = 'Africa/Cairo';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A stored value as a real instant, or null when it is not a date at all. */
function asDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (DATE_ONLY.test(text)) {
    /* A calendar day: pin it at noon UTC so no zone can move it to another day,
       and every formatter below prints the day it says. */
    const [year, month, day] = text.split('-').map(Number);
    const pinned = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    return Number.isNaN(pinned.getTime()) ? null : pinned;
  }
  const iso = text.replace(' ', 'T');
  const zoned = /[Zz]$|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  const date = new Date(zoned);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isDateOnly(value) {
  return typeof value === 'string' && DATE_ONLY.test(value.trim());
}

/** 'Tue, 15 Dec 2026, 1:40 pm' in Cairo. */
function formatDateTime(value) {
  const date = asDate(value);
  if (!date) return '-';
  const text = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
  /* The date and its time belong on one line: a confirmation that ends the
     first line at the year and starts the next at "pm" reads as if the time
     went missing. */
  return text.replace(/, (\d{1,2}:)/, ',\u00A0$1');
}

/** '1:40 pm' in Cairo. */
function formatTime(value) {
  const date = asDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/** '15 Dec 2026' in Cairo. */
function formatDate(value) {
  const date = asDate(value);
  if (!date) return '-';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** 'Dec 2026' in Cairo. */
function formatMonth(value) {
  const date = asDate(value);
  if (!date) return value;
  return new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, month: 'short', year: 'numeric' }).format(date);
}

/** Today's calendar day in Cairo, as 'YYYY-MM-DD'. A note written at 00:30
 *  belongs to that day, not to the UTC day that is still yesterday. */
function today(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parts;
}

/** The last `days` Cairo days, oldest first, today included.
 *  A chart drawn at 00:30 must end on the day the person is living in, not on
 *  the UTC day that is still yesterday. */
function lastDays(days, now = new Date()) {
  const count = Math.max(1, Math.round(Number(days) || 7));
  const out = [];
  const base = new Date(`${today(now)}T12:00:00Z`);
  for (let back = count - 1; back >= 0; back -= 1) {
    const date = new Date(base);
    date.setUTCDate(date.getUTCDate() - back);
    out.push(date.toISOString().slice(0, 10));
  }
  return out;
}

/** A moment as the Cairo calendar day it happened on, 'YYYY-MM-DD'. */
function isoDate(value) {
  const date = asDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** The month a moment falls in, in Cairo, as 'YYYY-MM'. */
function monthOf(value) {
  const date = asDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit' })
    .format(date)
    .slice(0, 7);
}


/* ---------------------------------------------------------------------------
 * Wall-clock values: a time a person typed in, not a moment that happened.
 *
 * A test drive is booked for 3:00 pm at the shop, and a service job is due on
 * the 20th. Those are read back exactly as written, because 3:00 pm means three
 * in the afternoon at the branch, not a UTC instant to be converted. Reading
 * them as UTC would move every appointment two hours later in summer, which is
 * the same defect wearing the other coat.
 */
const WALL = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

function wallDate(value) {
  const match = WALL.exec(String(value === null || value === undefined ? '' : value).trim());
  if (!match) return null;
  const [, y, mo, d, h = '0', mi = '0', sec = '0'] = match;
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(sec)));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** 'Tue, 15 Dec 2026, 3:00 pm' for a wall-clock value, unchanged. */
function formatWallDateTime(value) {
  const date = wallDate(value);
  if (!date) return '-';
  const text = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
  return text.replace(/, (\d{1,2}:)/, ',\u00A0$1');
}

/** '15 Dec 2026' for a wall-clock value. */
function formatWallDate(value) {
  const date = wallDate(value);
  if (!date) return '-';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

/** The day a wall-clock value names, as 'YYYY-MM-DD'. */
function wallDay(value) {
  const date = wallDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}


/* ---------------------------------------------------------------------------
 * Month and day windows, in Cairo.
 *
 * A report that groups by month has to group by the Cairo month: a sale at
 * 00:30 on the 1st is stored as 22:30 on the last day of the month before, and
 * a plain substr() on the stored string files it in the wrong month - which is
 * money in the wrong bucket. These helpers give the UTC bounds of a Cairo month
 * (or day), DST and all, so a query can ask ">= start AND < end".
 */
function offsetMinutesAt(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONE,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  const asIfUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour) % 24,
    Number(parts.minute),
    Number(parts.second),
  );
  return (asIfUtc - date.getTime()) / 60000;
}

/** The instant of a Cairo wall clock, as a Date. */
function zonedToUtc(year, month, day, hour = 0, minute = 0) {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  let stamp = naive;
  for (let pass = 0; pass < 2; pass += 1) stamp = naive - offsetMinutesAt(new Date(stamp)) * 60000;
  return new Date(stamp);
}

/** A Date as the app stores it: 'YYYY-MM-DD HH:MM' in UTC. */
function stored(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(
    date.getUTCHours(),
  )}:${pad(date.getUTCMinutes())}`;
}

/** 'YYYY-MM' to the stored UTC bounds of that Cairo month: start included, end excluded. */
function monthWindow(monthKey) {
  const [year, month] = String(monthKey).split('-').map(Number);
  const next = month === 12 ? [year + 1, 1] : [year, month + 1];
  return { start: stored(zonedToUtc(year, month, 1)), end: stored(zonedToUtc(next[0], next[1], 1)) };
}

/** 'YYYY-MM-DD' to the stored UTC bounds of that Cairo day. */
function dayWindow(dayKey) {
  const [year, month, day] = String(dayKey).split('-').map(Number);
  const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
  return {
    start: stored(zonedToUtc(year, month, day)),
    end: stored(zonedToUtc(nextDay.getUTCFullYear(), nextDay.getUTCMonth() + 1, nextDay.getUTCDate())),
  };
}

/** The last `count` Cairo months, oldest first, as windows with their key. */
function monthWindows(count, now = new Date()) {
  const current = monthOf(now);
  const [year, month] = current.split('-').map(Number);
  const windows = [];
  for (let back = count - 1; back >= 0; back -= 1) {
    const index = month - 1 - back;
    const y = year + Math.floor(index / 12);
    const m = ((index % 12) + 12) % 12 + 1;
    const key = `${y}-${String(m).padStart(2, '0')}`;
    windows.push({ key, ...monthWindow(key) });
  }
  return windows;
}

module.exports = {
  lastDays,
  ZONE,
  asDate,
  isDateOnly,
  formatDateTime,
  formatTime,
  formatDate,
  formatMonth,
  isoDate,
  formatWallDateTime,
  formatWallDate,
  wallDay,
  today,
  monthOf,
  monthWindow,
  dayWindow,
  monthWindows,
  stored,
  zonedToUtc,
};
