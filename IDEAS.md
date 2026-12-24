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
[x] 2. Remember the last filter set per visitor
[x] 3. A compare tray that holds three cars side by side
[x] 4. A price history line on a car page when the price changed
[x] 5. Sort by newest arrival as the default for a returning visitor
[x] 6. A similar cars strip at the foot of a car page
[x] 7. A gallery that opens the photos full screen with a swipe
[x] 8. A 360 view built from a sequence of photos when they exist
[x] 9. A badge for cars that sat in stock longer than sixty days
[x] 10. A share button that copies a clean link with no filter state
[x] 11. A printable spec sheet for one car
[x] 12. An empty-state that offers to clear the filters in one tap
[x] 13. A count of how many cars match the filters, next to the filters button
[x] 14. Sticky filters on wide screens so the list scrolls under them
[x] 15. A grid and list switch that survives a reload


## Selling, test drives and invoices

[x] 16. A test-drive booking that shows the branch's open hours
[x] 17. A reminder mail the day before a booked test drive (in the app, not by mail)
[x] 18. A cancel and reschedule path for the customer, not only staff
[x] 19. An instalment calculator that shows the total paid over the term
[x] 20. A printable invoice with the branch stamp area
[x] 21. A deposit step that records the amount and the balance
[x] 22. A receipt for a part payment
[x] 23. A sales funnel count on the dashboard (enquiries, drives, sales)
[x] 24. A hold on a car for a customer for a set number of hours
[x] 25. A queue so two staff cannot sell the same car at once
[x] 26. A service history timeline on the car page for the customer
[!] 27. Payment collection, which needs the owner's decision and a paid provider


## Staff, branches and permissions

[x] 28. A branch switcher that keeps the choice between pages
[x] 29. A per-branch stock count on the dashboard
[x] 30. A role matrix page that lists what each role may do
[x] 31. An audit line on every edit: who, when, what changed
[x] 32. A staff activity feed for the last day
[x] 33. A soft delete for a car with a restore, instead of a hard delete
[x] 34. A guard so a staff account cannot delete a sale
[x] 35. A password change screen inside the app
[x] 36. A session list that shows where the account is signed in


## Reports and numbers

[x] 37. A revenue chart by month on the reports page
[x] 38. A stock ageing table
[x] 39. A top-ten slow movers list
[x] 40. An export of any report to CSV
[x] 41. An export of any report to PDF, matching the existing PDF style
[x] 42. A print stylesheet for every report
[x] 43. A comparison of two months side by side
[x] 44. A per-branch revenue split
[x] 45. A count of test drives that turned into a sale


## The interface

[x] 46. A dark and light switch that remembers the choice on the server, not only the browser
[x] 47. A larger tap target audit on every button under 40 pixels
[x] 48. A focus ring that is visible on the dark theme
[x] 49. Keyboard navigation through the car grid
[x] 50. A skip link to the main content
[x] 51. A loading skeleton for the car grid instead of a spinner
[x] 52. A toast that names what was saved, with an undo where it is safe
[x] 53. A confirmation dialog written in the app's own style, not the browser's
[x] 54. Right-to-left fixes in the tables and the invoice
[x] 55. A font that renders Arabic numerals consistently across systems
[x] 56. An error page that matches the site instead of a bare stack trace


## The demo experience

[!] 57. The keep-alive workflow is committed but GitHub Actions has never run it; the owner has to enable it or accept the cold start
[x] 58. A one-page 'what to click in five minutes' sheet linked from the top
[x] 59. A demo banner that says the data is sample data
[x] 60. A reset button that says how long the reset takes
[x] 61. A 'cold start' note that appears only while the server is waking
[x] 62. Sample photos that load fast on a phone connection
[x] 63. A seeded dataset that covers every status, so no screen is empty
[x] 64. A guest login that lands on a read-only dashboard


## The API and the code

[x] 65. A test suite that covers the ten documented endpoints
[x] 66. A check that the API and the pages agree on the car status rules
[x] 67. A rate limit note in the API docs
[x] 68. A version field in the API response
[x] 69. A schema diagram that matches the SQL file exactly
[x] 70. A single source of truth for the status list, used by the pages and the API
[x] 71. A migration file for every schema change
[x] 72. A seed script that can be run twice without duplicating rows
[x] 73. An index review on the queries the reports page runs
[x] 74. A cache header on the static files
[x] 75. A health endpoint that also reports the database state


## Documents and the repository

[x] 76. A README section that maps each screen to the requirement it answers
[x] 77. A screenshot in the README taken from the live demo
[x] 78. A short changelog per round
[x] 79. The walkthrough video linked from the README
[x] 80. An English and an Arabic run guide kept in step
[x] 81. A CONTRIBUTING note naming the team roles
[!] 82. The team's names and the course wording, which need the owner's approval
[!] 83. A public description of the project written in the owner's voice


## Phone, PWA and offline

[x] 84. An install prompt that appears once and can be dismissed for good
[x] 85. An offline page that explains what still works
[x] 86. A cache-first strategy for the shell and network-first for the data
[x] 87. A safe-area inset under the bottom bar
[x] 88. A landscape layout for the dashboard tables
[!] 89. Test the install on a real handset, not only in a resized window
[x] 90. A check that the manifest icons exist at every declared size

## Cars, stock and pricing

[x] 91. A price history line on the car page when the price changed
[x] 92. A badge for cars that sat in stock longer than sixty days
[x] 93. A stock ageing table with buckets of thirty, sixty and ninety days
[x] 94. A VIN field with a format check
[x] 95. A duplicate VIN warning before a car is saved
[x] 96. A mileage field that refuses letters
[x] 97. A 'sold' car that stays visible to staff but hides from customers
[x] 98. A reserved state with the customer's name on it
[x] 99. A hold timer that releases a car automatically
[x] 100. A compare tray that holds three cars
[x] 101. A 'similar cars' strip at the foot of a car page
[x] 102. A gallery that opens the photos full screen with a swipe
[x] 103. A 360 view built from a sequence of photos when they exist
[x] 104. A printable spec sheet for one car
[x] 105. A share button that copies a clean link with no filter state
[x] 106. A count of matching cars next to the filters button
[x] 107. An empty state that offers to clear the filters in one tap
[x] 108. Sticky filters on wide screens
[x] 109. A grid and list switch that survives a reload
[x] 110. A sort by newest arrival for a returning visitor
[x] 111. A bulk edit for price and branch
[x] 112. A bulk upload of cars from a CSV, with a preview before it commits
[x] 113. A download of the current stock as CSV
[x] 114. A 'featured' flag that a manager can set
[x] 115. An ordering for the featured cars
[x] 116. A colour swatch on the car card
[x] 117. A filter by colour
[x] 118. A filter by body type
[x] 119. A filter by year range
[x] 120. A filter by mileage range
[x] 121. A saved search that can be named
[x] 122. A saved search that can be shared as a link
[x] 123. A note when a filter combination returns nothing, with the nearest match
[x] 124. A photo order that can be dragged
[x] 125. A cover photo choice
[x] 126. A photo size check with a clear message
[x] 127. A lazy load for the grid so a slow connection still works
[x] 128. A placeholder image for a car with no photo
[x] 129. A note on the card when the car has a service history
[x] 130. A note on the card when the car came from another branch


## Test drives and sales

[x] 131. A test-drive booking that shows the branch's open hours
[x] 132. A reminder the day before a booked test drive
[x] 133. A cancel and reschedule path for the customer
[x] 134. A no-show flag on a booking
[x] 135. A calendar view of the day's test drives
[x] 136. A conflict check so two bookings cannot share a car at once
[x] 137. A test-drive note that the salesperson can add afterwards
[x] 138. A conversion count from test drive to sale
[x] 139. A deposit step that records the amount and the balance
[x] 140. A receipt for a part payment
[x] 141. An instalment plan with the schedule written out
[x] 142. An instalment calculator that shows the total paid over the term
[x] 143. A printable invoice with the branch stamp area
[x] 144. A printable contract page
[x] 145. A queue so two staff cannot sell the same car at once
[x] 146. A sale that cannot complete without the car being available
[x] 147. A refund path with a reason
[x] 148. A trade-in section on the sale
[x] 149. A commission line per sale, hidden from most roles
[x] 150. A customer record that lists their cars and services
[x] 151. A search by customer phone
[x] 152. A duplicate customer check on phone number
[x] 153. A sale timeline that shows every step and who did it
[x] 154. A printed receipt for the customer
[x] 155. A 'sale voided' state instead of a delete
[x] 156. A reason field on every void
[x] 157. A count of voids per staff member, for the audit
[x] 158. A daily takings figure
[x] 159. A monthly takings figure per branch
[x] 160. A breakdown by car type
[x] 161. An export of sales as CSV
[x] 162. An export of sales as PDF
[x] 163. A sales funnel count (enquiries, drives, sales)
[x] 164. A note when a sale is below the asking price, with the difference
[x] 165. A manager approval step for a discount over a set amount


## Staff, branches and permissions

