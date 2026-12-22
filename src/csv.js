/**
 * One CSV cell, safe to open in a spreadsheet.
 *
 * Two jobs. First, quoting: a cell that carries a comma, a quote or a line
 * break is wrapped in quotes and its own quotes are doubled, so the file keeps
 * one row per row.
 *
 * Second, a cell that starts with = + - @ or a tab is a formula to Excel,
 * Google Sheets and LibreOffice. A customer who types
 * =HYPERLINK("http://elsewhere","click here") into a name field would write a
 * live link into every export a staff member opens. A single quote in front
 * tells the spreadsheet to show the text and not run it. A plain number that
 * happens to start with a minus - an adjustment of -150, say - is left alone,
 * because it is a number and the reader should be able to add it up.
 */

const RISKY = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (RISKY.test(text) && !PLAIN_NUMBER.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

module.exports = { csvCell };
