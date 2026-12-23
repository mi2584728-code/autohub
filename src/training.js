'use strict';
/**
 * 196: one training note per role.
 *
 * A person is handed a login and left alone with it. The note says what the
 * role is for, where the day starts, and what the server will refuse, in that
 * order, because the refusals are the part that wastes somebody's morning.
 *
 * The can and cannot lists are not written here: they are drawn from
 * src/permissions.js, the same matrix the guards follow, so a page cannot
 * promise something the server refuses.
 */
const { CAPABILITIES } = require('./permissions');

/* The meta row ("change nothing at all") is not a thing a person does, so it is
   not on a training note. */
const REAL = CAPABILITIES.filter((row) => row.roles.length > 0);

const GUIDES = [
  {
    key: 'admin',
    role: 'admin',
    label: 'Admin',
    who: 'You run every branch.',
    intro:
      'Everything the shop does happens through this console, and you are the only person who sees all of it: the stock in every branch, the money, the staff accounts and the log of who changed what.',
    start: [
      { href: '/staff', label: 'The dashboard', note: 'Who is on duty, what is due, and the numbers for every branch.' },
      { href: '/staff/cars', label: 'The cars', note: 'Add a car, fix a price, or take one off the catalogue.' },
      { href: '/admin/users', label: 'The staff accounts', note: 'One login per person. The role on the account decides what they can do.' },
      { href: '/staff/inventory', label: 'The stock', note: 'Move a car between branches, and print the count sheet for a branch.' },
      { href: '/staff/reports', label: 'The reports', note: 'The books, and the file each report leaves behind.' },
    ],
    watch: 'Nothing in the console is closed to you, so the care is on your side: a sale that was recorded keeps its record, a removed car waits in the deleted list, and a branch closes instead of disappearing.',
  },
  {
    key: 'manager',
    role: 'manager',
    label: 'Manager',
    who: 'You read the numbers, and you keep your branch\'s cars right.',
    intro:
      'The reports, the money, the stock and its ageing, and what changed are all yours to read. You also edit the cars in your branch and their photos. Everything else - a sale, a transfer, a cancellation - is refused by the server.',
    start: [
      { href: '/staff', label: 'The dashboard', note: 'The day in one screen: stock, sales this month, the funnel and what is due.' },
      { href: '/staff/cars', label: 'The cars', note: 'Your branch\'s stock: a price, a photo, a description.' },
      { href: '/staff/reports', label: 'The reports', note: 'Every report, with the file it leaves behind when you take one.' },
      { href: '/staff/inventory', label: 'The stock', note: 'What is on the floor in each branch and how long it has been standing.' },
      { href: '/staff/activity', label: 'What changed', note: 'Who did what, and when.' },
    ],
    watch: 'The server refuses every write except the cars: an edit or a photo in your branch goes through, a sale or a transfer does not. If a button is missing it is because the action would fail.',
  },
  {
    key: 'employee',
    role: 'employee',
    label: 'Sales employee',
    who: 'You work one branch: your own.',
    intro:
      'The console shows you your branch and nothing else. That is deliberate: two branches side by side is how a price gets quoted twice, differently.',
    start: [
      { href: '/staff', label: 'The dashboard', note: 'Your branch, the cars in it, and the day ahead.' },
      { href: '/staff/cars', label: 'The cars', note: 'What you have, what it costs, and the one you are about to sell.' },
      { href: '/staff/sales/new', label: 'Record a sale', note: 'The customer, the car and the money, in one form.' },
      { href: '/staff/test-drives', label: 'The test drives', note: 'Who is coming in, and when.' },
      { href: '/staff/inventory/count', label: 'The count sheet', note: 'Print it, walk the floor, tick what you see, save it.' },
    ],
    watch: 'The stock of another branch, the staff accounts and the exports permission are not yours. Asking an admin is the right move, not a workaround.',
  },
  {
    key: 'demo',
    role: null,
    label: 'Read-only tour',
    who: 'A tour login: every page open, nothing saved.',
    intro:
      'This login is for showing the console to somebody: a customer, an interviewer, a new hire. It opens every page and the server refuses every write, so nothing on the demo data changes while somebody clicks around.',
    start: [
      { href: '/staff', label: 'The dashboard', note: 'The whole shop in one screen.' },
      { href: '/staff/reports', label: 'The reports', note: 'What the books look like, without taking a file.' },
      { href: '/staff/inventory', label: 'The stock', note: 'The floor, the transfers and the count sheet.' },
    ],
    watch: 'Nothing you press here will be saved, so do not use it to record a real sale.',
  },
];

/**
 * The rows of the matrix this role may do, and the ones it may not.
 *
 * The read-only tour may open the pages but not the actions behind them, so for
 * it every write lands in the "may not" list even though the matrix lets it
 * reach the page. A manager carries out the writes the guard actually allows -
 * the cars, a sale, a discount approval - and nothing else on the list.
 */
function capabilitiesFor(role) {
  if (!role) return { can: REAL.filter((row) => !row.write), cannot: REAL.filter((row) => row.write) };
  if (role === 'manager') {
    return {
      can: REAL.filter((row) => !row.write || row.managerWrite),
      cannot: REAL.filter((row) => row.write && !row.managerWrite),
    };
  }
  return {
    can: REAL.filter((row) => row.roles.includes(role)),
    cannot: REAL.filter((row) => !row.roles.includes(role)),
  };
}

module.exports = { GUIDES, capabilitiesFor };
