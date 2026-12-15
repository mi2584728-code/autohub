'use strict';
/**
 * 176: how strong a chosen password is, said in a way a person can act on.
 *
 * A length rule alone lets "12345678" and "aaaaaaaa" through. This asks for a
 * mix of kinds of characters, refuses the handful of passwords everyone tries
 * first, and refuses anything built out of the person's own name or email - and
 * it says which of those it is, because "choose a stronger password" tells
 * nobody what to change.
 */

const MIN_LENGTH = 8;
const MAX_LENGTH = 200;

/** The passwords a stranger tries first. Compared in lower case. */
const COMMON = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwertyui',
  'qwerty123',
  'iloveyou',
  'admin123',
  'welcome1',
  'letmein1',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'abc12345',
  'passw0rd',
  'p@ssw0rd',
  '11111111',
  '00000000',
  'aaaaaaaa',
]);

const kinds = (password) => {
  let count = 0;
  if (/[a-z]/.test(password)) count += 1;
  if (/[A-Z]/.test(password)) count += 1;
  if (/[0-9]/.test(password)) count += 1;
  if (/[^A-Za-z0-9]/.test(password)) count += 1;
  return count;
};

/** True when the password is one character repeated: "aaaaaaaa", "11111111". */
const isOneRepeated = (password) => new Set(password).size === 1;

/** True when it runs up or down the keyboard or the alphabet: "12345678", "abcdefgh". */
const isASequence = (password) => {
  const lower = password.toLowerCase();
  let up = true;
  let down = true;
  for (let index = 1; index < lower.length; index += 1) {
    const step = lower.charCodeAt(index) - lower.charCodeAt(index - 1);
    if (step !== 1) up = false;
    if (step !== -1) down = false;
  }
  return up || down;
};

/**
 * The verdict on a password.
 *
 * Returns { ok: true } or { ok: false, message } where the message names the one
 * thing to change. The caller shows the message as it is.
 */
function checkPassword(password, { name = '', email = '' } = {}) {
  const value = String(password || '');
  if (value.length < MIN_LENGTH) {
    return { ok: false, message: `Use at least ${MIN_LENGTH} characters.` };
  }
  if (value.length > MAX_LENGTH) {
    return { ok: false, message: `Keep it under ${MAX_LENGTH} characters.` };
  }
  if (isOneRepeated(value)) {
    return { ok: false, message: 'That is the same character over and over. Mix in a few others.' };
  }
  if (isASequence(value)) {
    return { ok: false, message: 'That runs straight along the keyboard or the alphabet. Break it up.' };
  }
  if (COMMON.has(value.toLowerCase())) {
    return { ok: false, message: 'That is one of the first passwords anyone tries. Pick something else.' };
  }

  // The person's own name or email is the next thing anyone tries. The email is
  // checked part by part: "mona.khaled@example.com" gives "mona" and "khaled",
  // and either one in the password is a bad sign.
  const handleParts = String(email || '')
    .split('@')[0]
    .toLowerCase()
    .split(/[^a-z\u0600-\u06FF0-9]+/)
    .filter((part) => part.length >= 3);
  const parts = String(name || '')
    .toLowerCase()
    .split(/[^a-z\u0600-\u06FF]+/)
    .filter((part) => part.length >= 3);
  for (const part of [...handleParts, ...parts]) {
    if (value.toLowerCase().includes(part)) {
      return { ok: false, message: 'That contains your own name or email. Pick something that is not about you.' };
    }
  }

  if (kinds(value) < 2) {
    return { ok: false, message: 'Mix letters with numbers or a symbol, so it is not one kind of character.' };
  }
  return { ok: true };
}

module.exports = { checkPassword, MIN_LENGTH, MAX_LENGTH };
