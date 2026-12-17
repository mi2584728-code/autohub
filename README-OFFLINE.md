# Auto Hub - the copy that runs on your own laptop

This folder is the whole site. It runs from the folder itself, with **no internet
connection** and **no database server to install**: the database is a single file
inside the folder.

---

## العربية

### المطلوب مرة واحدة فقط

1. تثبيت **Node.js** (الإصدار **22.13** أو أحدث) من <https://nodejs.org> - اضغط
   زر LTS وثبّته. هذا هو البرنامج الوحيد المطلوب.
2. فك ضغط الملف `autohub-source.zip` في أي مكان (سطح المكتب مثلاً).

### التشغيل

| النظام | ما تفعله |
| --- | --- |
| ويندوز | اضغط دبل كليك على **`START-AutoHub.bat`** |
| ماك | اضغط دبل كليك على **`start-autohub.command`** |
| لينكس | افتح الطرفية في المجلد ونفّذ `./start-autohub.sh` |

ستفتح نافذة سوداء، وبعد ثوانٍ يفتح المتصفح على <http://localhost:3000>.
**اترك النافذة السوداء مفتوحة** أثناء استخدام الموقع، وأغلقها عند الانتهاء.

لو لم يفتح المتصفح تلقائياً، اكتب في المتصفح: `http://localhost:3000`

### بيانات الدخول للتجربة

| الحساب | البريد | كلمة المرور |
| --- | --- | --- |
| مدير | `admin@autohub.eg` | `Admin@123` |
| موظف مبيعات | `karim@autohub.eg` | `Sales@123` |
| عميل | `customer@autohub.eg` | `Customer@123` |

### بياناتك وأخذ نسخة احتياطية

- كل البيانات في ملف واحد: `data/autohub.db`
- نسخة احتياطية: `node scripts/backup.mjs`
- إرجاع نسخة: `node scripts/backup.mjs --restore latest`
- إعادة بيانات العرض الأصلية: زر **«Demo data»** في لوحة المدير، أو
  `node server.js --reset`

---

### اللي النسخة الأوفلاين مش بتعمله

- مش بتستقبل بيانات من السيرفر: أي حاجة بتتغير في قاعدة البيانات بتحتاج إنك تشغّل
  النسخة وتفتحها من المتصفح.
- مش بتبعت إيميل ولا رسائل: التأكيدات بتتكتب جوه التطبيق نفسه.
- الصور اللي جاية من النت (لو فيه) مش هتظهر؛ صور العربيات نفسها جوه المجلد.
- المزامنة بين جهازين مش موجودة: كل نسخة ليها ملف قاعدة بياناتها.

## English

### What you need, once

1. Install **Node.js 22.13 or newer** from <https://nodejs.org> (the LTS button).
   It is the only thing to install.
2. Unzip `autohub-source.zip` anywhere, for example on the Desktop.

### Start it

| System | What to do |
| --- | --- |
| Windows | Double-click **`START-AutoHub.bat`** |
| macOS | Double-click **`start-autohub.command`** |
| Linux | Run `./start-autohub.sh` in a terminal opened in this folder |

A black window opens and, a few seconds later, your browser opens
<http://localhost:3000>. **Keep the black window open** while you use the site,
and close it when you are done.

If the browser does not open by itself, type `http://localhost:3000` in it.

### What the offline copy does not do

- It does not take data from a server: anything that changes the database happens
  in the copy you are running, on the machine you are running it on.
- It does not send email or messages: confirmations are written inside the app.
- Pictures that come from the internet (if any) will not load; the car photos
  themselves are in the folder.
- There is no sync between two machines: each copy has its own database file.

### Demo logins

| Account | Email | Password |
| --- | --- | --- |
| Administrator | `admin@autohub.eg` | `Admin@123` |
| Sales employee | `karim@autohub.eg` | `Sales@123` |
| Customer | `customer@autohub.eg` | `Customer@123` |

### Your data, backups and a clean demo

- Everything is in one file: `data/autohub.db`. Delete it and the next start
  writes the demo data again.
- Back up: `node scripts/backup.mjs`
- Restore the newest backup: `node scripts/backup.mjs --restore latest`
- Put the demo data back: the **Demo data** button in the admin console, or
  `node server.js --reset`

### Why it works with no internet

Nothing on the page is loaded from another server: the stylesheet, the scripts,
the icons and every car photograph are files inside this folder, and the
database is the SQLite file above. A laptop with no Wi-Fi runs the whole site.

### If something goes wrong

- "Node.js is not installed" - install it from <https://nodejs.org>, then start
  again.
- "Port 3000 is already in use" - Auto Hub is probably already running; open
  <http://localhost:3000>. If not, close the other window and start again.
- The page will not open - make sure the black window is still open; closing it
  stops the site.