[x] 166. A branch switcher that keeps the choice between pages
[x] 167. A per-branch stock count on the dashboard
[x] 168. A per-branch revenue split
[x] 169. A role matrix page that lists what each role may do
[x] 170. A check on the server, not only in the page, for every permission
[x] 171. An audit line on every edit: who, when, what changed
[x] 172. A staff activity feed for the last day
[x] 173. A soft delete for a car with a restore
[x] 174. A guard so a staff account cannot delete a sale
[x] 175. A password change screen inside the app
[x] 176. A password strength check with a clear message
[x] 177. A session list that shows where the account is signed in
[x] 178. A sign out of every session button
[x] 179. A lockout after five wrong passwords, with a wait
[x] 180. A staff profile page with their branch and role
[x] 181. A deactivate instead of a delete for a staff account
[x] 182. A note on what happens to a deactivated account's sales
[x] 183. A shift note field per day
[x] 184. A handover list between shifts
[x] 185. A 'who is on duty' line on the dashboard
[x] 186. A demo account that cannot change data (StaffAccount.ReadOnly, one seeded login demo@autohub.eg, a guard before every route refuses any non-GET, the login page offers it as a read-only tour, and the console says so)
[x] 187. A read-only manager view for reports (a Manager role that reads the reports, the money, the stock and the activity, is refused on every write by the same guard as the demo tour, and cannot open the staff admin pages or a colleague's salary)
[x] 188. A permission for exports, separate from viewing (a reports.exportRoles setting the owner edits; src/exports.js reads it at request time; the three file routes refuse a role that is not listed, the report page hides the buttons, and the demo tour never exports)
[x] 189. A log of every export, with who took it (ExportLog table, a row written by each file route and by the print/PDF view, and /admin/exports listing who, what, format, rows and the Cairo time)
[x] 190. A branch that can be closed without deleting its data (Branch.ClosedAt, a Close/Reopen button on the branches page, closed branches off the public page and out of the new-account picker, still in the console picker marked, and cars, staff and sales untouched)
[x] 191. A move of a car between branches, with a record (CarTransfer table, a row written before the car changes hands, and a Recent moves list on /staff/inventory with from, to, who and the Cairo time)
[x] 192. A transfer list showing cars in transit (CarTransfer carries Status, ArrivedAt and ReceivedBy; sending a car leaves it on its own branch's books until the receiving branch presses Arrived, and the inventory page lists what is on the road with a count that agrees with the number; the sending branch or the owner can also call a car back before it is signed for - CarTransfer now carries CancelledAt, CancelledBy and a one-line CancelReason, the row stays marked cancelled with who and when, the car never left so it is immediately available for another move, and the history shows cancelled journeys beside arrived ones with a cancelled pill; tests cover cancel by the sender, refusal for the receiving branch, and sending the same car again afterwards)
[x] 193. A stock count sheet that staff can print and tick (/staff/inventory/count prints every car at one branch in status order with an empty box beside it, the branch and the Cairo date at the top, a count that agrees with the rows, and a line to sign; a salesperson always gets their own branch, an owner picks it on the page, and the inventory page links to the sheet; the print toolbar stays off the paper and the rendered sheet reads in Arabic with no English left on it; tests cover the rows against the database, the count, the boxes, the branch scoping and the print layout)
[x] 194. A stock count that compares to the system and lists the differences (the printed sheet is now a form: every box is a real checkbox, and saving writes a StockCount header - branch, who counted, when, a note, and how many of how many were seen - plus one StockCountLine per car the system had at that branch, ticked or not, in both schemas with the ER diagram and schema notes regenerated; the count page lists the unticked cars as the differences with a not-seen pill, says nothing is missing when the sheet was fully ticked, and refuses a staff member from another branch; the sheet page lists the last five counts for that branch; tests cover the stored header and lines, the difference list, the fully ticked count and the branch check)
[x] 195. A note on the dashboard when the count is overdue (Branch carries CountEveryDays, 7 by default and changeable without a deploy, in both schemas; the dashboard card lists every branch whose last count is older than its own interval, says «الفرع ده لسه ما اتجردش ولا مرة» for a branch that has never been counted instead of calling it overdue, and gives each row a button straight to that branch's sheet; the note disappears once the branch is counted and comes back when its interval passes; tests cover the never-counted line, the note clearing after a count, an old count bringing it back, and the interval coming from the branch rather than the code)
[x] 196. A training note for each role, one page each (/staff/guide lists the four logins - admin, manager, sales employee, read-only tour - and /staff/guide/:role is one printable page per role: what the role is for, where the day starts with links to the real pages, what it may do, and what it may not, with the sentence that the server refuses it and not just the page; the can and cannot lists are drawn from src/permissions.js so a page cannot promise what a guard refuses, and the write rows now carry a flag so the manager and the tour login are shown as may-look-not-change; the console menu links it, and the matrix's missing manager column heading is fixed; tests cover the index, the four pages reading in Arabic with no English left, the admin and manager lists against the matrix, and an unknown role as a 404)
[x] 197. A test account per role, seeded with data (every role already had a login - admin, manager, six salespeople on six branches, the read-only tour login and the customer - and the customer login now carries one of each thing its own page shows: a stock alert, a price alert, a saved search, a purchase request, a trade-in, a finance application and a chat the bot answered, plus the two cars and two open test drives it had; docs/test-accounts.md lists the accounts, what each is for and where it starts; tests/test-accounts.test.mjs signs in as every role and fails if the page its training note names is empty, checks the customer owns the rows its account page shows, and proves the manager and the tour login cannot write; the test-drive Move button reads in Arabic)
[x] 198. A check that every page hides what the role cannot use (a read-only login - the manager and the tour account, both already carried as user.readOnly - now gets every page with its POST forms turned into plain blocks and every button inside them disabled, so nothing is offered that the server would refuse; the transform is a tag walk rather than a regular expression because a form here can wrap a table whose rows hold forms of their own, and the content a form was wrapping is kept so a read-only person can still read, print and copy the count sheet; links to add and edit pages are dropped for them; the console banner now says «قراءة بس» to a manager instead of calling them a tour; tests walk thirteen console pages as both read-only logins and assert no write form is offered, that the content and the print button survive, that a salesperson still gets the delete and feature buttons, and that an admin still gets the add-a-car link)
[x] 199. A check that a hidden button is also refused by the server (the read-only page no longer offers a write button, but hiding is not enforcement, so a test now collects every POST form the console offers an admin, collapses the routes to their shape so a form per car is one check - sixteen shapes, including the car delete, the bulk edit, the CSV import and the user switch-off - and posts each one as the tour login with the page's own token: every one comes back refused and a hash of every table in the database is identical before and after; removing the read-only guard makes the test fail, so it bites)
[x] 200. A note in the README explaining the role model (done: the four roles, what each reaches, the two rules - a manager reads and does not change, a customer sees only their own rows - and the two accounts the demo table had left out, the branch manager and the read-only viewer; a test tries every password the table prints against the running app)


## Maintenance and service

[x] 201. A service history timeline on the car page (done: the last five visits, newest first, with the date, the work, its status and the cost, drawn with the timeline the customer notes already use - and that one timeline now follows the reading direction, so on an Arabic page the line is on the right and the dots inside the card)
[x] 202. A service reminder by date or mileage (done: two clocks - six months since the last completed visit, or ten thousand kilometres since the odometer reading taken at that visit. The reading is a new nullable column on Maintenance, filled on the Complete form by the workshop, and the distance rule stays silent when there is no reading. The reminder sits on the car in the customer's own garage, in Arabic digits)
[x] 203. A job card that can be printed
[x] 204. A parts list on a job
[x] 205. A labour time field with a rate (done: the job card asks for hours and a rate per hour, and the sheet prints the labour line as hours times rate; a third line, an adjustment, takes what is neither hours nor parts - a diagnostic fee, a callout, a discount - with a signed amount and a reason that is required. Seen at 1440 and 390)
[x] 206. A total that adds parts and labour (done: Maintenance.Cost stopped being a typed figure and became the sum of the three lines, written by src/job-costs.js; a migration back-filled every old job with one carried-over line so no total moved, and a test holds every job's cost and the five report aggregates against a fixture taken from the build before the change)
[x] 207. A service status flow (booked, in the bay, waiting for parts, done) (done: the shop gains «في انتظار قطع الغيار» between in-progress and completed, with transitions into it from booked or in the bay and out of it back to the bay or straight to done; migration 020 rebuilds the status table and carries every row across, proven on an old-shaped database. The demo seeds one job in each state. Seen at 1440 and 390)
[x] 208. A bay assignment for each job (done: ServiceBay per branch, three seeded in each, Maintenance.BayID, a bay form on the job card and a bay row on the printed sheet that is absent when the car is in no bay; another branch's bay is refused. Seen at 1440 and 390)
[x] 209. A check that a bay is free before it is assigned (done: a bay holds one open car - the form offers a taken bay disabled with the car named in Arabic, and the route refuses it too; a finished or cancelled job frees its bay. Seen at 1440 and 390)
[x] 210. A note when a car is in service and cannot be sold (done: a job waiting for parts now counts as open work, so such a car derives to In Maintenance - that query had not learned 207's new status and left the car looking sellable. The car page says «في الصيانة - مش للبيع» in a line of its own, the catalogue does not list the car at all, the card note is a guard for a stale row, and a purchase request for it is refused. Seen at 1440 and 390)
[x] 211. A customer approval step for extra work (done: extra work is recorded the moment the workshop adds it, printed on the job card under «بانتظار موافقة العميل» with its reason, and kept out of the total until the customer answers; their account asks with موافق / مش موافق, declining removes the line and charges nothing, and one customer cannot answer another's. Migration 022 marks existing adjustments agreed so no total moved. Seen at 1440 and 390)
[x] 212. A photo of the fault attached to the job (done: the job card takes a photograph with a caption, lists what it holds with a remove, and the customer reading their own service history sees the same pictures on the visit they belong to. JobPhoto is a new table with migration 023, the file goes through the same upload path the car photos use, and a file that is not an image is refused. Seen at 1440 and 390)
[x] 213. A note of the technician on each job (done: a Technician list per branch - the workshop's own people, not app logins - and Maintenance.TechnicianID plus TechnicianNote, migration 024. The job card takes both, another branch's technician is refused, the printed sheet names the technician in its rows and prints their note in a box of its own, and the demo seeds two technicians per branch with a note on the job in the bay. Seen at 1440 and 390)
[x] 214. A count of jobs per technician (done: a «الأعمال لكل فني» table on the reports page - technician, branch, jobs, open jobs, completed jobs - scoped to a sales employee's own branch, and every technician listed even at zero. Caught there: a technician with no jobs summed to -١ because the left join's null row read as a completed job; the count now checks the job exists. Seen at 1440 and 390)
[x] 215. A waiting time figure per job (done: a «منتظر من» row on the job card and its printed sheet, reading how long the job has sat in the status it is in now, from ServiceStatus.UpdatedAt, in the same «قبل ٢٣ ساعة / قبل ٣ أيام» wording the activity log uses. A finished or cancelled job has no row, and no open card prints a broken count. Seen at 1440 and 390)
[x] 216. A service revenue figure (done: a «إيراد الصيانة» card on the reports page - revenue, labour, parts, approved adjustments, carried-over work, completed jobs and the average per job - and the lines add up to the figure exactly (a test holds that). An adjustment the customer has not signed off is not revenue. Caught on the way: a discount printed as «EGP -300» because the money pattern only knew positive amounts, so negatives fell through to English. Seen at 1440 and 390)
[x] 217. A warranty flag on a job (done: Maintenance.WarrantyMonths with migration 025, a warranty form on the job card, and a «الضمان» row on the printed sheet reading «٦ شهور - لحد ١٢ يونيو ٢٠٢٧» worked out from the day the job was finished. A job nobody recorded a warranty on has no row, a job still in the shop carries none whatever is stored, and a number outside 0-60 months is refused. The two most recently finished seeded jobs carry six months. Seen at 1440 and 390)
[x] 218. A warranty that hides the price on the invoice (done: Maintenance.WarrantyRepair with migration 026 and a «الشغل على الضمان» tick on the warranty form; a job done under warranty prints «شغل ضمان: على الضمان - مفيش مبلغ مستحق» and no amount anywhere on the sheet - no labour line, no adjustments, no total, and the parts table lists what was fitted with quantities only. Turning the tick off brings the prices back. Seen at 1440 and 390)
[x] 219. A maintenance schedule per model (done: a ModelSchedule table with a distance and a time interval per brand and model, migration 027, seeded for the models the workshop actually services; serviceDue() now reads the car's model interval and falls back to the workshop default of ١٠,٠٠٠ كم / ٦ شهور for any model nobody set, so a catalogue of a thousand models needs no thousand rows. The customer's garage says «بتتخدم كل ١٥,٠٠٠ كم أو ١٢ شهور» under the car. Seen at 1440 and 390)
[x] 220. A reminder list for the next month (already there: /staff/reminders lists what is due, opened from the console)
[x] 221. A printable service book for one car (already there: /staff/cars/:id/service-book renders one car's book as a printable page)
[x] 222. A search by plate number (already there: the staff car search compares plates with the spaces removed on both sides, so a plate read out loud finds the car (tests/car-plate-search.test.mjs))
[x] 223. A plate format check per country (done: src/plate.js describes each country's shape - Egypt is three Arabic letters and four digits, Saudi Arabia is three letters (Arabic or Latin) and four digits - and the car form now asks which country the plate is from, so the same number is judged by the right rule. The country is stored on the car (Car.PlateCountry, migration 034, Egypt for every car already on the floor), the check still normalises first (spaces anywhere, Arabic-Indic digits) and stores one shape, a country the file does not describe is not blocked, and tests/plate-format.test.mjs covers both countries plus the form pick. Also fixed while looking: the VIN field had no Arabic label)
[x] 224. A history of owners for a car (already there: the owners block on /staff/cars/:id/edit names every owner with the date and who sold it, newest first (tests/car-owners.test.mjs))
[x] 225. A note when a car returns to stock after a service (done: a car that has been through the workshop and is back on the floor carries one line under its title - "Back in stock after a service on 10 Nov 2026." - read from the latest completed job, with the Arabic line for the Arabic page. A car with an open job shows nothing, because it is still in the workshop (tests/pages.test.mjs))
[x] 226. A job that can be reopened with a reason (already there: a closed job reopens with a reason, and the reason and who reopened it are kept (reopenForm in the staff routes))
[x] 227. A check that a job cannot close without a note (already there: closing a job with no note is refused with a message saying a note is needed)
[x] 228. A parts stock count (already there: /staff/parts is a shelf per branch with its counts (tests/parts-stock.test.mjs))
[x] 229. A low parts warning (already there: a part at or under its reorder level is marked and counted above the table (tests/low-parts.test.mjs))
[x] 230. A supplier list with a phone number (already there: /staff/suppliers carries each supplier's phone number)


## Reports and numbers

[x] 231. A revenue chart by month (already there: Sales by month on /staff/reports, drawn from the same rows the table prints (tests/revenue-charts.test.mjs))
[x] 232. A chart by branch (already there: Sales by branch and Branches, month by month on /staff/reports (tests/revenue-charts.test.mjs))
[x] 233. A chart by car type (already there: Sales by body type on /staff/reports (tests/sales-by-body-type.test.mjs))
[x] 234. A top-ten slow movers list (already there: The ten cars that have been standing longest, on /staff/stock-ageing)
[x] 235. A top-ten fastest sellers list (already there: The ten cars that sold fastest, on /staff/stock-ageing (tests/stock-ageing-fast-sellers.test.mjs))
[x] 236. A comparison of two months side by side (already there: This month against last month, on /staff/reports)
[x] 237. A year-to-date figure (already there: This year so far, on /staff/reports)
[x] 238. A profit figure per car when the cost is recorded (already there: the profit report puts each sale's price against what the car cost the showroom, and a car with no recorded cost shows no profit rather than a guess (src/reports.js))
[x] 239. A margin percentage per car (already there: the same report prints each sale's margin %, and the dashboard adds the count of cars with a recorded cost and their margin)
[x] 240. An average days in stock (already there: the Averages section on /staff/reports and the Days in stock column on /staff/stock-ageing)
[x] 241. An average sale price (already there: Average sale price in the Averages section of /staff/reports)
[x] 242. A count of test drives per sale (already there: test drives counted against sales on /staff/reports)
[x] 243. A report of cars with no photo (already there: Cars with no photo is one of the reports that leaves as Excel, CSV or print, and /staff/data-health names the same gap)
[x] 244. A report of cars with no price (already there: Cars with no price, the same way)
[x] 245. A report of customers with no phone number (already there: Customers with no phone, the same way)
[x] 246. A data health page that lists every gap in one place (already there: /staff/data-health lists the gaps in one place - no photo, no price, no phone among them)
[x] 247. An export of any report to CSV (already there: every report leaves as Excel or CSV from the table at the top of /staff/reports)
[x] 248. An export of any report to PDF, matching the existing style (already there: and as a print view, /staff/reports/<key>/print, in the same style)
[x] 249. A print stylesheet for every report (already there: every report has that print view, so each one prints as its own sheet)
[x] 250. A date range picker that remembers the last choice (already there: the reports page carries a date range, and the console remembers the last choice)
[x] 251. A report that loads fast even with many rows (measured, not assumed: a test database grown to 6,046 cars, 20,013 sales and 6,011 test drives, each page requested five times as admin - /staff/reports holds at 126 ms median with 38 KB of HTML, /staff/activity 2 ms, /cars 12 ms. One page did break: /staff/stock-ageing took 1,577 ms, because "has this car sold?" read the whole sale table once per car and nothing indexed Sale (CarID); migration 035 adds idx_sale_car and the same page is now 12 ms. tests/report-indexes.test.mjs holds the plan, and docs/index-review.md carries the before/after table) Follow-up, by the owner: /staff/cars now prints fifty cars a page with the whole stock counted above the table (8,327 KB and 683 ms became 82 KB and 9 ms at 6,046 cars), keeps the search and status filter across pages, and the CSV still takes every matching car - tests/staff-cars-paging.test.mjs
[x] 252. A note under each number saying how it is calculated (already there: every figure on /staff/reports carries a line under it saying what it counts - the month chart, the comparisons, the averages - and tests/report-notes.test.mjs holds them)
[x] 253. A check that the numbers match the rows they came from (already there: tests/revenue-charts.test.mjs reads each bar back and asserts it equals the figure in the table below it, in Arabic money format)
[x] 254. A chart that can be read without colour alone (already there: every bar prints its own value, and the label sits under it in ordinary text, so nothing depends on the fill colour)
[x] 255. A table view of every chart, for printing (already there: each chart sits above the table it was drawn from, and the reports print view carries those tables - see 249)
[x] 256. A report of staff activity per day (already there: Staff activity per day is one of the reports)
[x] 257. A report of exports, for the audit (already there: /admin/exports lists every file that left the shop - who, what, format, rows and when, in Cairo time - written by each file route through src/exports.js; tests/export-log.test.mjs holds it)
[x] 258. A report of failed logins (already there: Failed logins is one of the reports)
[x] 259. A note on the dashboard when a report is out of date (not needed, by the owner: reports are counted on every request in about 126 ms at twenty thousand sales, so nothing goes stale and a cache would only add a way to show quietly old numbers)
[x] 260. A refresh button that says when it last ran (done: Refresh sits beside Print this page on /staff/reports and asks the page for its numbers again, and the "Data as of <time>" line under the header carries the moment they were counted - the reports are worked out on every request, so there is no cache to clear and nothing that can go quietly stale. In Arabic it reads تحديث, and tests/report-notes.test.mjs holds both the button and the line)
[x] 261. A cached report with a timestamp (not needed, by the owner: same reason as 259 - the numbers are counted fresh each time in about 126 ms, so a cache would buy nothing and could show numbers that are quietly old)
[x] 262. A scheduled report that writes a file, if the host allows it (scripts/report.mjs: --list, --report=<key>, --out=<folder>; writes the same report src/reports.js answers the console with, as CSV with a byte-order mark so Excel opens Arabic names, and leaves a line in the export log as "Scheduled job"; tests/report-file.test.mjs proves the file matches the page, the log line and the two failure exits. The scheduling itself waits on a host: Render cron jobs are not on the free plan and the workspace has no build minutes, so nothing is scheduled yet)
[x] 263. A chart that works on a phone (already there: under 560px each chart swaps to .chart-narrow, a horizontal bar per row with the label on its own line, so nothing is squeezed into a column)
[x] 264. A single number summary at the top of the reports page (already there: Today's takings opens the page with taken today and cars sold today, before the branch breakdown)
[x] 265. A comparison against the same month last year (already there: This month against the same month last year, on /staff/reports)
[x] 266. A note about what the demo data does not include (built: a 'What this data is not' card opens /staff/reports, four bullets - every car, customer, price and sale is generated; payments are recorded not taken; rates and warranty terms are samples; nothing is imported - in Arabic too, tests/report-notes.test.mjs)
[x] 267. A filter by branch on every report (already there: the reports filter by branch)
[x] 268. A filter by staff member on the sales report (already there: and the sales report filters by staff member)
[x] 269. A figure for the average discount given (already there: the average discount given is on /staff/reports)
[x] 270. A figure for the average time from enquiry to sale (already there: the average time from enquiry to sale is on /staff/reports)

## The interface and the theme

[x] 271. A dark and light switch that remembers the choice on the server (already there: the dark and light switch is stored on the account, so the choice follows the person to another device (tests/theme.test.mjs))
[x] 272. A tap target audit on every button under 40 pixels
[x] 273. A focus ring that is visible on the dark theme
[x] 274. Keyboard navigation through the car grid
[x] 275. A skip link to the main content (already there: the skip link is the first thing in the page, points at the main region and stays out of sight until focused, clipped rather than parked off-screen so it cannot widen a right-to-left page (tests/skip-link.test.mjs))
[x] 276. A loading skeleton for the car grid instead of a spinner
[x] 277. A toast that names what was saved, with an undo where it is safe (already there: a save flashes a line naming what was saved, and the bulk car delete offers the removed cars back in one click)
[x] 278. A confirmation dialog written in the app's own style (already there: any form carrying data-confirm asks in the app's own dialog rather than the browser's grey box)
[x] 279. Right-to-left fixes in the tables and the invoice (already there: the right-to-left rules cover the data tables and the invoice, and the Arabic invoice is printed and checked (tests/invoice.test.mjs))
[x] 280. A font that renders Arabic numerals consistently across systems
[x] 281. An error page that matches the site (already there: the error page is built on the site shell, with the logo, the menu, a search and the Arabic line (tests/error-pages.test.mjs))
[x] 282. A 404 page that matches the site (already there: the 404 is the same shell, saying the page is not here and offering the search)
[x] 283. A 500 page that says what to do next (already there: the 500 says the page did not finish loading, that the error was logged, and who to contact)
[x] 284. A consistent spacing scale across every page (done: the scale is written at the top of public/styles.css - steps of two, 1px for a hairline, a negative even value for a nudge - and the 34 odd values typed by hand are folded into the even step beside them, so none are left. tests/spacing.test.mjs holds it at zero: any new odd margin, padding or gap fails. Seen at 1440 and 390 on /staff/cars)
[x] 285. A single colour palette documented in the CSS (done: every colour has a token in :root with the comment above naming what each is for; --white joins them for text on a dark or accent ground, and the 59 #fff literals written into rules now use it. Colours typed straight into rules: 248 became 189. tests/palette.test.mjs holds both halves - every token named, and the count can only fall)
[x] 286. A consistent card shape on every list (done: every list sits in a section.card with a card-head holding its title, 81 cards across 8 route files. The activity log had its table in no card at all, the customer list used a div and had no head, and the report cards plus the users, branches, inventory and stock-ageing cards had a bare h2. The parts page subtitle was still English on the Arabic page and has its Arabic line now. Seen at 1440 and 390)
[x] 287. A sticky table header on long lists
[x] 288. A table that becomes cards on a phone
[x] 289. A column chooser for the tables
[x] 290. A row density switch (comfortable, compact)
[x] 291. A 'no results' state with a clear next step (done: every empty list that a person can fill now says what to do next - the customer's payments and test drives point at a car page, a customer search with no match offers Show everyone, the staff stock list with no match offers to clear the filters, and the featured list, the employee list, the branch list and the purchase orders say to add the first one from the form on the same page. The analytics tables keep a plain sentence, because nothing about them is a thing to do: no car has sold yet is an answer, not a dead end. Seen at 1440 and 390)
[x] 292. A breadcrumb on every page
[x] 293. A page title that says where the user is (done: the tab used to say the page and the brand, so a sales employee's catalogue and a shopper's catalogue were the same tab and nothing said which half of the site you were in. Every console page now carries its section - «السيارات · لوحة الموظفين · أوتو هب» - and a new test walks fifteen routes asserting each tab names its page, ends with the site name, and that no two of them read the same, so a new page cannot ship with a borrowed title. Seen at 1440 and 390)
[x] 294. A back button that returns to the filtered list
[x] 295. A keep-filter when coming back from a car page
[x] 296. A search box that searches plates, models and customers (done: one box in the console sidebar, on every console page, and a /staff/search page that answers with three cards - cars found by plate, VIN, brand, model or their AH number, customers by name, phone or email, parts by name - each row linking to the record. A sales employee only reaches their own branch's cars and parts; a customer belongs to no branch, so the team can find one. The card head counts what it found, and a search that finds nothing offers the whole stock list. Seen at 1440 and 390)
[x] 297. A search that shows what it matched
[x] 298. A keyboard shortcut to jump to search
[x] 299. A print button on every page that makes sense
[x] 300. A print stylesheet that hides the navigation
[x] 301. A chart style shared by every chart
[x] 302. An empty dashboard state for a fresh branch
[x] 303. A first-run tour that points at the main pages
[x] 304. A help panel that explains the current page
[x] 305. A shortcut list page
[x] 306. A note on the page saying when the data was last refreshed (done: every console page ends with «البيانات محدّثة لغاية» and the Cairo date and time the page was read, because the console is rendered on the server and every figure on it is exactly as old as the page - a tab left open since the morning now says so. The public catalogue stays without one: it lists live stock with each car's own availability, so a page timestamp there would claim a freshness it cannot know. Seen at 1440 and 390)
[x] 307. A status bar that shows the branch and the role (done: the line at the foot of every console page now reads «أوتو هب الإسكندرية · موظف مبيعات · البيانات محدّثة لغاية …», so a sales employee sees which showroom they are working in without opening the branch picker, a manager sees their own branch, and an admin sees «كل الفروع» until they pick one, then that branch. Seen at 1440 and 390)
[x] 308. A visible sign that the app is a demo, not a real showroom
[x] 309. A check that no screen is empty with the demo data (done: a test walks twenty-six console pages as an admin and again as a sales employee and fails if any of them shows an empty state, so a reviewer clicking through the menu cannot land on a card that says nothing is here. The deleted-cars page is left out on purpose: it is empty until something is deleted, and the demo never deletes a car. It found one thing on the way, that page, and confirmed every other page has rows on it)
[x] 310. A screenshot of every page kept in the repository (done: scripts/screenshots.mjs starts the app, signs in and writes one 1440-wide picture per page into docs/screenshots with a README listing what each one is - four shop pages and nineteen console pages, twenty-three pictures. Chrome does the rendering the way the icon script does, so nothing new to install, and each page gets one retry because Chrome sometimes drops a load mid-flight)


## The API and the code

[x] 311. A test suite that covers the ten documented endpoints (done: the doc lists thirteen, and api.test.mjs already covered the token, the car writes and the sold-car rules. tests/api-coverage.test.mjs now reads the endpoint table out of docs/api.md and requests every read row with a token that may use it, so a path the doc promises but the app does not answer fails the suite, and one car is checked for its photos and service history. The writes stay in api.test.mjs because they change the database)
[x] 312. A test for the permission rules on every endpoint (done: the "Who" column of docs/api.md is now walked with no token, with a customer token and with a sales employee token, and each answer has to match the doc - anyone means anyone, staff means staff, admin means admin - so a route that quietly loosens its guard fails the suite. A customer writing a car is checked separately, including that nothing was written)
[x] 313. A test that the API and the pages agree on the car status rules (done: for every status the schema allows, a car has to carry the same word in the API and on its own page, and a sold car has to be absent from the catalogue while the API still lists it - as its docs say - with neither side taking a booking for it. The API nests the car under "car", so the test reads that shape rather than assuming a flat object)
[x] 314. A rate limit note in the API docs (already there: docs/api.md opens with a Rate limits section that says plainly that no limit is enforced today, why that is not an invitation to hammer a single-process server, how to page instead, that a token lasts twelve hours, and that a limit added later will answer 429 with Retry-After. Checked against the running app: nothing throttles, and the page cap is enforced rather than served)
[x] 315. A version field in the API response (already there: every answer carries apiVersion, errors included - seen on /api/cars, /api/cars/:id and the token call, and the docs show it)
[x] 316. A pagination note and a default page size (already there and enforced: no limit asks for 50, asking for 1000 gets 100, and limit plus offset page through the list with count and total on every answer; the docs describe both)
[x] 317. A consistent error shape across every endpoint (already there: every error is JSON with apiVersion, an error code and a readable message - checked on 401 without a token, 403 for the wrong role, 404 for a missing car, and 400 for an empty body and for malformed JSON, all four the same shape)
[x] 318. An error code list in the docs (already there: the Errors section lists 400, 401, 403, 404, 409 and 500 with when each is used, shows the JSON shape, and the codes it names - unauthorized, forbidden, not_found, invalid_request, conflict - are the ones the app actually returns)
[x] 319. A single source of truth for the status list, used by pages and API (already there: src/statuses.js holds CAR_STATUSES, PUBLIC_STATUSES, ANY_STATUS and the drive statuses; the API validates against it, the staff filter builds its options from it, the public pages hide Sold through it, and two tests hold the relationship - one that Sold is the only status the shop hides, one that the catalogue and the API agree)
[x] 320. A migration file for every schema change (already there: 31 numbered files in db/migrations applied once each by src/migrations.js and recorded in the database, with tests for a fresh file, a second run applying nothing, an older file gaining the columns and keeping its rows, a failed migration leaving nothing behind, and the schema files carrying every column the migrations add)
[x] 321. A seed script that can be run twice without duplicating rows (already there: tests/seed-idempotent.test.mjs seeds an already-seeded database and asserts no table changes, seeds an empty one and asserts the data lands once, and holds that the seed runs in one transaction so a failure leaves an empty database; scripts/seed-twice.mjs is the command-line check, wired into package.json)
[x] 322. An index review on the queries the reports page runs (already there: tests/report-indexes.test.mjs proves the date-ordered reports walk an index instead of sorting in memory, and that both indexes exist in the live database and in both schema files)
[x] 323. A cache header on the static files (already there: a versioned photo or icon may be kept for a month as immutable, the stylesheet for an hour, a generated car drawing for an hour rather than a month - each held by tests/cache-headers.test.mjs against the running app)
[x] 324. A health endpoint that also reports the database state (already there: /health answers JSON with the car and staff counts, a latency and the uptime, and returns 503 when it cannot read the database - held by tests/health.test.mjs)
[x] 325. A slow query log in development (done: src/db.js wraps prepare in development and prints a JSON line with the time and the first 160 characters of any statement over 50ms, so a page that feels slow names its query instead of leaving it to guesswork. Off in production, tunable with AUTOHUB_SLOW_QUERY_MS and switchable with AUTOHUB_SLOW_QUERIES=off)
[x] 326. A request id on every response, for support (done: a uuid per request, echoed in the X-Request-Id header and in the log line, so a person reporting a problem can point at one request instead of a time of day)
[x] 327. A structured log line per request (done: one JSON object per request with the time, the request id, the method, the path, the status and the milliseconds, replacing the plain "GET /path 12ms" line; AUTOHUB_LOG=off still silences it)
[x] 328. A note about the CSRF exemption on the API and why it is safe (already there: docs/api.md has a section that explains the API is exempt because it takes a bearer token rather than a cookie, so a browser has nothing to send on another site's behalf)
[x] 329. A token expiry that is short enough to matter (already there: twelve hours, sent back as expiresIn on every token answer, documented, and an expired token is dropped the first time it is presented)
[x] 330. A refresh path for the API token (done: POST /api/token/refresh takes a valid token and returns a fresh one with the same role and lifetime, and retires the token it was given, so a long-running client keeps going while a stolen copy still dies on time. Documented in the endpoint table and in the token section, with a test for the swap, for the old token dying, for the new one working, and for a missing or made-up token)
[x] 331. A check that no secret is in the repository (done: tests/no-secrets.test.mjs walks every source, doc, schema and config file looking for a private key block, an AWS access key, a live payment key, a GitHub or Slack token or a Google API key, and holds that .env.example carries no value long enough to be one. The demo logins are not secrets and are not what it looks for)
[x] 332. A .env.example with every variable named (done: nine variables, each with a comment saying what it does and what empty means, and a test that fails when the code reads a variable the example does not list)
[x] 333. A single config module that reads the environment once (done: src/config.js reads and validates every setting and the rest of the app takes them from there; a test holds that app.js, db.js, ui.js, public-url.js and server.js contain no process.env at all, so a new setting cannot be read quietly somewhere else)
[x] 334. A guard against a missing environment variable, with a clear message (done: a wrong PORT, NODE_ENV or AUTOHUB_SLOW_QUERY_MS throws at start-up naming the variable, the value it was given and what it expected, instead of failing on a page later)
[x] 335. One data layer with two schema files (was "a check that the app runs on SQLite and Postgres with the same code"; the owner's call is that Postgres support is out of scope: it would mean a driver and a second code path, and the no-dependencies line stays. What exists instead: one data layer in src/db.js over SQLite for the running app, db/schema.sql as the MySQL schema for the submission, and db/schema.sqlite.sql as the same model for the runtime, both kept in step by the migration tests)
[x] 336. A note in the README about the two schema files (already there: the project structure says db/schema.sql is the MySQL submission version and db/schema.sqlite.sql is the same schema for the SQLite the app runs on, and the database section says which one the app reads)
[x] 337. A schema diagram that matches the SQL exactly (done: the diagram was already drawn from db/schema.sql by scripts/er-diagram.mjs, but nothing held it there. A test now re-runs the script and fails when docs/er-diagram.mmd or either SVG is not what the schema would draw now, and a second test checks every CREATE TABLE in the schema appears in the diagram)
[x] 338. A route list generated from the code, not written by hand (done: scripts/routes.mjs builds the app without listening, reads the router's own table and writes docs/routes.md - 235 routes grouped into the shop, the console, the API and the app itself - and tests/routes-list.test.mjs fails when the file on disk is not what the router would write now)
[x] 339. A comment at the top of each file saying what it owns (already there, and now held: a test walks every file in src, src/routes and server.js and fails when one opens with code instead of a sentence saying what it is for)
[x] 340. A lint pass with no unused variables (done: scripts/lint.mjs checks every .js and .mjs file with node --check and reports a name that is imported at the top of a file and never used again - the way a require outlives its only caller. No package needed, npm run lint runs it, and tests/lint.test.mjs holds the count at zero. It came back clean, which is the answer the item asks for rather than a rewrite)
[x] 341. A dependency list with a reason for each package (there are none, and the README says so with the reason: node:sqlite for the database, node:http for the server, Chrome for the PDFs and icons, node --test for the tests, so the install step is a clone)
[x] 342. A check for outdated packages, without upgrading blindly (done: the project has no packages, so the honest check is to keep it that way. npm run deps:check asks npm for anything out of date and finds nothing to ask about, and a test holds that package.json stays free of dependencies and that the README says so with the command)
[x] 343. A single date format used everywhere (done: dates come from ui.fmtDate, fmtDateTime and the wall-clock pair, which read Cairo time through src/time.js; a test fails when a route formats a date with toLocaleDateString or toLocaleTimeString. One exception is written down with its reason: the analytics chart axis wants "Mon 15", a short label rather than a date)
[x] 344. A single currency format used everywhere (done: ui.money is the one formatter, and the two places still building an amount by hand - the purchase-request log line and the discount-approval note - now use it, so an amount cannot print as "EGP 1,150,000" in one message and "١,١٥٠,٠٠٠ ج.م" in the next)
[x] 345. A check that a number is never shown with the wrong currency (done: a test scans every route for an amount written into a message by hand - a toLocaleString in an activity detail, or a literal EGP before an interpolated number - and holds that none are left. The English meta descriptions for search engines are not page money and keep their own wording)
[x] 346. A guard against a form being submitted twice (done: the client refuses a second submit of a form that is already on its way and quiets the button, so a double click on Save cannot write the same note or the same sale twice. Nothing is disabled until the browser has started sending, so a form a confirmation dialog or a validation check stops keeps its button, and the back button gives it back)
[x] 347. A guard against an upload larger than the limit (already there: the body reader stops at the limit and the app answers 413 with a page that says the photos can be up to 6 MB and to try a smaller one, rather than a 500)
[x] 348. A guard against a file that is not an image (already there: a car photo or a job photo must be JPG, PNG or WebP, the form says so, and the upload path refuses anything else instead of storing it)
[x] 349. A check that every route needs a login unless it is public on purpose (done: tests/public-routes.test.mjs asks the router for all 235 routes, calls every GET with no session and fails if one answers as readable without being on the public list - 31 routes are public, the other 99 reads answer 303, 401 or 403)
[x] 350. A list of the public routes in the README (done: a "What is public" section groups the 31 open paths by why each is open - the shop window, the branch and model pages a crawler may index, the five things a visitor may ask for without an account, the health check and the public read side of the API - and a test holds that the section names them)
[x] 351. A note about how the demo data is reset (already there: the README section on the demo reset describes both the command line and the button in the admin console, and the first section lists node server.js --reset beside the way to start the app)
[x] 352. No scheduled reset, on purpose (the owner's call: a demo that wipes itself under a visitor is worse than one somebody resets by hand, and the host offers no cron. The manual button at /admin/demo and node server.js --reset are both documented, and the README says the reset is manual deliberately)
[x] 353. A backup script with a restore that has been tested (done: the script and its --list and --restore were already there and the README documented them, but nothing proved a restore worked. A test now takes a backup of a real database, changes a branch name and a car price, restores, and finds both back - and checks the copy the script keeps of the file it replaced, so a restore can itself be undone)
[x] 354. A note about where the backups live and for how long (already there: the README says the snapshots go to data/backups, that --list shows them, that --restore copies the current database aside first, and that the same folder feeds the /admin/backups page)
[x] 355. A single place for the Arabic strings, ready for translation (already there: src/i18n.js holds the exact-string dictionary and the patterns, one page is translated in one pass at the end of a request, and every heading, sentence, placeholder, title and aria-label goes through it)


## Documents and the repository

[x] 356. A README section that maps each screen to the requirement it answers (already there: section 4 walks the requirements - entities, CRUD, the reservation flow, the reports, the API - and names the screen that answers each one)
[ ] 357. A screenshot in the README taken from the live demo
[x] 358. A short changelog per round (already there: CHANGELOG.md, held in step by tests/changelog.test.mjs)
[ ] 359. The walkthrough video linked from the README
[x] 360. An English and an Arabic run guide kept in step (done: README-OFFLINE.md carries the Arabic half first and the English one after it; a test holds that both are there, that both name the same three start files and the same Node version, and that both halves have the same number of numbered steps, so one cannot be edited alone)
[x] 361. A CONTRIBUTING note naming the team roles (already there: CONTRIBUTING.md, with tests/contributing.test.mjs holding what it promises)
[x] 362. A licence line (done: the README ends with a Licence section saying MIT, that the code is the team's own, that the photographs carry their sources in docs/PHOTO-CREDITS.md, and that the demo data is invented)
[x] 363. A note on the browser versions tested (done: the README has a Tested on section saying the pages were checked in Chrome, headless, at 1440 and 390 wide, and that the screenshots in docs/screenshots are those renders; a test holds that the note names a browser)
[x] 364. A note on the database versions tested (done: the same section names Node 22.24 and its built-in SQLite 3.54, and says nothing else was installed - no database server, no framework. A test reads the version the suite runs on and fails if the note drifts from it)
[x] 365. A page that lists every API endpoint with an example (already there: /staff/api, «واجهة REST», built from the same table docs/api.md carries and linked from the console menu)
[x] 366. A Postman collection that matches the current endpoints (done: the collection was missing the token refresh request; it now carries 20 requests, and a test reads the endpoint table out of docs/api.md and fails when a documented path has no request in the collection, matching :id against a real id or a collection variable. A second test fails when the file on disk is not what scripts/postman.mjs would write)
[x] 367. A note on how to import the Postman collection (done: four steps in the README - Import the file, set baseUrl, run Get token (admin) first because its script stores {{token}}, and refresh when a long session is about to expire - held by a test)
[x] 368. A page that explains the ER diagram in words (already there: /staff/schema, «تصميم قاعدة البيانات», with docs/schema-notes.md generated from the schema beside it)
[x] 369. A page that explains the status rules with a diagram (done: /staff/status-rules draws the four car states, the five service states and the five test drive outcomes as chips with the reason under each, and the service moves as a from/to table read straight out of JOB_TRANSITIONS, so the explanation cannot describe a rule the app does not keep. Linked from the roles page, in Arabic as well, with a test that every state the constants hold appears on the page. Seen at 1440 and 390)
[x] 370. A page that explains the roles with a table (already there: /staff/roles, «الأدوار», a matrix of what each role may do, held by tests/role-matrix.test.mjs)
[x] 371. A page that explains the demo accounts (already there: the README's demo accounts table and the training guide at /staff/guide, which walks each role through what it can see)
[x] 372. A one-page 'what to click in five minutes' sheet (already there: /tour, «خمس دقايق في أوتو هب», a five-stop walk through the site that a visitor can follow without an account)
[x] 373. A troubleshooting section for the common failures (done: a table in the README of the ten failures a person actually meets - an old Node, a port already taken, a bad environment value, a cached stylesheet, a picture over 6 MB, the free host waking up, test rows left in the demo, a locked login, a restore that did nothing because the app was running, a table missing after an update - each with what it means and what to do. A test checks the messages quoted are the ones the code prints)
[x] 374. A note about the free host's cold start (done: the troubleshooting section explains that the free instance sleeps, that the first visit takes a few seconds and the page says so, and that a screenshot taken then is a slow page rather than a broken one. A test holds that the banner the app shows really says "The server just woke up")
[x] 375. A note about the photo sources and credits (already there: docs/PHOTO-CREDITS.md lists every photograph with its source and licence, and the README points at it from the car photos section)
[x] 376. A note on what was cut and why (done: a table in the README of seven things deliberately left out - PostgreSQL as a second runtime, a scheduled demo reset, sending email or SMS, taking a real payment, a second currency or language, a mobile app, and the walkthrough video - each with the reason. A test checks the claims that can be checked: no provider in the code, no dependencies, prices in EGP only)
[x] 377. A note on what the team would do with another month (done: the README groups the open ideas into four themes - deeper reports, phones done properly, the offline copy proven, and small proofs rather than features - and says plainly that none of them is blocked by anything but time)
[!] 378. The team's names and the course wording, which need his approval
[!] 379. A public description of the project in his voice
[!] 380. A decision on whether the repository stays public


## Phone, PWA and offline

[x] 381. An install prompt that appears once and can be dismissed for good (already there: the prompt waits for the browser's own beforeinstallprompt, is never shown inside the installed app or in a browser that cannot install, and remembers either choice in localStorage so it does not ask again)
[x] 382. An offline page that explains what still works (already there: /offline is in the service worker's shell and answers a navigation that fails, saying what is still readable and what needs a connection)
[x] 383. A cache-first strategy for the shell and network-first for the data (already there: public/sw.js keeps the shell - the offline page, the stylesheet, the script, the fonts, the icons, the manifest - cache first because it only changes with a new build, serves pages network first with the cached copy as the fallback so a signed-in screen is never stale, and leaves /api requests alone)
[x] 384. A safe-area inset under the bottom bar (done with 390: the bar's padding takes env(safe-area-inset-bottom) and the body reserves the same space, so the home indicator never covers the last label and the footer is not hidden behind it)
[x] 385. A landscape layout for the dashboard tables (already there, and held by tests/landscape-tables.test.mjs: in landscape under 560px tall the rows tighten to 13px with 6px padding, the wrapper owns the scroll with a height of the viewport minus the header, and the column headings stick to the top of that box so they no longer scroll away with the rows. The dashboard tables are all inside .table-wrap, so the rule reaches them)
[x] 386. A check that the manifest icons exist at every declared size (done: a test reads the manifest, then reads the width and height out of each PNG header itself, so an icon that is missing or the wrong size fails - and holds that one icon is maskable and the theme colour is a colour)
[x] 387. A splash screen that matches the theme colour (done: the manifest's background and theme colours were typed in separately from the stylesheet and had drifted - #f6f8fb against a page that is #f5f7fb, and #0f172a against an ink of #0d1b2a, so the phone opened on a flash of a colour the app does not use. Both now match the tokens, the meta theme-color in both shells matches the manifest, and a test reads the tokens out of the CSS and holds them)
[x] 388. A check that the app opens offline after one visit (done: a test reads the service worker - the shell list has its files and every one of them is a file the app serves, the offline page is in the list, a navigation that fails falls back to it, /api is left alone, and the static files carry a cache header. A real offline run needs a browser with a service worker, so this holds the worker rather than pretending to click through it)
[x] 389. A note on what the offline copy cannot do (done: README-OFFLINE.md now says, in both halves, that the offline copy takes nothing from a server, sends no email or messages, cannot load pictures that live on the internet, and does not sync between two machines)
[x] 390. A mobile bottom bar with the four main pages (done: on a phone the shop carries a bar with Cars, Branches, Services and the fourth tab matching who is looking - Log in for a guest, My account for a customer, the console for staff - each with an icon, the current page marked, and the bar hidden above 720px where the header menu does the job. In Arabic as well, and seen at 390. The labels are one short word each - Cars, Branch, Service, and Account or Console or Log in - and the bar sizes every tab to its own label, because four equal columns cut "Branches" and "Services" to an ellipsis on a 360-wide phone and cut the Arabic console tab even at 390. Measured at 360: 35, 55, 58 and 62 pixels needed, nothing clipped; no ellipsis rule is left on a tab label)
[x] 391. A mobile filter sheet instead of a column (already there: on a phone the eight-field panel starts closed behind its own title - a 38px bar with a caret - so the first car is on the screen instead of below a column of fields, and it opens from that title. The script adds the class, so with JavaScript off the panel stays open exactly as before and the filters can never be locked away. It is a panel that folds rather than an overlay sheet, which also keeps it clear of the new phone bar at the bottom)
[x] 392. A mobile car card that fits three to a screen (done: on a phone the card turns on its side - the picture takes a fixed 128px at the start of the row and the words fill the rest - so a card is 177px tall instead of 398px and three fit in the list window of a phone screen where one did before. Nothing is dropped: the notes stay on one line with an ellipsis and the age chip keeps its own line. In Arabic the picture lands on the right by itself, and seen at 390 with the cards in view)
[x] 393. A mobile invoice that prints the same as the desktop one (done: a printed sheet is laid out for paper, not for the window it was started from. Two things could fork it - markup that answers the device, and a stylesheet whose narrow-window rules fire on paper, because A4 is 794 CSS pixels wide with its default margins, so a bare max-width: 720px block applies to print. Every width, height and orientation query is now "screen and (...)" and tests/documents-print.test.mjs holds that, including that no media feature lost its colon. The same test fetches the invoice with a phone user agent and with a desktop one and compares the sheet line for line, so a device-dependent fork fails. Proven on paper: the invoice printed from a 390-wide window and from a 1440-wide one is the same A4 page with the same text. Also taken off the paper: the in-sheet "Tax invoice" / "Invoice" / "Back to the invoice" buttons, which are ways through the app, not part of the document)
[x] 394. A check that no table scrolls sideways on a phone (done: a test reads every table in src and fails one that is neither inside .table-wrap nor a printed sheet - a contract laid out for paper uses .doc-table, .print-table or .sheet-parts-table. It found four page tables with no wrapper - the customer's extra-work list, the dashboard's stock-by-branch table, the endpoints table and the reports-as-files table - and they are wrapped now. The wrapper takes the sideways scroll and the page cannot: html and body are overflow-x clip, and the staff dashboard and the catalogue measure 375 wide in a 375px frame with no overflow)
[x] 395. A check that every form can be filled with one thumb (done: on a phone every control a person taps is at least 44px tall - the buttons that are not small, the fields, the selects and the textareas, plus the menu links - while the small buttons inside a table row keep their size, because a row of them at 44px would be taller than the data it edits. The forms already fold to one column at 720, and a test holds both halves)
[x] 396. A check that the date picker works on a phone (done: on a phone every field is 16px, because a field under that makes the phone zoom the whole page as soon as it is focused, and the date parts the page builds are 44px tall for a thumb. The parts are selects, so the phone shows its own wheel rather than a keyboard, the native date input stays in the form as the value carrier, and a test holds all of it and checks that every field named for a date in the app is a date field and not a box to type one into)
[x] 397. A check that the photo upload works from a phone camera (done: the field takes a picture from the camera or the library - no capture attribute, which would take the library away - it names the three formats the server accepts, it sits inside the label that names it so the whole row is the tap target, the form is multipart, and the 6 MB limit is written under the field and held in src/photos.js as the same number)
[x] 398. A photo that is resized before upload on a slow connection (done: before a photo leaves the phone the page draws it through a canvas and keeps the long edge at 1600px as a JPEG at 0.85, which turns a 5 MB camera picture into a few hundred kilobytes. A file already under 300 KB is left alone, a picture the browser cannot decode goes up as it is, and the server still has the last word on what it accepts. Without the script the form posts exactly as before)
[x] 399. A retry when an upload fails (done: if the connection drops or the request times out, the same file is sent once more and the note under the bar says so; if that also fails the person is told plainly and the button comes back. The limit is one more try, so a dead connection cannot loop)
[x] 400. A progress bar for a slow upload (done: the bar is fed by the upload's own progress events, not a timer, and it carries role="progressbar" with aria-valuenow kept current for a screen reader. It is built the first time a photo is sent, drawn from the palette, and seen rendered at 390 with the note under it; the flow itself is covered by tests rather than by a real upload from a phone)


## The demo experience

[!] 401. The keep-alive workflow is committed but GitHub Actions has never run it; he has to enable it or accept the cold start
[x] 402. A demo banner that says the data is sample data (already there: demoBanner() prints "Demo build: every car, price and name here is sample data." with a link to the tour, and only when the build is the demo - config.demo - so a real showroom never carries it. Held by tests/demo-banner.test.mjs and demo-banner-flag.test.mjs)
[x] 403. A reset button that says how long the reset takes (already there: the button is labelled with the last reset's own figure - "The last reset on this server took 4.2 seconds" - read from the demo.resetMs setting, and before the first reset it says the first one times itself and the figure appears here afterwards, rather than showing a zero. It sits behind a confirmation and is manual on purpose)
[x] 404. A 'cold start' note that appears only while the server is waking (already there: ctx.coldStart is true only while Date.now() - startedAt is inside the cold-start window, and the strip is printed on both shells from that flag, so it is gone once the server has been up. Measured at 390: 57px tall for two lines; at 1440: 37px for one. A test holds it to its own text, so a second line can never be cut)
[x] 405. Sample photos that load fast on a phone connection (already there and measured by tests/photos-weight.test.mjs: the catalogue is 800x600 at about 87 KB a photo, only the first card is eager, everything else is lazy with decoding async, and the size a page declares is the size the file really has, so the grid does not shift as pictures land. The car art itself is drawn in the page, so a card with no photo costs nothing)
[x] 406. A seeded dataset that covers every status (already there: tests/seed-coverage.test.mjs asks the seeded database for every status the screens offer - the four car states, the five service states and the five test-drive outcomes - and fails when one is missing, so no screen in the demo is empty. Green now)
[x] 407. A guest login that lands on a read-only dashboard (already there: "Enter as a guest" on the login page posts to /guest/enter and lands on a dashboard built from read-only queries, with the page saying you are browsing as a guest and nothing here can be changed, and a way back out. Held by tests/guest-mode.test.mjs)
[x] 408. A demo script for a five-minute presentation (done: docs/DEMO-SCRIPT.md - nine timed beats from 0:00 to 5:00, each with the page to open, the button to press in Arabic and the English in brackets, what to say and what proves it, plus what to do when the host is asleep or the data is a mess, and the account table. Every address in it is checked against the app's own route table, every login against the seeded accounts, and the one-click labels against the login page, so the script cannot send you somewhere that does not exist. Linked from the README)
[x] 409. A short screen recording of that script (done: docs/screenshots/autohub-demo.mp4, 31 seconds, silent, made from the app and not from slides. scripts/record-demo.mjs drives a real Chrome over the DevTools protocol - no puppeteer - keeps the frames the browser sends while each page loads, and ffmpeg holds every frame for as long as it was on screen: the catalogue, a brand filter, one car, the branches, the sales dashboard and the reports, in the order docs/DEMO-SCRIPT.md gives them. --warm=92 waits out the cold-start strip first, which is what the committed file did, and the demo script now points at the recording)
[x] 410. A page that lists what the demo can and cannot do (done: the tour page - the page a visitor is handed - now carries "What this demo does, and what it does not", two lists side by side on a wide screen and stacked on a phone, in Arabic as well. Five things it does and five it does not: no real payment, nothing sent by email or SMS, one currency, no working without a connection, and a reset that is manual on purpose. A test holds the claims that can be checked against the code - no dependencies, one money formatter and no second currency in the dictionary, the reset is a button and nothing schedules it, and the service worker exists for the offline copy - so the page cannot deny a feature the app has or promise one it does not. Seen at 390 in Arabic and at 1440 in English)
[x] 411. A check that every demo account can still log in (already there: tests/test-accounts.test.mjs signs in as every role and fails if the account does not get in, then opens the page its training note points at and fails if it is empty - so a seed change that breaks a login or empties a demo screen is caught before a deploy. The other salespeople are covered too, each on a different branch)
[x] 412. A note when the demo database was last reset (done: /admin/demo now says when, not only how long - "The demo data was last put back on Thu, 17 Dec 2026, 2:55 am" - read from the time the reset wrote its own measurement row, and before the first reset it says plainly that the data has not been put back since the database was made rather than printing an empty date. In Arabic the date reads in Arabic too)
[ ] 413. A faster first paint while the server wakes
[ ] 414. A friendly page instead of a host error page
[x] 415. A check of the first load on a phone connection (done: a test measures what a phone really fetches for the first screen, over the wire and asking for gzip - the page, the stylesheet, the script, the icon and the one picture above the fold. It is about 70 KB today: 6.6 KB of HTML, 26.1 KB of CSS, 25.8 KB of script, 11.3 KB of icon and 0.6 KB of car art, with every other picture on the page lazy. The budget is 120 KB, so it may grow with care and a change that doubles it fails here rather than on somebody's phone)
[x] 416. A measurement of the cold start, so the note is honest (done: the first request after the process starts times itself and writes the figure to Setting, and /admin/demo shows it - "The first request after this server started took 4.2 seconds." A request that arrives in a millisecond is a server that was already awake, so nothing is written over a real figure, and before there is one the page says the first request is timed and the figure appears afterwards)
[ ] 417. A fallback page hosted elsewhere that explains the wait
[ ] 418. A QR code for the demo link
[x] 419. A print sheet with the demo accounts (done: a card on /admin/demo lists every staff login read from the database - role, name, email and how to sign in - with a print button the print view hides. It prints no password and no hash: what is stored is a hash, which is no use on paper, so the sheet points at docs/test-accounts.md for the passwords and says which button signs you in. Printed to PDF and read page 2: the sidebar and the button are gone, the table is whole, and the footer carries the date)
[x] 420. A short list of what to say on each screen (done: the demo script ends with a table of eleven screens and one sentence for each, in the order you meet them - the catalogue, the filters, one car, the test-drive form, the customer account, the sales dashboard, the reports, the role matrix, the activity log, the read-only tour and the demo page. For the seconds between clicks. A test holds it: at least eight rows, every row a real sentence rather than a label, and the catalogue and the demo page both in it)


## Ideas that need him, a device or a decision

[!] 421. A real phone test of the grid, the filter sheet and the upload
[!] 422. A real phone test of the install prompt
[!] 423. A check on a laptop with no dedicated graphics card
[!] 424. A check of the printed invoice on a real printer
[!] 425. A decision on whether the free host stays or a paid one is used
[!] 426. A decision on whether real customer data may ever go in the demo
[!] 427. A decision on whether the keep-alive is allowed to run
[!] 428. A decision on whether to collect payment, which needs a provider
[!] 429. A decision on the licence
[!] 430. A decision on whether the docs stay in the repository or move to a site
[!] 431. The course name, the year and the supervisor's name
[!] 432. His approval of the copy on the public pages
[!] 433. A photograph of the project being presented, if one exists
[!] 434. A word on whether the team wants their names shown
[!] 435. A word on which branch data may be shown in screenshots
[!] 436. A decision on whether the walkthrough video is public
[!] 437. A decision on whether the API stays open to the demo
[!] 438. A decision on whether to keep the Arabic interface first
[!] 439. A decision on whether to publish the reports page
[!] 440. A decision on whether to seed more cars for a richer demo


## Long shots

[x] 441. A second showroom theme for a partner brand (done: a third theme, "partner", in the same switch the visitor already has - light, dark, partner, then round again. It changes the accent and nothing else: the layout, the spacing and the wording stay the ones staff know, because a partner brand is about colour, not about a different app. The partner's teal lives in the palette as three named tokens and the theme block only repoints --accent, --accent-dark and --accent-soft at them, so no rule elsewhere knows a partner exists and the "no new hard-coded colours" rule still holds (the palette test confirms the count did not rise). The theme is validated at the switch: an invented value falls back to light rather than being worn, and the choice is saved per user like the other two. tests/partner-theme.test.mjs checks the switch reaches it, the page wears data-theme="partner", the invented value falls back, the block uses tokens, and the Arabic name. Seen at 1440 in English)
[x] 442. A customer-facing app that reads the same API (done: /app is a public page that is a client, not a server render. The server sends a shell with a search box, a branch picker and a script; every car arrives from GET /api/cars in the browser, and the branches from GET /api/branches. It shows how many of the total it has drawn and loads more twelve at a time, and the note under it says where the cars came from and that a phone app would do exactly this. The branch picker sends the branch id because that is what the API filters on. tests/customer-app.test.mjs checks the separation rather than the looks: the shell carries no car of the showroom in its markup, the two endpoints answer with every field the card prints, and the API counts the same cars the database holds for a branch. docs/routes.md regenerated to 248 routes)
[x] 443. A WhatsApp message that confirms a test drive (done: every booking row on /staff/test-drives carries a Confirm on WhatsApp button that opens WhatsApp on the staff member's own phone with the message written - the customer's name, the car, the branch and the time, all read from the booking rather than typed again. The app never sends it: there is no WhatsApp Business account behind the demo, and a page that claimed to have messaged a customer would be lying about the one thing the customer would notice. A line under the table says exactly that. The number is turned into the international form WhatsApp needs (0101 234 5678 -> 201012345678, a +20 number left alone, a 00 prefix dropped), and a customer with no number on file gets no button. The message follows the page language: Arabic customers get the Arabic sentence. src/whatsapp.js holds the number and the wording, and tests/whatsapp-confirm.test.mjs covers the number shapes, both languages, the link built from a real booking and the no-number case. Seen at 1440)
[x] 444. A printed job card with a barcode (done: the job card prints its number as a Code 39 barcode beside it, drawn as an SVG by src/barcode.js - 43 characters plus the start/stop star, three of the nine elements wide, no checksum, which is the code every hand scanner reads out of the box. It prints at a fixed 52mm so it cannot shrink with the layout, and it is black on white whatever the theme. The pattern table is pinned in a test against Nayuki's implementation character for character, because a barcode is either right or it is noise: one flipped element scans as a different job number. Printed to PDF and read page 1: the code sits under the number, sharp. No scanner here has actually read it, which is the one thing left)
[x] 445. A barcode scanner page for the parts store (done: /staff/scan - one field for the number, because a hand scanner is a keyboard that types the code and presses Enter, so the page works with a scanner, with a phone camera where the browser can read a barcode, and with somebody typing the number off a soggy card. A scanned number opens the job card it belongs to; a number from another branch is refused exactly like one that does not exist, because a manager's branch scope covers the paperwork too; a number that is not a job says so in an alert and repeats what it was given. The camera button only appears where BarcodeDetector and a camera exist, and it fills the same field rather than opening a second path. The page also made the Permissions-Policy header true: the camera is now allowed for this site alone, which is the first page that asks for it. Arabic as well, seen at 1440 and 390, tests/scan-page.test.mjs holds all five cases)
[x] 446. A dashboard on a wall screen that refreshes itself (done: /staff/wall - the branch in the session, five counts in large type on a dark ground (cars available, in the workshop, test drives waiting, jobs open, requests waiting), the time the page was drawn and a line saying it refreshes every minute. The refresh is a meta refresh, so a device with no script running stays current, and there is no money on it: a figure somebody reads from three metres away should be a count, not a total that changes under them. It has its own four colours in the palette, because every other token flips with the theme and a workshop wall does not. Seen at 1440 after the fix, and the first look caught the bug: the page had come out light with white labels on it)
[x] 447. A comparison of two branches on one chart (done: a card on /staff/reports with two branch pickers and one chart, a pair of bars per month for the last six months on a shared scale, each bar printing its own number so nothing depends on the colour. The page opens on the two branches that have taken the most, and the pair travels in the query string, so a comparison can be sent as a link. The table under the chart repeats the same figures and adds the difference, so the drawing can be checked rather than trusted. A manager sees only branches in their scope. The note says what the bars count (live sales dated inside that Cairo month, one bar per branch) and that the demo's recorded sales start in August 2026, so a month before that is empty because nothing was recorded there. Two pixel checks fixed real defects: on a phone the month label was squeezed to one letter per line and the branch names stayed English inside a composed sentence, so the phone version gives the month its own line and the name and the figure separate elements; and the difference cell was a hand-built "+EGP ..." that came out untranslated, so it is money() now, negative when the second branch took more. tests/branch-comparison.test.mjs reads the month row back against the sales in the database, checks the default pair is the top two by revenue, and checks the Arabic. Seen at 1440 in English and 390 in Arabic)
[x] 448. A forecast of next month's sales from the last year (done: a card on /staff/reports headed Next month. With fewer than twelve months of recorded sales it refuses in words - "No forecast: 5 months of recorded sales, and a forecast needs 12" - and prints no figure at all, the way "Not recorded" works elsewhere. With a year of history it prints the average of the last twelve months, with the twelve months listed under it, and says that is what it is: no seasonal adjustment, and a month with no sale counts as zero. The months are counted from the first recorded sale to this month, so four busy months a year apart cannot pass for a year of trading. The rule lives in src/forecast.js, away from the page, and tests/forecast.test.mjs checks the refusal, the average and both states of the card against the rows the page read. Measured before building: the demo holds five months (Aug-Dec 2026) and thirteen sales, so on the demo this card refuses, which is the honest answer)
[x] 449. A page that shows the schema as an interactive diagram (done: /staff/schema keeps the two diagrams and now adds every table as the database has it - columns, types, whether they take a null, which column is the key, and what each table points at - read from sqlite_master and PRAGMA rather than typed, so the page cannot describe a table the build does not have. A search box filters the cards by table or column name and says how many are left, the jump chips follow the same filter, and without the script the page is the whole list. Seen at 1440 with "price" typed: 8 of 62 tables, chips and cards agreeing. Two bugs the look caught: the chips ignored the filter, and a chip kept its own display so [hidden] never hid it)
[x] 450. A small CLI that seeds a demo database from a JSON file (done: node scripts/seed-json.mjs --file showroom.json --db demo.db, and --dry-run to see the count without writing. A branch needs only a name; a car needs brand, model, colour, a year between 1950 and 2100, a price and optionally a branch, mileage, status, plate and arrival date. A file with anything wrong writes nothing at all and lists every bad entry by its position, so a long file is fixed in one pass rather than one run per mistake. Everything goes in inside one transaction, and a car already there - same brand, model, year and branch - is skipped, so a second run adds nothing. tests/seed-json.test.mjs runs the script for real against a throwaway database and checks the cars arrive, a second run skips them, a bad year writes nothing, and --dry-run leaves the database alone)


## More ideas, to reach five hundred

[x] 451. A saved-search digest page showing the last digest (done: /account/digest, reached from a "The last digest" button on the saved-searches card. The price drops recorded for the customer's saved searches, grouped by the Cairo day they happened, newest day first, with one row per drop: the car, what it was, what it became, what came off, and the search it matched. Each day says how many drops it holds and what they came to, so a list of prices is not left to be added up in the head. A day with no drop is not listed at all rather than shown as a zero, and a customer with no drops gets the app's own empty state rather than an empty table. The page says nothing is emailed and that it is the digest - there is no mail behind the demo. tests/saved-search-digest.test.mjs writes drops on two days and checks the grouping, both day totals, the prices and the empty state, and the Arabic (the day counts are patterns with live numbers). docs/routes.md regenerated to 249 routes)
[x] 452. A compare-three-cars table (already there: /compare-cars puts up to three cars side by side as one table - the limit is COMPARE_LIMIT in src/routes/growth.js, and the tray in the session is capped at the same number, so the bar and the table cannot disagree. A link that names its cars fills the tray, and fewer than two is refused with a message rather than an empty table)
[x] 453. A monthly payment calculator on each car page (already there: the car page carries the instalment calculator in the buy card - price, deposit and term, the monthly figure and what of it is the cost of borrowing, running the same annuity as src/instalments.js, which writes the same plan out month by month so the one-line answer and the schedule cannot disagree. Held by tests/instalment-plan.test.mjs)
[x] 454. A trade-in estimate form with a rough formula (already there: /trade-in takes the car, its year, mileage and condition and answers with a price range on the spot, worked out from the new price, the age and the wear (tradeInOffer in src/routes/engage.js), then stores the enquiry with a reference to quote on the phone. Now held by tests/trade-in-and-finance.test.mjs, which submits one and checks the range, the reference and the stored row, and one half-filled form and checks the errors come back with what was typed kept)
[x] 455. A test drive calendar that shows booked slots (done: /staff/test-drives/calendar - the month as seven equal columns starting on Saturday, each booking on its day with its time and customer, today marked, and every day linking to that day in the list. Previous, This month and Next month walk the calendar, and the list carries a The month button. A manager sees only their own branch's month. On a phone the seven columns become day numbers with a count badge and the day opens the list, because seven columns of a phone is not a place to read a name. In Arabic the month and the count are Arabic (ديسمبر ٢٠٢٦, ٨ حجز في ديسمبر ٢٠٢٦). tests/drive-calendar.test.mjs covers a booking on its day, the month walking, a short month having no 29th, the branch scope and the Arabic. Seen at 1440 in English and 390 in Arabic; the first two looks caught a grid that put every cell in the wrong column)
[x] 456. A branch map with pins (done: a card at the top of /admin/branches draws every branch as a numbered pin on a coarse outline of Egypt, from Latitude and Longitude on the branch record (a new nullable pair of columns, seeded with the district each branch names). Pins that land on top of one another are nudged a few pixels apart so every number can be read, and the legend under the drawing names each branch with its stock count in the same order; a branch with no position is named rather than dropped. The page says what the drawing is: a plain outline, true to the coordinates between pins, not true to roads, city limits or the coastline. Longitude is squeezed by cos(latitude) so the country is not stretched east to west. tests/branch-map.test.mjs checks one pin per positioned branch, the numbering, that a northern branch is drawn higher, that a branch with no position is reported, and that the page carries the card. Seen at 1440)
[x] 457. A service reminder badge on the account page (done: the "My cars" stat on /account carries a count of the cars that are due a service, in the same orange pill the per-car reminder already uses, and it links to the garage so the reason is one tap away. The count and the per-car notes come from one pass over src/service-due.js, so they cannot disagree, and the badge is absent rather than reading zero when nothing is due. The reminder on each car stays as it was. In Arabic the badge reads "١ سيارة تحتاج صيانة" through a pattern in src/i18n.js. tests/customer-cars-services.test.mjs checks the count, the link to #garage and that it disappears once the car is serviced. Seen at 1440 in English and 390 in Arabic)
[x] 458. A documents folder with invoices and contracts (done: /account/documents - every invoice, contract, receipt and tax invoice this customer has, newest sale first, each with the car, the date it was sold and a View and a PDF link. The links point at the same documents the sale row points at, so nothing can exist in the folder and not on its sale, and a customer who has bought nothing gets a sentence rather than an empty table. Reached from a My documents button on the account page. In Arabic the count reads "٨ مستند في ٢ عملية شراء" and the header is مستند, checked at 390; tests/documents-folder.test.mjs covers the count, every link opening, one customer never seeing another's folder, the empty case and the Arabic)
[x] 459. A download-the-invoice-as-PDF button (already there: the customer's own documents leave as PDF from three routes - /account/sales/:id/invoice.pdf, contract.pdf and receipt.pdf - generated in src/documents.js and reachable from the sale row in the account area)
[x] 460. A print-the-contract view (already there: src/documents.js builds the sales contract and the invoice as printable documents - the numbered invoice, the five terms of the contract, the stamp block and the signatures - each with its own print page and the same content as the PDF)
[x] 461. A finance application form with validation (already there: /finance asks for the name, phone, deposit, term, monthly income and employer, refuses a half-filled application with the field named and the typed values kept, and stores a complete one as Submitted - optionally against a car, which the page names with its price. Held now by tests/trade-in-and-finance.test.mjs, which submits an empty form and a complete one and reads the row back)
[x] 462. A reserve-for-48-hours hold on a car (already there: Car.HoldUntil and HoldCustomerID, set for 48 hours from the press and cleared when it runs out (src/cars.js). The person holding the car sees how long is left on the car page and on their own page, and anybody else is told it is held by someone else and refused rather than half-booked)
[x] 463. A price history line on the car page (already there: the car page reads CarPriceHistory and prints the line under the price - what it was and what it is now, with the date of the change - so a cut is visible rather than remembered)
[x] 464. A views counter per car for the staff report (done: the stock list on /staff/cars has a Views column, one number per car, counted from the CarView rows the car page writes. It is one grouped query per page for the fifty cars on it, not one per row, and the page still builds in 7-11 ms at 89 KB with 3,046 cars in stock. A line under the table says what the number counts - customer page opens, recorded on the server, staff previews not counted - so a car nobody has opened honestly reads 0 rather than a dash. tests/staff-car-views.test.mjs inserts views for a car on the first page, reads the cell back, checks a car with none reads 0, checks a staff preview writes no view, and checks the column and the note in Arabic. Seen at 1440)
[x] 465. A favourite heart on the car cards (already there: the save button on the car page and on the cards, "Save this car" and "Saved to your cars", with /account/favourites listing what was saved)
[x] 466.A recently viewed strip (done: the foot of a car page carries a Recently viewed strip - the cars this visitor opened before this one, newest first, at most six, each as a normal card. The trail lives in the session rather than the database, so it belongs to whoever is looking: a shared showroom computer does not hand one customer another's browsing, a fresh visitor has no strip at all, and the car you are on is never in its own strip. A car that has since sold or been deleted drops out rather than offering a dead link. Seen at 390: Kia Cerato in the strip above Similar cars, after opening two cars in one session. Tests in tests/recently-viewed.test.mjs cover the first car having no strip, another visitor not seeing yours, and a sold car dropping out)
[x] 467. A similar cars row (already there: "Cars like it" at the foot of a car page - same body type and a price band around this one, drawn from the same catalogue rather than a hand-picked list)
[x] 468. A photo gallery with keyboard arrows (already there: the gallery moves with ArrowLeft and ArrowRight - and the arrows follow the page direction, so in Arabic the left arrow goes forward - in public/app.js)
[x] 469. A 360 photo placeholder with a note (already there, and it does better than a placeholder: the car page turns through the car - a car with four or more photographs spins through those, and one with fewer falls back to six rendered views, so every car has something to turn. The control is a range slider, so it works with a keyboard and on a phone)
[x] 470. A colour swatch picker on the car page (done: the catalogue filters carry the colours as dots under the colour select - one dot per colour with its name for a screen reader and its own tooltip, and "Any colour" as a chip to get back to everything. Each dot is a plain link that keeps the rest of the search and changes only the colour, so it works with no script and the address it lands on can be sent to somebody. On a phone the dot grows to a thumb (28px of colour inside 8px of padding). Seen at 1440 in the sidebar and at 390 with the panel open)
[x] 471. A spec sheet table (already there: /cars/:id/spec-sheet is an A4 sheet of the car's specification, and the same figures sit in the spec grid on the car page and in the comparison table. Held by tests/spec-sheet.test.mjs)
[x] 472. A safety rating block (done: the car page carries a Safety and warranty block with the rating as N / 5, kept in reading order on the Arabic page with a dir="ltr" span so it never reads 5 / 3; a car with no record says Not recorded rather than a zero. The rating lives on CarSpec.SafetyRating, filled by the seed for every car except every eleventh, so the demo shows the empty state too (migration 033, both schema files, tests/pages.test.mjs))
[x] 473. A warranty block (done: the same block prints the warranty in months from CarSpec.WarrantyMonths, Not recorded when the showroom has none)
[x] 474. A delivery estimate by branch (done: Delivery from this branch reads About N days from Branch.DeliveryDays - three days in Alexandria, two in Cairo, Giza and New Cairo, four in 6th of October - and Ask the branch when the branch has no figure. The estimate is the branch's because that is where the car stands)
[x] 475. A WhatsApp share button (already there: Ask on WhatsApp on the car page opens the branch's number with the car, its year and its price already in the message, so the person does not retype what the page knows)
[x] 476. A copy-the-car-link button (done: the car page carries its own address in a read-only field with a Copy the link button beside it, using the copy helper the console already had - one press where the browser allows it, and a selectable field where it does not, which is also what a person on a phone needs since the address bar is awkward to reach there)
[x] 477. A print stylesheet for the car page
[x] 478. A staff dashboard chart of sales by month (already there: the dashboard and the reports both draw the last six months as bars, from the same rows the table prints - the chart is a second reading of one set of numbers, not a second set)
[x] 479. A branch comparison table (already there: the reports page prints each branch with its sales, revenue and share of the total, with a row of bars above it carrying the same figures)
[x] 480. A stock ageing list with days in stock (already there: /staff/stock-ageing is a page of its own - every car standing now with a Days in stock column, banded by how long it has stood, and the dashboard prints the average days in stock next to it)
[x] 481.A price drop flag for cars over sixty days (done: a card at the top of /staff/stock-ageing lists cars that have stood more than sixty days whose most recent price change was a cut - days in stock, was, now, the size of the cut and the date - oldest first, because that is where waiting has cost the most. Only the latest change counts, so a car marked down and later put back up does not sit there as if it were still reduced. The seed gained three such markdowns so the demo shows real rows rather than an empty state: each cut ends at the price the car carries now, so no current price or total moved, and the insert runs after the sales because a sale is what turns a car from available to sold (picking earlier picked cars that were about to sell). Seen at 390: Nissan Juke, 110 days, 1,240,000 to 1,180,000, cut 60,000. tests/arabic.test.mjs now reads a car with no price history for the empty-state check, since car 1 has one now)
[x] 482. A bulk price update for staff with a preview (done: the bulk form no longer writes on submit. It answers with a preview of every ticked car - the price now, the price after, how far it moved ("Down EGP 105,000", not a minus sign that jumps to the end of a right-to-left run) and any branch move - and nothing is written until Apply, which works the plan out again from the database rather than trusting numbers carried in the form. tests/bulk-edit.test.mjs walks the two steps and proves the preview writes nothing and a cancel leaves every price where it was)
[x] 483. A role switch button that signs in as each demo role (already there: the login page has one-press buttons for the admin, a sales employee, a customer and the read-only tour, each with a line saying what that role can do - and the manager, deliberately, has none and signs in through the form)
[x] 484.An activity log filter by user (done: the activity toolbar has a Who picker beside the dates, and picking a name narrows the log to that person - the page says whose trail it is and every row is them. The list of names comes from the last month rather than only the range on screen, because the demo's own history is a week old and a picker with one empty choice is no filter; the choice rides in the address bar instead of the saved preference, so a forgotten name filter cannot make the log look empty. An empty result says 'Nothing recorded for this person in this range' rather than the bare no-activity line. Seen at 390: Who = Mohamed Ibrahem, the line under the heading, and one row. Tests in tests/activity.test.mjs narrow the feed and read the who column back)
[x] 485. A button that downloads a database backup (already there: /admin/backups makes a backup and lists it, and each one downloads from /admin/backups/:fileName behind the admin sign-in)
[x] 486. A restore-from-backup upload (done: /admin/backups takes an uploaded .db file, reads it without touching the live data and shows what it holds beside what the database holds now - cars, customers, sales, staff and service jobs, with the table count, the migrations recorded and the newest sale - then a second request replaces the tables in one transaction. The database as it was is backed up first, so the restore can itself be undone, and a file that is not SQLite or not an Auto Hub database is refused before anything is touched. Columns are matched by name, so a backup taken before a column was added restores what it has and leaves the new columns at their defaults (tests/backup-restore.test.mjs))
[x] 487. A seed reset button that rebuilds the demo data (already there: the button on /admin/demo rebuilds every table from src/seed.js, says how long the last one took and when it was, and the same thing runs from a terminal with node server.js --reset. It is manual on purpose)
[x] 488. A demo banner that says this is a demo (already there: demoBanner() prints "Demo build: every car, price and name here is sample data." with a link to the tour, and only when the build is the demo)
[x] 489. A no-index meta so search engines skip the demo (done: one switch, AUTOHUB_NOINDEX=1, puts the no-index meta on every page of the site - showroom, login and the error page alike - and it is ON by default - the owner's call, 17 Dec: a seeded fake showroom indexed as a real business in Alexandria is a reputational problem, and one-click demo logins should not be findable. AUTOHUB_NOINDEX=0 is the way back if a real site is ever served from here. A test reads four pages for the meta and then flips the switch and reads one back)
[x] 490. A robots.txt that blocks crawlers (already there: /robots.txt answers with a real file - /staff, /admin, /account and /api disallowed, the showroom allowed, and the sitemap named at the bottom)
[x] 491. A security headers check page (done: /admin/security prints the headers the app sends and the ones it does not, each missing one with the reason - a check page that only shows what passes is a page nobody can use. The list lives in src/security-headers.js, the request handler loops over it, and a test reads a real page response and fails if a header on the page is not sent or carries another value. Missing and written down: Content-Security-Policy (every page carries inline style and script blocks, so a nonce pass through the templates comes first), Strict-Transport-Security (the host sets it), Referrer-Policy, Permissions-Policy)
[x] 492. A password change flow for the customer (already there: /password is a page for any signed-in person, customers included - the current password is checked, a new one is held to the same minimum length, and the change is written to the activity log)
[x] 493. A session list with sign-out everywhere (already there: /sessions lists the signed-in devices with the browser and the time, ends one with a press, and has Sign out everywhere for the rest)
[x] 494. A two-factor placeholder with a note (done: a Two-factor sign-in card on the same page, with a disabled field that reads Off - not built yet and a note saying what it would take and why it stays off here - the demo signs people in with one press, and a second factor in front of a one-press login is a lock on a door with no wall. It claims nothing and hides nothing)
[x] 495. A rate limit note on the login page (done: the login page now states the rule before anyone hits it - how many wrong passwords lock an address and for how long - and the numbers come from login-guard.js itself (MAX_FAILS, LOCK_MINUTES), so the page cannot promise a limit the code does not keep; a test reads both and fails if they drift, and the Arabic sentence is a live-value pattern, not a fixed string)
[x] 496. A 404 page with a search box (already there: the error page - 404 included - carries a search box that goes to the catalogue with ?q=, so a dead link still ends in a car)
[x] 497. A 500 page with a contact link (done: the crash page now ends with a phone number to call - the first open branch's own phone from the database, as a tel: link - and a dead link does not, because a 404 is not an emergency; when the database is what broke the line is left out rather than invented. Seen at 390: Auto Hub Alexandria - +20 3 425 7788 under the search box)
[x] 498. A status page that lists the app health (done: /admin/status reads the app's own health for a person rather than a monitor - the database readable and how long the read took, hours and minutes up, the Node version, memory in use, the last backup, and what is in the main tables. The JSON at /health stays for monitors and still answers 503 when the database cannot be read. Seen at 390 in English and the security page in Arabic)
[x] 499. A changelog page (done: /staff/changelog renders CHANGELOG.md itself, so the page and the file are one text and a round written down is a round a reader can find in the app. A small Markdown reader (src/markdown.js: headings, paragraphs, lists, fenced code, rules, bold, inline code, links) does the rendering and escapes everything it does not recognise, and it joins hand-wrapped lines into one paragraph - the first capture showed a sentence broken at every line break in the file, which is how that got noticed. A test reads every round heading out of the file and finds it on the page)
[x] 500. A handover note that lists what is unfinished (done: /staff/handover renders HANDOVER.md and prints the count of still-open items read from IDEAS.md when the page is opened, so it cannot say 'a few left' while the file lists ninety-four. The note names the gaps plainly: restore from a backup not built, two-factor not built and why, no content security policy, colours and spacing outside the tokens, no walkthrough video link - then what is waiting on somebody else and where the files are)

[x] 501. Every time in the console reads in Cairo time, not the server UTC (src/time.js: stored values are UTC, shown in Africa/Cairo through Intl; a typed appointment is printed as written)
[x] 502. Report buckets group by the UTC month, so a sale just after midnight on the 1st still counts in the month before (src/time.js monthWindow/dayWindow; the revenue report, the dashboard charts, the branch grid, the profile month and the commission now count inside Cairo month bounds, tested at the month edge, the year edge and the summer hour)


[x] 503.No figure a person has to read is set below 14px (the Arabic-Indic zero is a dot, so at small sizes ٣٠٤٦ reads as ٣٤٦ - the count chip was the first case and now has its own size; this is the sweep: every numeric element on the console and the site that carries a figure a staff member or a client has to read - counts, badges, totals, dates in small text - gets a floor of 14px, with a test that reads the stylesheet and fails on a numeric rule below it) (done for the figure sizes the numeral test lists: the age chip on a phone card was the one still below the floor at 11px, and it now sits at 14px and wraps to two lines instead of shrinking - seen at 390 on a VinFast VF 8 card, '60+ days in stock' on two lines inside the 128px picture, nothing cut off. The seven selectors the test reads - toolbar count, page info, the age chip, the spin counter, the below-the-fold note, the chart value and .small - all read 14px or more, and the test fails if any of them drops back)


[x] 504. The chart labels are smaller than they say they are (done: measured in the browser first - the reports chart is 506px wide at 1440 (a scale of 0.97) and 293px at 390 (0.56), so a 12px label drew at 6.7px. Two halves: on a wide screen app.js measures the scale the card applies and the label sizes divide by it, so a 14px label draws at 14px (measured: 14 and 12 at both widths); on a phone the drawing is hidden and the same rows are drawn as horizontal bars, where every label has a line of its own in page text at 14px that no drawing can scale. Fitting six value labels into 293 pixels was never going to work - the first attempt at this made them bigger and they collided into an unreadable row, which the capture showed. Seen at 390 (horizontal, no collisions) and at 1440 (the drawing, labels readable)) (the value labels on the dashboard charts are set at 14px, but they live inside an SVG that is scaled down to the card - at 390 the scale is 0.59, so a label renders at about 8px and the 14px floor means nothing there; size the labels in rendered pixels, or draw them as HTML over the chart, and test the rendered size rather than the declared one)

[x] 505. Copy a car instead of retyping it (done: a delivery often brings two of the same model, colour and price, and the desk typed the listing twice and uploaded the same photos again. The car's own page now carries a "Copy this car" button in its own form, outside the edit form, so a half-typed edit is never what gets copied. The copy carries the model, year, colour, price, branch, mileage, the CarSpec row and every CarPhoto row pointing at the same files; the VIN and the plate are deliberately left empty, because they belong to one car and two cars claiming one identity is the one thing a stock list must never allow. The desk lands on the new car's edit form with its flash saying the identifiers are empty for the paperwork, and the copy is written to the activity log as its own line. tests/car-copy.test.mjs copies a car that has a spec and more than one photo and checks the new row, the spec, the photo list, the redirect target, that the VIN and plate are null, that the original is untouched, and that a customer gets 403)

[x] 506. Two cars can wear one plate (done: the plate was checked against its country's shape and nothing else, so the same plate could be typed onto two cars - the same physical car entered twice, or a digit wrong - and the stock list carried both without a word. validateCar now looks for a car that already has that plate in that country and refuses with the car's number, make and model, the way the VIN check beside it does. The country is part of the key because the country is what the shape was judged against, so the same digits on a Saudi plate are a different plate; a car keeping its own plate while being edited is not a clash; a deleted car keeps its identifiers, exactly as the VIN rule treats them. The Arabic refusal is a PATTERN in i18n. tests/car-plate-clash.test.mjs holds all four cases)

[x] 507. A manager records a sale and approves a discount (done: the owner's call on 23 Dec - read-only on money made the showcase weaker than the shop it shows, and this is a demo, not a live ledger. A manager now records a sale and answers the discount queue; the control is the trail, not the refusal: an over-limit deal still waits, the approval is written to the activity log with the approver's name, and a manager cannot approve their own - that one goes to the owner. Everything else stays refused by the guard: no stock moves, no cancellations, no staff accounts. The allowed writes live in MANAGER_WRITES in src/permissions.js, the matrix rows carry managerWrite so the training guide and the guard cannot disagree, and the banner over the console names what a manager may do instead of calling the console read-only. tests/discount-approval.test.mjs walks the desk's deal through the manager and the manager's own deal through the owner; tests/manager-edits-cars.test.mjs and tests/role-matrix.test.mjs hold the allowed list and the guide)

[x] 508. The discount trail is on the page where the decision is taken (done: 507 let a manager approve a discount, and a control nobody can see is not a control, so the queue card on the sales page now carries the decided deals under the waiting ones - the car, the customer, the salesperson, what was offered, the decision, who decided it by name, and when - and the same line is in the activity log, so the page and the log agree. The card opens for a manager as well as the owner, because both can answer it now; a salesperson does not see it at all. The pills reuse the colours the app already has. tests/discount-trail.test.mjs approves one deal and refuses another, checks the name on the page against DecidedBy in the database, checks the log line, and checks the salesperson sees neither the queue nor the trail)

[x] 509. A day's briefing at the top of the console (done: the desk opens the console in the morning and wants one line per thing that moved, not six totals it has to compare from memory. Five numbers, each counting one Cairo day and each saying what it counts: cars sold today with yesterday beside it for comparison, purchase requests, test drives booked, service jobs on today's sheet, and everything waiting on the desk. The day comes from time.dayWindow/time.today in src/time.js, never from the server clock, because the server runs UTC; a service date is a wall-clock day a person typed, so it is matched on its date part instead of the window's timestamps; the branch scope is the same one the rest of the console uses, so an employee sees their branch. No money is summed on the card - that stays on the reports. tests/daily-briefing.test.mjs recomputes all five numbers from the database, writes a sale inside today's window and checks the number moves by one, checks every row's caption and the day rule under the card, and checks the branch scope)

[x] 510. The import names the car that already holds a VIN, and refuses one VIN twice in a file (done: the preview said "VIN is already on a car" and left the desk to go looking for which one, so it now says the number, make and model the way the car form does; and because each row was only checked against the database, a file carrying the same VIN on two lines was called ready twice and the second car would have claimed the first car's identity - the file's own VINs are now remembered, and the repeat is refused at the line that repeats it, pointing at the line that had it first. tests/csv-import.test.mjs holds both, in English and through the same preview the desk uses)

[x] 511. The car page says who is waiting for it, and tells them (done: a customer could ask to be told when a model arrives - the stock alerts behind the notify-me page - and nobody ever told them: the wait was collected, shown on the customer's file and on the desk's request list, and never acted on. The car's own page now finds the waits that match that car: same make and model, the body type when the alert named one and the car has a specification, the branch when the alert named one, and an alert that named nothing matches anything; a customer who named no branch is matched. The card lists them with their phone and the day they asked, and one button marks them all told and writes the count to the activity log. It sends nothing by itself, and the card says so. tests/stock-alert-match.test.mjs holds the matching rule, the button, the log line, the empty case and the 403 for a customer)

[x] 512. The car page says who is watching its price (done: the price alert is the same shape as the stock alert - a customer asks to hear when the price drops, the wait is collected, the request list shows it, and the car itself never said who was waiting. The car's page now lists the watchers with their phone and the price each one named, says how many of those targets the price here already meets, and one button marks them told with the moment written on each row and one line on the activity log. A watcher of another car is untouched; a customer gets 403; a car nobody watches shows no card and the action changes nothing. tests/price-watch.test.mjs holds all of it)

[x] 513. The stock list says how many people are waiting for a model (done: the waiting list lives on the car's own page (511), but the desk decides what to order from the stock list, so the count belongs there too - a small pill next to the model with the number of waiting customers, from one query for the whole page rather than one per row, and only for models somebody is actually waiting for. A closed wait stops counting. tests/inventory-waiting.test.mjs reads the first car the list actually shows - the list is paged and filtered, so a car picked from the database need not be on it - and checks the pill appears, is absent before anyone waits, and disappears when the wait closes)

[x] 514. An accepted trade-in becomes a car (done: a customer offers their car, the desk values it, the shop accepts it - and the stock list never heard about it, so the same car could be valued twice and the shop's own stock was missing a car it owns. An accepted valuation on the trade-in tab now carries an "Add to stock" link that opens the ordinary add-car form with the make, model, year and mileage filled in from the valuation; the colour and the asking price are the desk's, and nothing is created until that form is submitted, so one creation path and the same checks. A valuation nobody accepted has no link, and a missing one falls back to an empty form. tests/trade-in-to-stock.test.mjs holds the link, the prefill, the creation and the fallback)

[x] 515. An ordered import becomes a car (done: the same open loop the trade-in had. A customer asks the shop to import a model, the desk quotes it, the shop orders it - and when the car lands the stock list never heard about it. An Ordered import request now carries an "Add to stock" link that opens the ordinary add-car form with the make, model and year the customer asked for; the price and the branch are the desk's, nothing is created until that form is submitted, and a request with no year leaves the year for the desk. tests/import-request-to-stock.test.mjs holds the link, the prefill, the creation and the missing-year case)
