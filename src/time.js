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

module.exports = {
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
};
