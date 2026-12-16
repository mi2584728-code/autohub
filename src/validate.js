'use strict';
/**
 * Input validation.
 *
 * Every value that comes from a form goes through this file before it reaches
 * the database, and every query uses bound parameters (never string
 * concatenation), so SQL injection is not possible. Values are also length
 * limited and HTML-escaped on output, which blocks stored XSS.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
const PHONE_RE = /^\+?[0-9][0-9\s\-()]{6,19}$/;

/* The ten Arabic-Indic digits, in order, so a typed figure can be read back. */
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

class Form {
  constructor(body = {}) {
    this.body = body;
    this.errors = {};
    this.values = {};
  }

  fail(field, message) {
    if (!this.errors[field]) this.errors[field] = message;
  }

  raw(field) {
    const value = this.body[field];
    if (Array.isArray(value)) return value[0] ?? '';
    return value === undefined || value === null ? '' : String(value);
  }

  /**
   * A number the way an Arabic page writes it, as a number this file can read.
   *
   * The staff forms show their figures in Arabic-Indic digits (٠-٩) like every
   * other number on the page, so a typed value arrives that way. Only the numeric
   * parsers call this: a description or a name keeps whatever digits the person
   * typed, because rewriting text is not this file's job.
   */
  numeric(field) {
    return this.raw(field)
      .trim()
      .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
      .replace(/[٬،]/g, '')
      .replace(/٫/g, '.');
  }

  /** Free text with a length limit. */
  text(field, label, { required = true, min = 1, max = 160 } = {}) {
    const value = this.raw(field).trim();
    this.values[field] = value;
    if (!value) {
      if (required) this.fail(field, `${label} is required.`);
      return '';
    }
    if (value.length < min) this.fail(field, `${label} must be at least ${min} characters.`);
    if (value.length > max) this.fail(field, `${label} must be at most ${max} characters.`);
    return value;
  }

  /** Whole number inside a range. */
  int(field, label, { required = true, min = -Infinity, max = Infinity } = {}) {
    const raw = this.numeric(field);
    this.values[field] = raw;
    if (!raw) {
      if (required) this.fail(field, `${label} is required.`);
      return null;
    }
    if (!/^-?\d+$/.test(raw)) {
      this.fail(field, `${label} must be a whole number.`);
      return null;
    }
    const value = Number(raw);
    if (value < min) this.fail(field, `${label} must be ${min} or more.`);
    if (value > max) this.fail(field, `${label} must be ${max} or less.`);
    return value;
  }

  /**
   * A vehicle identification number: 17 characters, letters and digits, and
   * never I, O or Q, because a VIN reader confuses them with 1 and 0.
   * Optional: most of the demo stock has no VIN recorded.
   */
  vin(field, label, { required = false } = {}) {
    const raw = this.raw(field).trim().toUpperCase().replace(/\s+/g, '');
    this.values[field] = raw;
    if (!raw) {
      if (required) this.fail(field, `${label} is required.`);
      return null;
    }
    if (raw.length !== 17 || !/^[A-HJ-NPR-Z0-9]{17}$/.test(raw)) {
      this.fail(field, `${label} must be 17 characters, letters and digits, without I, O or Q.`);
      return null;
    }
    return raw;
  }

  /** Money amount, two decimals at most. */
  money(field, label, { required = true, min = 0, max = 100000000 } = {}) {
    const raw = this.numeric(field).replace(/,/g, '');
    this.values[field] = raw;
    if (!raw) {
      if (required) this.fail(field, `${label} is required.`);
      return null;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
      this.fail(field, `${label} must be a positive amount, for example 1250000 or 1250000.50.`);
      return null;
    }
    const value = Number(raw);
    if (value < min) this.fail(field, `${label} must be at least ${min}.`);
    if (value > max) this.fail(field, `${label} is too large.`);
    return value;
  }

