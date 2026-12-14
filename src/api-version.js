/**
 * The version of the JSON API, in one place.
 *
 * Every answer under /api carries this value as `apiVersion`, so a client can
 * pin what it was written against and notice when it moves. It lives here and
 * nowhere else: a literal copied into a route is how two versions end up live
 * at once.
 */
const API_VERSION = '1.0';

module.exports = { API_VERSION };
