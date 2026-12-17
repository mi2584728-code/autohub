'use strict';
/**
 * 198: a read-only login is shown what it can use.
 *
 * The server already refuses every write from a manager or the tour login (186,
 * 187), but the pages went on offering the buttons: a delete beside every car,
 * a save on the count sheet. A refused button is worse than a missing one - the
 * person presses it, the page reloads, and nothing says why.
 *
 * The transform is a tag walk, not a regular expression over the whole page:
 * a form here can wrap a table whose rows hold forms of their own, and cutting
 * at the first closing tag would tear the page apart. Every POST form becomes a
 * plain block, keeping all of its content, and every button inside it is
 * disabled rather than deleted, so a read-only person can still read, print and
 * copy what the block holds. Forms that only set a preference - the language,
 * the theme, the branch being looked at, the way out - are left alone, because
 * those are theirs to change.
 */
const KEEPS = ['/logout', '/language', '/theme', '/branch', '/staff/branch'];

/* A link to a page whose purpose is to write something is not offered either:
   an add, an edit, an import, the deleted list with its restore buttons. The
   test is the last segment of the path rather than a list of whole addresses,
   so a new import or edit page anywhere in the console is covered the day it is
   written instead of the day somebody remembers this file. */
const WRITE_SEGMENTS = ['new', 'edit', 'import', 'deleted', 'restore', 'add', 'create', 'bulk'];
const WRITE_PAGES = [/^\/staff\/cars\/\d+\/edit$/, /^\/staff\/sales\/\d+\/edit$/];

function isWriteTarget(target, keep) {
  const path = String(target || '').split('?')[0].replace(/\/+$/, '');
  /* A role that may write somewhere keeps the way in to it: a manager edits the
     cars, so the Edit link is theirs to follow. */
  if (keep && keep(path)) return false;
  if (WRITE_PAGES.some((pattern) => pattern.test(path))) return true;
  const last = path.split('/').filter(Boolean).pop() || '';
  return WRITE_SEGMENTS.includes(last);
}

function isKept(action) {
  return KEEPS.includes(String(action || '').split('?')[0]);
}

function isWriteForm(tag, keep) {
  const method = /method="([^"]*)"/i.exec(tag);
  if (!method || method[1].toLowerCase() !== 'post') return false;
  const action = /action="([^"]*)"/i.exec(tag);
  const target = action && action[1];
  if (isKept(target)) return false;
  /* A form whose action this role may post to stays exactly as it is. */
  if (keep && keep(target)) return false;
  return true;
}

function stripWriteForms(html, keep) {
  if (typeof html !== 'string' || html.indexOf('<form') === -1) return html;

  const out = [];
  const open = [];
  let insideWrite = 0;
  const tagRe = /<\/?form\b[^>]*>|<button\b[^>]*>|<input\b[^>]*>/gi;
  let last = 0;
  let match;
  while ((match = tagRe.exec(html))) {
    out.push(html.slice(last, match.index));
    const tag = match[0];
    if (/^<\/form/i.test(tag)) {
      const stripped = open.pop();
      if (stripped) {
        insideWrite -= 1;
        out.push('</div>');
      } else {
        out.push(tag);
      }
    } else if (/^<form/i.test(tag)) {
      const stripped = isWriteForm(tag, keep);
      open.push(stripped);
      if (stripped) {
        insideWrite += 1;
        out.push('<div class="read-only-block">');
      } else {
        out.push(tag);
      }
    } else if (insideWrite > 0 && /^<button/i.test(tag)) {
      out.push(tag.includes('disabled') ? tag : tag.replace('<button', '<button disabled'));
    } else if (insideWrite > 0 && /^<input/i.test(tag) && /type="submit"/i.test(tag)) {
      out.push(tag.includes('disabled') ? tag : tag.replace('<input', '<input disabled'));
    } else {
      out.push(tag);
    }
    last = match.index + tag.length;
  }
  out.push(html.slice(last));

  return out
    .join('')
    .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, (link) => {
      const href = /href="([^"]*)"/i.exec(link);
      if (!href) return link;
      const target = href[1].split('?')[0];
      return isWriteTarget(target, keep) ? '' : link;
    });
}

module.exports = { stripWriteForms, isWriteTarget, KEEPS, WRITE_SEGMENTS, WRITE_PAGES };
