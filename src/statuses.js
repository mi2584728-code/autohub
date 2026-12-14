'use strict';
/**
 * The car statuses, written once.
 *
 * The catalogue's filter, the staff console's filter and the JSON API all talk
 * about the same four states. When the list lived in three files, the API
 * quietly accepted anything: a client could ask for "Available " with a space
 * and get an empty page instead of an error. This module is the one place the
 * list is written, and everything that offers or accepts a status reads it.
 */
const CAR_STATUSES = ['Available', 'Reserved', 'Sold', 'In Maintenance'];

/** The value a filter uses for "do not filter". */
const ANY_STATUS = 'All';

/**
 * Idea 97: what a customer may browse.
 *
 * A sold car is not stock, so it does not belong in the catalogue a visitor
 * filters - but staff need it in their lists, which is why this is a separate
 * list rather than a change to CAR_STATUSES. A link to a sold car still opens
 * its page, so an invoice or an old message does not rot; the page says sold and
 * offers nothing to buy.
 */
const PUBLIC_STATUSES = ['Available', 'Reserved', 'In Maintenance'];

function isPublicStatus(value) {
  return PUBLIC_STATUSES.includes(String(value));
}

/** What the API accepts for the same idea, kept lowercase as it always was. */
const API_ANY_STATUS = 'all';

function isCarStatus(value) {
  return CAR_STATUSES.includes(String(value));
}

module.exports = { CAR_STATUSES, PUBLIC_STATUSES, ANY_STATUS, API_ANY_STATUS, isCarStatus, isPublicStatus };
