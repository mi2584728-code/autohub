'use strict';
/**
 * 443: the message that confirms a test drive, ready to send from WhatsApp.
 *
 * The app does not send anything. There is no WhatsApp Business account behind
 * the demo, and a page that claimed to have messaged a customer would be lying
 * about the one thing the customer would notice. What it does instead is build
 * the message and the link, so the person at the desk taps once and the words
 * are already right - the car, the branch and the time are read from the booking
 * rather than typed again.
 *
 * The number is turned into the international form WhatsApp expects, which for
 * an Egyptian number means swapping the leading zero for the country code.
 */

const { translateText } = require('./i18n');

/** A number wa.me will accept: digits only, with the country code. */
function waNumber(phone, country = '20') {
  let digits = String(phone == null ? '' : phone).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith(country) && digits.length >= country.length + 9) return digits;
  if (digits.startsWith('0')) return country + digits.slice(1);
  if (digits.length <= 10) return country + digits;
  return digits;
}

/**
 * The confirmation, in the language the page is in.
 * @param booking { customer, brand, model, when, branch }
 */
function confirmMessage(booking, lang = 'en') {
  const { customer, brand, model, when, branch } = booking;
  /* The branch name already starts with the showroom's name - "Auto Hub
     Alexandria" - so the sentence says it once. Prefixed, the customer read
     "this is Auto Hub Auto Hub Alexandria". */
  if (lang === 'ar') {
    return `أهلاً ${customer}، معك ${translateText(branch)}. تجربة القيادة في ${brand} ${model} محجوزة في ${when}. رد هنا لو حبيت تغيّر الموعد أو تلغيه.`;
  }
  return `Hello ${customer}, this is ${branch}. Your test drive in the ${brand} ${model} is booked for ${when}. Reply here if you need to change it or cancel.`;
}

/** The link that opens WhatsApp with the message filled in. */
function confirmLink(booking, lang = 'en') {
  const number = waNumber(booking.phone);
  if (!number) return '';
  return `https://wa.me/${number}?text=${encodeURIComponent(confirmMessage(booking, lang))}`;
}

module.exports = { waNumber, confirmMessage, confirmLink };
