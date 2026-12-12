# Auto Hub - development list

Working list for this repository. Every item is numbered so a session can stop
and resume without losing its place. `[x]` means done and seen on the live site
at 1440 and 390; `[ ]` means still to do; `[!]` means it needs something this
machine cannot give (a real handset, a paid service, or the owner's decision).

The demo runs on a free Render instance, so the first request after a quiet
spell can take the better part of a minute. Nothing in this list may spend
money or publish anything without the owner's yes.


## The catalogue and the car pages

[x] 1. Collapse the filter column behind one button on a phone
[ ] 2. Remember the last filter set per visitor
[ ] 3. A compare tray that holds three cars side by side
[ ] 4. A price history line on a car page when the price changed
[ ] 5. Sort by newest arrival as the default for a returning visitor
[ ] 6. A 'similar cars' strip at the foot of a car page
[ ] 7. A gallery that opens the photos full screen with a swipe
[ ] 8. A 360 view built from a sequence of photos when they exist
[ ] 9. A badge for cars that sat in stock longer than sixty days
[ ] 10. A share button that copies a clean link with no filter state
[ ] 11. A printable spec sheet for one car
[ ] 12. An empty-state that offers to clear the filters in one tap
[ ] 13. A count of how many cars match the filters, next to the filters button
[ ] 14. Sticky filters on wide screens so the list scrolls under them
[ ] 15. A grid and list switch that survives a reload


## Selling, test drives and invoices

[ ] 16. A test-drive booking that shows the branch's open hours
[ ] 17. A reminder mail the day before a booked test drive
[ ] 18. A cancel and reschedule path for the customer, not only staff
[ ] 19. An instalment calculator that shows the total paid over the term
[ ] 20. A printable invoice with the branch stamp area
[ ] 21. A deposit step that records the amount and the balance
[ ] 22. A receipt for a part payment
[ ] 23. A sales funnel count on the dashboard (enquiries, drives, sales)
[ ] 24. A hold on a car for a customer for a set number of hours
[ ] 25. A queue so two staff cannot sell the same car at once
[ ] 26. A service history timeline on the car page for the customer
[!] 27. Payment collection, which needs the owner's decision and a paid provider


## Staff, branches and permissions

[ ] 28. A branch switcher that keeps the choice between pages
[ ] 29. A per-branch stock count on the dashboard
[ ] 30. A role matrix page that lists what each role may do
[ ] 31. An audit line on every edit: who, when, what changed
[ ] 32. A staff activity feed for the last day
[ ] 33. A soft delete for a car with a restore, instead of a hard delete
[ ] 34. A guard so a staff account cannot delete a sale
[ ] 35. A password change screen inside the app
[ ] 36. A session list that shows where the account is signed in


## Reports and numbers

[ ] 37. A revenue chart by month on the reports page
[ ] 38. A stock ageing table
[ ] 39. A top-ten slow movers list
[ ] 40. An export of any report to CSV
[ ] 41. An export of any report to PDF, matching the existing PDF style
[ ] 42. A print stylesheet for every report
[ ] 43. A comparison of two months side by side
[ ] 44. A per-branch revenue split
[ ] 45. A count of test drives that turned into a sale


## The interface

[ ] 46. A dark and light switch that remembers the choice on the server, not only the browser
[ ] 47. A larger tap target audit on every button under 40 pixels
[ ] 48. A focus ring that is visible on the dark theme
[ ] 49. Keyboard navigation through the car grid
[ ] 50. A skip link to the main content
[ ] 51. A loading skeleton for the car grid instead of a spinner
[ ] 52. A toast that names what was saved, with an undo where it is safe
[ ] 53. A confirmation dialog written in the app's own style, not the browser's
[ ] 54. Right-to-left fixes in the tables and the invoice
[ ] 55. A font that renders Arabic numerals consistently across systems
[ ] 56. An error page that matches the site instead of a bare stack trace


## The demo experience

[!] 57. The keep-alive workflow is committed but GitHub Actions has never run it; the owner has to enable it or accept the cold start
[ ] 58. A one-page 'what to click in five minutes' sheet linked from the top
[ ] 59. A demo banner that says the data is sample data
[ ] 60. A reset button that says how long the reset takes
[ ] 61. A 'cold start' note that appears only while the server is waking
[ ] 62. Sample photos that load fast on a phone connection
[ ] 63. A seeded dataset that covers every status, so no screen is empty
[ ] 64. A guest login that lands on a read-only dashboard


## The API and the code

[ ] 65. A test suite that covers the ten documented endpoints
[ ] 66. A check that the API and the pages agree on the car status rules
[ ] 67. A rate limit note in the API docs
[ ] 68. A version field in the API response
[ ] 69. A schema diagram that matches the SQL file exactly
[ ] 70. A single source of truth for the status list, used by the pages and the API
[ ] 71. A migration file for every schema change
[ ] 72. A seed script that can be run twice without duplicating rows
[ ] 73. An index review on the queries the reports page runs
[ ] 74. A cache header on the static files
[ ] 75. A health endpoint that also reports the database state


## Documents and the repository

[ ] 76. A README section that maps each screen to the requirement it answers
[ ] 77. A screenshot in the README taken from the live demo
[ ] 78. A short changelog per round
[ ] 79. The walkthrough video linked from the README
[ ] 80. An English and an Arabic run guide kept in step
[ ] 81. A CONTRIBUTING note naming the team roles
[!] 82. The team's names and the course wording, which need the owner's approval
[!] 83. A public description of the project written in the owner's voice


## Phone, PWA and offline

[ ] 84. An install prompt that appears once and can be dismissed for good
[ ] 85. An offline page that explains what still works
[ ] 86. A cache-first strategy for the shell and network-first for the data
[ ] 87. A safe-area inset under the bottom bar
[ ] 88. A landscape layout for the dashboard tables
[!] 89. Test the install on a real handset, not only in a resized window
[ ] 90. A check that the manifest icons exist at every declared size
