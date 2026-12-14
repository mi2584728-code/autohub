# Running Auto Hub - step by step

Auto Hub is a car showroom management system built for a databases course, and it
runs in a browser. This guide is written for someone who has never opened a
terminal: every step in order, and every command on its own line to copy and
paste.

The project needs one thing: **Node.js**. There is no database server to install
and nothing to buy.

---

## The fastest way: double-click START-AutoHub.bat

If you have done step 1 below (installing Node.js), one step is left:

1. Right-click `autohub-source.zip` and choose **Extract All**, somewhere easy like the Desktop.
2. Open the **autohub** folder that comes out.
3. Double-click **START-AutoHub.bat** inside that folder.

A black window opens by itself, and five seconds later the browser opens on
`http://localhost:3000` without you typing anything. Leave it running while you
use the site; when you are done, close the black window or press `Ctrl+C`.

The black window tells you exactly what is happening:

| What the window says | What it means |
| --- | --- |
| `Auto Hub is running` and `http://localhost:3000` | Good, the project is running |
| `Node.js is not installed` | Do step 1 below, then double-click the file again |
| `Port 3000 is already in use` | The project is running in another window; open the address in the browser as it is |
| `This file has to sit inside the Auto Hub folder` | The .bat is not inside the folder; put it back inside **autohub** |

**Important:** type no commands, and never run `npm install` - the project has no
external libraries and that command has nothing to do.

The manual steps with commands start at step 3, if you prefer them or if the
.bat does not work on your machine.

---

## 1. Install Node.js (once)

1. Open a browser and go to `https://nodejs.org`.
2. There is a button marked **LTS** (the stable version). Click it.
3. The file that downloads looks like `node-v22.x.x-x64.msi` - double-click it.
4. Click **Next** on every screen, then **Install**, then **Finish**.
5. Done. Nothing else is needed.

To check it installed: open **Command Prompt** (type `cmd` in the Start menu and
press Enter) and type:

```
node -v
```

You should see a number like `v22.13.0` or newer. If the number is below 22.13, go
back to point 1 and install the LTS version.

---

## 2. Unzip the project

1. Take the file `autohub-source.zip`.
2. Right-click it and choose **Extract All**.
3. Put it somewhere easy, the Desktop for example. After extracting you will find a folder called **autohub** containing:

```
autohub
├── START-AutoHub.bat
├── server.js
├── package.json
├── src
├── db
├── public
└── README.md
```

What matters is going into the **autohub** folder itself (the one with
`server.js` in it), not the folder above it.

---

## 3. Open Command Prompt inside the folder

The easiest way, with no commands:

1. Open the **autohub** folder in File Explorer.
2. Click the address bar at the top (the one showing the path) once.
3. Type `cmd` and press Enter.

A black window opens, and its first line starts with the folder's path. You are in
the right place.

To be sure, type this command:

```
dir
```

You should see `server.js` and `package.json` in the list.

---

## 4. Run the project

**You do not need `npm install`** - the project has no external libraries and that
command has nothing to do.

Type this command and press Enter:

```
npm start
```

You will see a message like this:

```
Auto Hub is running
http://localhost:3000
```

**Leave the black window open.** While it is open, the site is running. If you
close it, the site stops.

---

## 5. Open the site

Open a browser and type this in the address bar:

```
http://localhost:3000
```

The site is up. On the first run it builds the database and fills it with demo
data: five branches, and 3,046 cars across 696 models from 93 brands, with sales,
bookings and service records - it takes about a second.

---

## 6. Sign in with one of the demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin (everything) | `admin@autohub.eg` | `Admin@123` |
| Sales employee (Alexandria branch) | `karim@autohub.eg` | `Sales@123` |
| Customer | `customer@autohub.eg` | `Customer@123` |

Try the admin first: you see every branch, the reports and the users. Then log out
and sign in as the employee, then as the customer - each one sees something
different.

---

## 7. Stopping the project

Go back to the black window running `npm start` and press:

```
Ctrl + C
```

(Press Ctrl and the letter C together.) If it asks `Terminate batch job (Y/N)?`,
type `Y` and press Enter. After that you can close the window normally.

---

