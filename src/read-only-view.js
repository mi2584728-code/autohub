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

/* A link to a page whose only purpose is to write something: an add or an edit
   page is a form the person cannot submit, so the link is not offered either.
   Reading pages are untouched. */
const WRITE_PAGES = [/\/staff\/cars\/new$/, /\/staff\/cars\/\d+\/edit$/, /\/staff\/sales\/new$/, /\/admin\/users\/new$/];

function isKept(action) {
  return KEEPS.includes(String(action || '').split('?')[0]);
}

function isWriteForm(tag) {
  const method = /method="([^"]*)"/i.exec(tag);
  if (!method || method[1].toLowerCase() !== 'post') return false;
  const action = /action="([^"]*)"/i.exec(tag);
  return !isKept(action && action[1]);
}

function stripWriteForms(html) {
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
      const stripped = isWriteForm(tag);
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
      return WRITE_PAGES.some((pattern) => pattern.test(target)) ? '' : link;
    });
}

module.exports = { stripWriteForms, KEEPS, WRITE_PAGES };