  /**
   * A signed money amount: an adjustment can be a charge or a credit, and the
   * sign is the whole point of the line. Still two decimals at most.
   */
  signedMoney(field, label, { required = true, min = -100000000, max = 100000000 } = {}) {
    const raw = this.numeric(field).replace(/,/g, '');
    this.values[field] = raw;
    if (!raw) {
      if (required) this.fail(field, `${label} is required.`);
      return null;
    }
    if (!/^-?\d+(\.\d{1,2})?$/.test(raw)) {
      this.fail(field, `${label} must be an amount, for example 500 or -500.`);
      return null;
    }
    const value = Number(raw);
    if (value === 0) {
      this.fail(field, `${label} cannot be zero.`);
      return null;
    }
    if (value < min) this.fail(field, `${label} must be at least ${min}.`);
    if (value > max) this.fail(field, `${label} is too large.`);
    return value;
  }

  /** A decimal number, for hours: 1.5 hours is a normal thing to charge for. */
  decimal(field, label, { required = true, min = 0, max = 10000 } = {}) {
    const raw = this.numeric(field).replace(/,/g, '');
    this.values[field] = raw;
    if (!raw) {
      if (required) this.fail(field, `${label} is required.`);
      return null;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
      this.fail(field, `${label} must be a number, for example 1.5.`);
      return null;
    }
    const value = Number(raw);
    if (value < min) this.fail(field, `${label} must be at least ${min}.`);
    if (value > max) this.fail(field, `${label} is too large.`);
    return value;
  }

  email(field, label) {
    const value = this.raw(field).trim().toLowerCase();
    this.values[field] = value;
    if (!value) {
      this.fail(field, `${label} is required.`);
      return '';
    }
    if (!EMAIL_RE.test(value)) this.fail(field, 'Enter a valid email address, for example name@example.com.');
    if (value.length > 150) this.fail(field, `${label} is too long.`);
    return value;
  }

  phone(field, label) {
    const value = this.raw(field).trim();
    this.values[field] = value;
    if (!value) {
      this.fail(field, `${label} is required.`);
      return '';
    }
    if (!PHONE_RE.test(value)) this.fail(field, `${label} must be a valid phone number.`);
    return value;
  }

  password(field, label, { min = 8 } = {}) {
    const value = this.raw(field);
    this.values[field] = '';
    if (!value) {
      this.fail(field, `${label} is required.`);
      return '';
    }
    if (value.length < min) this.fail(field, `${label} must be at least ${min} characters.`);
    if (value.length > 200) this.fail(field, `${label} is too long.`);
    return value;
  }

  oneOf(field, label, allowed, { required = true } = {}) {
    const value = this.raw(field).trim();
    this.values[field] = value;
    if (!value) {
      if (required) this.fail(field, `${label} is required.`);
      return '';
    }
    if (!allowed.includes(value)) this.fail(field, `Choose a valid ${label.toLowerCase()}.`);
    return value;
  }

  /**
   * Combines <input type="date"> and <input type="time"> into "YYYY-MM-DD HH:MM".
   */
  dateTime(dateField, timeField, label, { minDays = 0, maxDays = 120 } = {}) {
    const date = this.raw(dateField).trim();
    const time = this.raw(timeField).trim() || '10:00';
    this.values[dateField] = date;
    this.values[timeField] = time;
    if (!date) {
      this.fail(dateField, `${label} date is required.`);
      return '';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      this.fail(dateField, `${label} must be a valid date.`);
      return '';
    }
    if (!/^\d{2}:\d{2}$/.test(time)) {
      this.fail(timeField, 'Choose a valid time.');
      return '';
    }
    const value = `${date} ${time}`;
    const when = new Date(`${date}T${time}:00`);
    if (Number.isNaN(when.getTime())) {
      this.fail(dateField, `${label} must be a valid date.`);
      return '';
    }
    const now = new Date();
    const earliest = new Date(now.getTime() + minDays * 86400000);
    const latest = new Date(now.getTime() + maxDays * 86400000);
    if (when < earliest) this.fail(dateField, `${label} cannot be in the past.`);
    if (when > latest) this.fail(dateField, `${label} must be within ${maxDays} days from today.`);
    return value;
  }

  valid() {
    return Object.keys(this.errors).length === 0;
  }
}

/** 151/152: the digits of a phone number, so 0100 111 2233, +20 100 111 2233
 * and 01001112233 all compare equal. */
function phoneDigits(value) {
  const digits = String(value || '').replace(/[^0-9]/g, '');
  return digits.replace(/^00/, '').replace(/^20/, '').replace(/^0/, '');
}

module.exports = { Form, EMAIL_RE, PHONE_RE, phoneDigits };
