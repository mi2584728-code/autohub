'use strict';
/**
 * 491: the headers every page is sent with, in one list.
 *
 * The list lives here rather than inline in the request handler so the page that
 * explains them and the code that sends them cannot drift apart: the handler
 * loops over this array, the page prints it, and a test reads a real response
 * and fails if any header here is missing or carries another value.
 */
const SENT = [
  [
    'X-Content-Type-Options',
    'nosniff',
    'Stops a browser guessing that a file is a script when the server said it was text or an image.',
  ],
  [
    'X-Frame-Options',
    'SAMEORIGIN',
    'Stops another site putting this one in a frame and dressing it up as its own page.',
  ],
  /* 445: the parts counter reads a job card with the camera where the browser can
     read a barcode, so the camera is allowed for this site and nothing else is.
     Before that page existed there was no reason to send this header at all. */
  [
    'Permissions-Policy',
    'camera=(self), microphone=()',
    'Lets this site ask for the camera - the parts counter reads a job card barcode - and refuses the microphone and every other feature to anything embedded here.',
  ],
];

/**
 * The headers a full set would carry and this app does not send, each with the
 * reason. They are listed rather than hidden: a check page that only shows what
 * passes is a page nobody can use.
 */
const NOT_SENT = [
  [
    'Content-Security-Policy',
    'Every page carries inline style and script blocks, so a policy needs a nonce threaded through the templates first. Adding one now would break the pages it is meant to protect.',
  ],
  [
    'Strict-Transport-Security',
    'Set by the host on the https service, not by the app. The app has no way to know whether it is being served over https.',
  ],
  [
    'Referrer-Policy',
    'Nothing here links out with a token in the address, but a no-referrer policy is still missing.',
  ],
];

module.exports = { SENT, NOT_SENT };
