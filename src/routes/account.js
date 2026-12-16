'use strict';
/**
 * The signed-in person's own settings: changing a password.
 *
 * Both a customer and a staff member use the same screen; which table the new
 * hash goes into is decided by the role on the session, never by the form.
 */
const ui = require('../ui');
const { requireAnyUser } = require('../auth');
const { hashPassword, verifyPassword } = require('../auth');
const { logUserActivity } = require('../activity');
const { checkPassword, MIN_LENGTH } = require('../passwords');

const MIN_LENGTH_HINT = MIN_LENGTH;

function passwordPage(ctx, errors = {}) {
  const body = `
  <section class="card">
    <div class="card-head"><h2>Change your password</h2></div>
    <p class="muted">At least ${MIN_LENGTH_HINT} characters, mixing letters with numbers or a symbol.</p>
    ${errors.general ? `<p class="form-error">${ui.h(errors.general)}</p>` : ''}
    <form method="post" action="/password" class="form">
      ${ui.csrfField(ctx)}
      <label class="field"><span>Current password</span>
        <input class="input" type="password" name="current" autocomplete="current-password" required>
        ${errors.current ? `<span class="field-error">${ui.h(errors.current)}</span>` : ''}
      </label>
      <label class="field"><span>New password</span>
        <input class="input" type="password" name="next" autocomplete="new-password" minlength="${MIN_LENGTH}" required>
        ${errors.next ? `<span class="field-error">${ui.h(errors.next)}</span>` : ''}
      </label>
      <label class="field"><span>New password again</span>
        <input class="input" type="password" name="confirm" autocomplete="new-password" minlength="${MIN_LENGTH}" required>
        ${errors.confirm ? `<span class="field-error">${ui.h(errors.confirm)}</span>` : ''}
      </label>
      <button class="btn btn-primary" type="submit">Save the new password</button>
    </form>
  </section>`;
  const layout = ctx.user.role === 'customer' ? ui.layout : ui.staffLayout;
  return ctx.html(layout(ctx, { title: 'Password', body, active: '/password' }));
}

function changePassword(ctx) {
  const db = ctx.db;
  const user = ctx.user;
  const current = String(ctx.body.current || '');
  const next = String(ctx.body.next || '');
  const confirm = String(ctx.body.confirm || '');
  const errors = {};

  const stored =
    user.role === 'customer'
      ? db.prepare('SELECT Password FROM Customer WHERE CustomerID = ?').get(user.id)
      : db.prepare('SELECT Password FROM StaffAccount WHERE EmployeeID = ?').get(user.id);
  if (!stored || !verifyPassword(current, stored.Password)) {
    errors.current = 'That is not your current password.';
  }
  if (next.length < MIN_LENGTH_HINT) {
    errors.next = `Use at least ${MIN_LENGTH_HINT} characters.`;
  } else if (next === current) {
    errors.next = 'The new password is the same as the old one.';
  } else {
    // 176: length alone let "12345678" through. The check says which rule the
    // password broke, so the person knows what to change.
    const verdict = checkPassword(next, { name: user.name, email: user.email });
    if (!verdict.ok) errors.next = verdict.message;
  }
  if (next !== confirm) {
    errors.confirm = 'The two new passwords do not match.';
  }
  if (Object.keys(errors).length) {
    return passwordPage(ctx, errors);
  }

  const hash = hashPassword(next);
  if (user.role === 'customer') {
    db.prepare('UPDATE Customer SET Password = ? WHERE CustomerID = ?').run(hash, user.id);
  } else {
    db.prepare('UPDATE StaffAccount SET Password = ? WHERE EmployeeID = ?').run(hash, user.id);
  }
  logUserActivity(db, user, 'Password changed', `Password changed by ${user.name}`);
  ctx.flash('success', 'Your password has been changed.');
  return ctx.redirect(user.role === 'customer' ? '/account' : '/staff');
}

module.exports = function registerAccount(app) {
  app.get('/password', requireAnyUser(passwordPage));
  app.post('/password', requireAnyUser(changePassword));
};
