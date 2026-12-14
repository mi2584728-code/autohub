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

/** What the API accepts for the same idea, kept lowercase as it always was. */
const API_ANY_STATUS = 'all';

function isCarStatus(value) {
  return CAR_STATUSES.includes(String(value));
}

module.exports = { CAR_STATUSES, ANY_STATUS, API_ANY_STATUS, isCarStatus };