## 8. If you see "port 3000 is already in use"

It means another copy of the project is running, or another program has taken the
port. Two ways out:

**First way:** run on a different port by typing this instead of `npm start`:

```
set PORT=4000 && npm start
```

Then open `http://localhost:4000` in the browser.

**Second way:** close the old copy: close every open Command Prompt window, then
run `npm start` again.

---

## 9. Extra commands (optional)

Restore the demo data from scratch (this erases anything you did):

```
node server.js --reset
```

Run the automated tests (135 of them):

```
npm test
```

Run the project with Docker (if Docker is installed):

```
docker compose up --build
```

---

## 10. If something goes wrong

| Problem | The fix |
| --- | --- |
| `node is not recognized` | Node.js is not installed, or the window was opened before installing. Close the cmd window and open it again, or go back to step 1 |
| `npm start` says `Cannot find module` | You are not inside the autohub folder. Go back to step 3 |
| The page does not open | Check the black window is still open and says `Auto Hub is running` |
| A message about `better-sqlite3` | The Node version is old. Install the LTS version from nodejs.org |
| `EADDRINUSE` | Port 3000 is taken; see step 8 |
| The demo data is a mess | Close the black window, delete the `data` folder, and run `npm start` again so the demo data is rebuilt |

---

## 11. Things worth looking at

- **The public site:** every car with filters (brand, model, year, price, branch) and one search box.
- **A car page:** specification, QR code, and the instalment calculator.
- **The customer account:** booking a test drive, buying, the contract and invoice PDFs, service history, rating a service.
- **The staff account:** the dashboard, confirming bookings and sales, the CRM, the reports, the calendar.
- **The admin account:** users and roles, branches, the activity log, backups.
- **The schema page:** the database diagram (the same seven tables the assignment asks for).
- **The API page:** the REST API list and the Postman collection.
- **Language and dark mode:** the Arabic and Dark buttons at the top of every page.

## What round 2 added

- The catalogue: 696 models from 93 brands, and 3,046 cars over five branches, each with six views (front, side, rear, interior, engine, chassis); staff can upload real photos for any car and they replace the drawings.
- The car page: instalment calculator, QR code, a WhatsApp button with a ready message naming the car and its price, add to compare, a price-drop alert, and a deposit by InstaPay or mobile wallet with a receipt upload.
- New customer pages: branches, a page per branch, chat with the showroom, "tell me when it arrives", trade-in valuation, import request, finance request, a page per model, and a sitemap.
- The staff console: customer requests, the chat inbox, deposit transfers, the message outbox, the owner dashboard, integrations, and settings.
- Report exports: a direct Excel file, and a PDF through the browser's print button so the Arabic comes out connected and correct.
- Deliberately not built: a certified electronic signature, and publishing a native app to the stores. WhatsApp messages are written into the outbox with the state "Not connected" until a WhatsApp Business account is linked, and the integrations page says what each one needs.

## A quick tour before you hand it over (five minutes)

1. The home page: type "Toyota" in the search, or pick a brand and a branch, and press show results.
2. The cars page: add filters (body, fuel, price), then press load more to see the rest of the catalogue arrive in batches.
3. Open any car: six views (front, side, rear, interior, engine, chassis), the instalment calculator, the QR code, the WhatsApp button, and the add-to-compare button.
4. Press compare on two cars, then open the comparison page from the menu.
5. From the car page: book a test drive, or pay a deposit by InstaPay or mobile wallet to 01223291624 and upload the receipt.
6. Sign in as the customer: the "my requests" page holds the booking, the deposit, the trade-in, the import and the finance request.
7. Sign in as the admin: the owner dashboard (bookings, this month's sales, what needs following up), the deposit transfers page to confirm a receipt, the chat inbox, and the customer requests page.
8. Reports: open any report, download the Excel file, or press print and choose "save as PDF" from the browser so the Arabic comes out connected and correct.
9. Try "tell me when it arrives" on a car whose status is sold, and the import page if you want a model the showroom does not stock.
10. Open the chat and ask in Arabic: "قسط تيجو 8 كام؟" - the answer is immediate, and if it needs a person it hands over to the inbox. Try the Arabic and Dark buttons from any page.
