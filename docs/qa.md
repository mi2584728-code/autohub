
## Rules learned from real defects

- **A formatting change is tested on the path that uses it, not on the page it lives in.**
  Putting a non-breaking space between a date and its time kept them together but
  broke the Arabic date translator, and the confirmation message went back to
  "Tue, 15 Dec 2026". The page still looked right; only booking a test drive showed it.
  After any change to a formatter, run the flow that formats.
- **A text translator that matches a whole node misses a phrase inside a longer
  sentence.** A price-history line stayed "EGP 780,000" on an Arabic page because
  the node held two amounts and an arrow. Amounts and dates that get translated
  must each be their own element.
- **Check a glyph in the direction it will be read.** A right arrow means "back"
  in RTL; the price-drop line uses the direction-appropriate glyph and repeats the
  meaning in words for a screen reader.
- **A component hidden by a media query is not verified by a screenshot below that
  breakpoint.** The demo badge was absent at 390 and clipped at 1280.
