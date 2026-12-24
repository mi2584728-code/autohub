'use strict';
/**
 * Arabic interface.
 *
 * The whole app is written in English. Instead of putting a translation call in
 * every template, the finished page is translated in one pass when the session
 * language is Arabic: text between tags is looked up in a dictionary, then
 * handled by a few patterns (prices, dates, counts), then by a word list for the
 * things that appear inside longer sentences. Anything without a translation
 * stays in English, so a missing entry never breaks a page.
 *
 * Data the user entered (names, car models, plate numbers) is left alone: only
 * the interface vocabulary and the fixed lists (statuses, colours, weekdays)
 * are translated.
 */

const LANGUAGES = [
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
];

/** Whole strings: headings, buttons, labels, hints. */
const EXACT = {
  // Navigation and shell
  'Video': 'فيديو',
  'Browse cars': 'تصفح السيارات',
  'Showroom tools': 'أدوات المعرض',
  'If it keeps happening, call the showroom:': 'لو بتتكرر، كلّم المعرض:',
  Services: 'الخدمات',
  Branches: 'الفروع',
  // 390: the phone bar's short labels, one word per tab.
  Service: 'خدمة',
  Account: 'حسابي',
  'Log in': 'تسجيل الدخول',
  'Log out': 'تسجيل الخروج',
  'Create account': 'إنشاء حساب',
  'My account': 'حسابي',
  'My documents': 'مستنداتي',
  'Every invoice, contract and receipt in one place.': 'كل الفواتير والعقود والإيصالات في مكان واحد.',
  'Back to my account': 'رجوع لحسابي',
  Documents: 'المستندات',
  Document: 'مستند',
  'No documents yet. They appear here after a purchase.': 'مفيش مستندات لسه. هتظهر هنا بعد أول عملية شراء.',
  'Read it': 'اقرأه',
  View: 'اعرض',
  Menu: 'القائمة',
  Deleted: 'محذوفة',
  'Deleted cars': 'السيارات المحذوفة',
  'Restore a car that was removed by mistake': 'استرجاع عربية اتشالت بالغلط',
  'A deleted car is out of the catalogue, the reports and the API. Restoring it puts it back exactly as it was.':
    'العربية المحذوفة بتخرج من الكتالوج والتقارير والـ API، والاسترجاع بيرجعها زي ما كانت بالظبط.',
  'No deleted cars': 'مفيش عربيات محذوفة',
  'A car you remove from the inventory waits here until you restore it or the demo data is reset.':
    'العربية اللي بتشيلها من المخزون بتستنى هنا لحد ما ترجعها أو تتصفر بيانات الديمو.',
  'Where you are signed in': 'الأجهزة اللي داخلة بحسابك',
  Device: 'الجهاز',
  'Signed in': 'دخلت',
  'Last active': 'آخر نشاط',
  'This device': 'الجهاز ده',
  Restore: 'استرجاع',
  'Back to cars': 'رجوع للسيارات',
  'Signed-in devices': 'الأجهزة المسجلة',
  Devices: 'الأجهزة',
  'Sign out': 'خروج',
  'Sales funnel': 'مسار البيع',
  'Today so far': 'النهارده لحد دلوقتي',
  'Purchase requests today': 'طلبات شراء النهارده',
  'asked about a car since midnight': 'سألوا عن عربية من نص الليل',
  'Test drives booked today': 'تجارب قيادة اتحجزت النهارده',
  "on the desk's calendar": 'على تقويم المكتب',
  "Service jobs on today's sheet": 'شغل صيانة في جدول النهارده',
  'cars in the workshop today': 'عربيات في الورشة النهارده',
  'Waiting on the desk': 'مستني المكتب',
  'requests and drives to confirm': 'طلبات وتجارب محتاجة تأكيد',
  'Each number counts one Cairo day, midnight to midnight, for the branch you are in.':
    'كل رقم بيعد يوم القاهرة، من نص الليل لنص الليل، للفرع اللي انت فيه.',
  'Copy this car': 'انسخ العربية دي',
  'Waiting for this model': 'مستنيين الموديل ده',
  'Add to stock': 'ضيفه للمخزون',
  "Watching this car's price": 'متابعين سعر العربية دي',
  'The customers watching this car were marked as told.': 'العملاء اللي كانوا متابعين سعر العربية اتعلّموا إنهم اتقالهم.',
  'Nobody is watching this car.': 'مفيش حد متابع سعر العربية دي.',
  'no target given': 'مفيش سعر مستهدف',
  'These customers asked to hear when the price drops. Marking them told moves each one out of the watching list; it does not send anything by itself.':
    'العملاء دول طلبوا يعرفوا لما السعر ينزل. لما تعلّم إنهم اتقالهم بيخرجوا من قايمة المتابعة؛ مش بيتبعتلهم حاجة لوحدها.',
  'Mark them told': 'علّم إنهم اتقالهم',
  'Nobody is waiting for this model.': 'مفيش حد مستني الموديل ده.',
  'The waiting customers were marked as told.': 'العملاء اللي كانوا مستنيين اتعلّموا إنهم اتقالهم.',
  'A copy of the car was added. Its VIN and plate are empty for the paperwork.':
    'اتضافت نسخة من العربية. الشاسيه والنمرة فاضيين لحد ما تتحط من الورق.',
  'Adds a second car with the same model, price, branch, specification and photos. The VIN and plate stay empty, because they belong to one car.':
    'بيضيف عربية تانية بنفس الموديل والسعر والفرع والمواصفات والصور. الشاسيه والنمرة بيفضلوا فاضيين لأنهم بتاع عربية واحدة.',
  'Each step counts customers, not bookings, so no step can be bigger than the one above it.':
    'كل خطوة بتعدّ عملاء مش حجوزات، فمستحيل خطوة تطلع أكبر من اللي قبلها.',
  'Asked about a car': 'سأل عن عربية',
  'Nothing picked yet': 'مفيش عربيات مختارة',
  'Download these cars (CSV)': 'نزّل العربيات دي (CSV)',
  // 114: the featured flag on a car.
  Featured: 'مميزة',
  Feature: 'تمييز',
  Unfeature: 'إلغاء التمييز',
  'Order the featured cars': 'ترتيب العربيات المميزة',
  'Featured cars': 'العربيات المميزة',
  'The cars that head the catalogue': 'العربيات اللي تتصدر الكتالوج',
  'The order of the featured cars': 'ترتيب العربيات المميزة',
  'A lower number comes first. Leave a car blank to keep it featured but after the numbered ones.':
    'الرقم الأصغر بييجي الأول. سيب العربية من غير رقم لو عايزها تفضل مميزة بس بعد اللي ليها أرقام.',
  Position: 'الترتيب',
  'Save the order': 'حفظ الترتيب',
  'No featured cars yet.': 'مفيش عربيات مميزة لسه.',
  'Share of the cars sold, by model.': 'نسبة العربيات اللي اتباعت، لكل موديل.',
  'Booked a test drive': 'حجز تجربة قيادة',
  Workspace: 'مساحة العمل',
  Administration: 'الإدارة',
  Dashboard: 'لوحة التحكم',
  'Test drives': 'تجارب القيادة',
  Maintenance: 'الصيانة',
  Inventory: 'المخزون',
  Reports: 'التقارير',
  Users: 'المستخدمون',
  'Activity log': 'سجل النشاط',
  'Drive your next journey': 'اختر سيارتك القادمة',
  'Car showroom management system · Assignment 2 · team Automatrix': 'نظام إدارة معارض السيارات · الواجب الثاني · فريق أوتوماتريكس',

  // Home
  'Find the car you will drive next.': 'اعثر على سيارتك القادمة.',
  'Browse live stock across our branches, book a test drive, buy online and keep every service record in one place.':
    'تصفح المخزون المتاح في فروعنا، احجز تجربة قيادة، اشترِ أونلاين واحتفظ بسجل الصيانة في مكان واحد.',
  'Search cars': 'ابحث عن سيارة',
  'Multi-branch car showroom': 'معرض سيارات متعدد الفروع',
  'cars available': 'سيارة متاحة',
  branches: 'فروع',
  'cars delivered': 'سيارة تم تسليمها',
  'In stock now': 'متاحة الآن',
  'Browse our stock': 'تصفح المخزون',
  'Everything in one place': 'كل شيء في مكان واحد',
  'From the first search to the last service visit.': 'من أول بحث حتى آخر زيارة صيانة.',
  'Available now': 'متاحة الآن',
  'See all cars': 'عرض كل السيارات',
  'Our branches': 'فروعنا',
  'Visit any branch for a test drive or a service.': 'زر أي فرع لتجربة قيادة أو صيانة.',
  'Browse with filters': 'تصفح بالفلاتر',
  'Filter by brand, model, year, price and branch to find the right car fast.':
    'فلتر حسب الماركة والموديل والسنة والسعر والفرع لتجد السيارة المناسبة بسرعة.',
  'Book a test drive': 'احجز تجربة قيادة',
  'Pick a car, choose a date and the branch confirms your slot online.':
    'اختر السيارة والتاريخ ويؤكد الفرع الموعد أونلاين.',
  'Buy with contract and invoice': 'اشترِ بعقد وفاتورة',
  'Complete the purchase and get a sales contract and a printable invoice.':
    'أكمل الشراء واحصل على عقد بيع وفاتورة قابلة للطباعة.',
  'Service history per car': 'سجل صيانة لكل سيارة',
  'Every visit, part and cost kept against the car, not on paper.':
    'كل زيارة وقطعة وتكلفة مسجلة على السيارة، لا على الورق.',

  'Book maintenance': 'احجز صيانة',
  'Book a service appointment and keep the full service history of your car.':
    'احجز موعد صيانة واحتفظ بسجل الصيانة الكامل لسيارتك.',
  'Inventory across branches': 'المخزون بين الفروع',
  'Every car is tracked per branch, with its status updated automatically.':
    'كل سيارة متتبعة حسب الفرع، وحالتها تتحدث تلقائيًا.',
  'Management reports': 'تقارير الإدارة',
  'Sales, inventory, employee performance and maintenance costs in one place.':
    'المبيعات والمخزون وأداء الموظفين وتكاليف الصيانة في مكان واحد.',
  Dark: 'ليلي',
  /* 441: the partner showroom's theme, named in the switch beside Light and Dark. */
  Partner: 'شريك',
  Light: 'نهاري',

  'Sale completed': 'تم البيع',
  'Service completed': 'تمت الصيانة',
  'Logged in': 'تسجيل دخول',
  Workshop: 'الورشة',
  Cost: 'التكلفة',
  'No charge': 'بدون تكلفة',
  'Total cost (parts included)': 'التكلفة الإجمالية (القطع محسوبة)',
  Labour: 'العمالة',
  'Hours worked': 'الساعات',
  'Rate per hour (EGP)': 'سعر الساعة (ج.م)',
  'Save labour': 'حفظ العمالة',
  Adjustment: 'تعديل',
  'Amount (EGP)': 'المبلغ (ج.م)',
  'Add adjustment': 'إضافة تعديل',
  'Labour recorded on the job card.': 'تم تسجيل العمالة على أمر الشغل.',
  'Adjustment added to the job card.': 'تمت إضافة التعديل على أمر الشغل.',
  'Waiting for approval': 'بانتظار موافقة العميل',
  'Extra work waiting for your answer': 'شغل إضافي مستني ردك',
  'The workshop found more to do. Nothing is charged until you agree, and the job card shows what is waiting.': 'الورشة لقت شغل زيادة. مفيش أي مبلغ بيتحسب قبل ما توافق، وأمر الشغل بيبيّن المستني.',
  'Approved. The work is on your job card.': 'تمت الموافقة. الشغل بقى على أمر الشغل.',
  'Declined. Nothing is charged for that work.': 'تم الرفض. مفيش أي مبلغ على الشغل ده.',
  Approve: 'موافق',
  Decline: 'مش موافق',
  'Extra work added. It counts once the customer approves it.': 'تمت إضافة عمل إضافي، ويُحسب بعد موافقة العميل.',
  'Adjustment removed from the job card.': 'تم حذف التعديل من أمر الشغل.',
  'Carried over from the previous record': 'مرحّلة من السجل السابق',
  'Regular customer discount': 'خصم عميل دائم',
  'Extra: front brake pads': 'إضافي: تيل فرامل أمامي',
  'Brake noise check': 'فحص صوت الفرامل',
  'Entered when the job was completed': 'أُدخلت عند إنهاء أمر الشغل',
  Back: 'رجوع',
  Work: 'العمل',
  'Price (EGP)': 'السعر (ج.م)',
  'Signed in as admin': 'مسجّل الدخول كمدير',
  'Signed in as employee': 'مسجّل الدخول كموظف',
  'Signed in as customer': 'مسجّل الدخول كعميل',
  Auto: 'أوتو',
  Hub: 'هب',
  'Work order': 'أمر شغل',
  'No records yet': 'لا توجد سجلات بعد',
  'Test drive': 'تجربة قيادة',
  'New': 'جديد',

  'All branches at a glance': 'كل الفروع في نظرة واحدة',
  'Your branch at a glance': 'فرعك في نظرة واحدة',
  'Sales, inventory and maintenance for your branch': 'المبيعات والمخزون والصيانة لفرعك',
  'Sales, inventory, employees and maintenance for every branch':
    'المبيعات والمخزون والموظفون والصيانة لكل الفروع',
  'cars in stock': 'سيارة في المخزون',
  'Try a different brand, body type or branch, or clear the filters to see the whole showroom.':
    'جرّب ماركة أو نوع جسم أو فرع مختلف، أو امسح الفلاتر لترى المعرض كله.',
  'held for a customer': 'محجوزة لعميل',
  'in the workshop': 'في الورشة',
  'Sold this month': 'مبيعات هذا الشهر',
  'Purchase requests': 'طلبات الشراء',
  'waiting for confirmation': 'في انتظار التأكيد',
  'Test drives to confirm': 'تجارب قيد التأكيد',
  'waiting for a slot': 'في انتظار موعد',
  total: 'إجمالي',

  // Browse / filters
  Filters: 'الفلاتر',
  Status: 'الحالة',
  Brand: 'الماركة',
  Model: 'الموديل',
  'From year': 'من سنة',
  'To year': 'إلى سنة',
  'Maximum price': 'أقصى سعر',
  'Sort by': 'الترتيب',
  'Apply filters': 'تطبيق الفلاتر',
  Reset: 'إعادة تعيين',
  All: 'الكل',
  'Any brand': 'أي ماركة',
  'Any branch': 'أي فرع',
  'Any year': 'أي سنة',
  'Any price': 'أي سعر',
  'Newest arrivals': 'الأحدث',
  'Price: low to high': 'السعر: من الأقل للأعلى',
  'Price: high to low': 'السعر: من الأعلى للأقل',
  'Newest model year': 'أحدث موديل',
  'View details': 'عرض التفاصيل',
  '60+ days in stock': 'أكثر من ٦٠ يومًا في المخزن',
  'Spin the car': 'لِفّ حول العربية',
  'Install Auto Hub': 'ثبّت أوتو هب',
  'Keep the showroom on your home screen, one press away.': 'خلي المعرض على شاشتك الرئيسية، بضغطة واحدة.',
  Install: 'تثبيت',
  'Not now': 'مش دلوقتي',
  Previous: 'السابق',
  Next: 'التالي',
  'No cars match these filters': 'لا توجد سيارات مطابقة',
  'Try a different brand, branch or price range.': 'جرّب ماركة أو فرع أو نطاق سعر مختلف.',

  // Car page
  Specifications: 'المواصفات',
  Year: 'السنة',
  Colour: 'اللون',
  'Any colour': 'أي لون',
  'Maximum mileage': 'أقصى عداد',
  'Any mileage': 'أي عداد',
  'Max mileage': 'أقصى عداد',
  'Mileage': 'العداد',
  'Mileage (km, optional)': 'العداد (كم، اختياري)',
  'VIN (optional)': 'رقم الهيكل (اختياري)',
  'Ticks stay on the page you ticked them on.': 'الاختيار بيفضل في الصفحة اللي اخترت فيها بس.',
  'Up to 20,000 km': 'حتى 20,000 كم',
  'Up to 50,000 km': 'حتى 50,000 كم',
  'Up to 100,000 km': 'حتى 100,000 كم',
  'Up to 200,000 km': 'حتى 200,000 كم',
  Price: 'السعر',
  Branch: 'الفرع',
  'Stock number': 'رقم المخزون',
  'Where to find it': 'مكان التواجد',
  'Log in to continue': 'سجّل الدخول للمتابعة',
  'Create an account': 'أنشئ حسابًا',
  'Log in to book a test drive or to buy this car.': 'سجّل الدخول لحجز تجربة قيادة أو لشراء هذه السيارة.',
  'This car has been sold.': 'السيارة دي اتباعت.',
  'Reserved for': 'محجوزة لـ',
  'Held for you until': 'محجوزة لك لحد',
  'Held until': 'محجوزة لحد',
  'Release my hold': 'إلغاء الحجز',
  'This car is held by someone else right now. Try again in a little while.': 'العربية محجوزة لحد تاني دلوقتي. جرّب تاني بعد شوية.',
  'This car is not available to hold right now.': 'العربية مش متاحة تتحجز دلوقتي.',
  'You have no hold on this car.': 'مفيش حجز باسمك على العربية دي.',
  'Your hold is cancelled.': 'تم إلغاء الحجز.',
  'Cars held for you': 'عربيات محجوزة لك',
  'Add to compare': 'ضيفها للمقارنة',
  'Compare cars': 'قارن بين السيارات',
  'Clear the filters': 'امسح الفلاتر',
  'Bulk edit': 'تعديل جماعي',
  'Import a CSV': 'استيراد ملف CSV',
  'Import cars from a CSV': 'استيراد عربيات من ملف CSV',
  'Preview first, then commit': 'شوف الأول، وبعدين أكّد',
  'Back to the cars': 'رجوع للعربيات',
  'The file': 'الملف',
  'One car per line, with a header line naming the columns:': 'عربية في كل سطر، وأول سطر يسمّي الأعمدة:',
  "The branch is the branch's name, and the VIN can be left empty.": 'الفرع تكتبه باسمه، والشاسيه ينفع تسيبه فاضي.',
  'or paste it here': 'أو الصق المحتوى هنا',
  'Preview the rows': 'اعرض الصفوف',
  'Line': 'السطر',
  'Verdict': 'النتيجة',
  'Ready': 'جاهز',
  'no brand': 'مفيش ماركة',
  'no model': 'مفيش موديل',
  'no colour': 'مفيش لون',
  'year is not a year': 'السنة مش سنة',
  'price is not a price': 'السعر مش سعر',
  'VIN is not 17 letters and digits': 'الشاسيه مش 17 حرف ورقم',
  'VIN is already on a car': 'الشاسيه ده موجود على عربية تانية',
  'The file is empty.': 'الملف فاضي.',
  'There is a header but no rows under it.': 'فيه سطر عناوين ومفيش صفوف تحته.',
  'None of the rows can be added as they are.': 'مفيش صف ينفع يتضاف زي ما هو.',
  'Add the ready rows': 'ضيف الصفوف الجاهزة',
  'Start over': 'ابدأ من الأول',
  'Tick the cars above, then change their price, their branch, or both.': 'علّم على العربيات اللي فوق، وبعدها غيّر سعرها أو فرعها أو الاتنين.',
  'Leave prices alone': 'سيب الأسعار زي ما هي',
  'Set to': 'خليها',
  'Change by %': 'غيّرها بنسبة %',
  'Leave branches alone': 'سيب الفروع زي ما هي',
  'Apply to the ticked cars': 'طبّق على العربيات المعلّمة',
  'For a price, type the number. For a percentage, type it with a minus sign for a cut: -10 takes ten percent off.':
    'لو عايز سعر، اكتب الرقم. ولو عايز نسبة، اكتبها بالسالب للخصم: ‎-10‎ معناها خصم عشرة في المية.',
  'New since your last visit': 'الجديد من آخر زيارة',
  'Nothing new since your last visit': 'مفيش جديد من آخر زيارة',
  'Nothing has arrived since you were last here. The whole showroom is one tap away.': 'مفيش عربيات وصلت من آخر مرة كنت هنا. المعرض كله على بعد ضغطة.',
  'See everything in stock': 'شوف كل اللي في المخزن',
  'Printable spec sheet': 'ورقة مواصفات للطباعة',
  'Print this sheet': 'اطبع الورقة دي',
  'Printed on': 'اتطبع في',
  'Sample data: this sheet is a demo.': 'بيانات تجريبية: الورقة دي ديمو.',
  'Stock': 'رقم المخزون',
  'Side by side, the facts that decide it.': 'جنب بعض، الحقائق اللي بتحسم القرار.',
  'Back to all cars': 'ارجع لكل السيارات',
  'Estimated monthly, 5 years': 'التقسيط الشهري التقديري على 5 سنين',
  'Remove from compare': 'شيلها من المقارنة',
  'Compare them': 'قارن بينهم',
  'Clear': 'امسح',
  'Add one more to compare': 'ضيف عربية تانية للمقارنة',
  'That car is already in the compare tray.': 'العربية دي موجودة في المقارنة خلاص.',
  'The compare tray is empty.': 'المقارنة فاضية.',
  'Time left': 'الباقي',
  'Open the car': 'افتح العربية',
  'Payments and receipts': 'المدفوعات والإيصالات',
  'no hold or request on file': 'مفيش حجز أو طلب مسجّل',
  'on hold until': 'محجوزة لحد',
  'asked to buy it': 'طلب يشتريها',
  'test drive on': 'تجربة قيادة يوم',
  'This car is not on sale right now.': 'السيارة دي مش معروضة للبيع دلوقتي.',
  'You are signed in as staff.': 'أنت مسجّل الدخول كموظف.',
  'Edit this car': 'تعديل السيارة',
  'Record a sale': 'تسجيل عملية بيع',
  'This car is yours. Keep the service record up to date.': 'هذه السيارة لك. حافظ على تحديث سجل الصيانة.',
  'Service history': 'سجل الصيانة',
  'Book a service': 'احجز صيانة',
  'This car is': 'هذه السيارة',
  'and cannot be booked right now.': 'ولا يمكن حجزها الآن.',
  'The branch confirms your slot. We will show it in your account.':
    'يؤكد الفرع الموعد وسيظهر في حسابك.',
  'The branch confirms the sale and you get a contract and an invoice.':
    'يؤكد الفرع البيع وتحصل على عقد وفاتورة.',
  'Your purchase request is waiting for the branch to confirm it.': 'طلب الشراء في انتظار تأكيد الفرع.',
  Date: 'التاريخ',
  Time: 'الوقت',
  'Request test drive': 'اطلب تجربة قيادة',
  'Buy this car': 'اشترِ هذه السيارة',
  'Payment method': 'طريقة الدفع',
  'Request to buy': 'اطلب الشراء',

  // Auth
  'Welcome back': 'مرحبًا بعودتك',
  'Log in with one click': 'ادخل بضغطة واحدة',
  'Press a role and the demo signs in for you. Every one of these is a demo account on demo data.': 'اضغط على دور وهيوقّعك بنفسه. كل دول حسابات تجريبية على بيانات وهمية.',
  'Log in as Admin': 'ادخل كمدير',
  'Log in as Sales employee': 'ادخل كموظف مبيعات',
  'Log in as Customer': 'ادخل كعميل',
  'Everything: all branches, staff, reports and the activity log.': 'كل حاجة: كل الفروع، الموظفين، التقارير، وسجل النشاط.',
  'Cars, test drives, sales and invoices for one branch.': 'العربيات، تجارب القيادة، المبيعات والفواتير لفرع واحد.',
  'Browse, book a test drive, buy, and see only their own documents.': 'يتصفح، يحجز تجربة قيادة، يشتري، ويشوف مستنداته هو بس.',

  'Log in to book a test drive, buy a car or open the staff dashboard.':
    'سجّل الدخول لحجز تجربة قيادة أو شراء سيارة أو فتح لوحة الموظفين.',
  Email: 'البريد الإلكتروني',
  'Demo accounts': 'حسابات تجريبية',
  'New here?': 'أول مرة هنا؟',
  'Create a customer account': 'أنشئ حساب عميل',
  'Full name': 'الاسم بالكامل',
  Phone: 'الهاتف',
  Register: 'تسجيل',
  'Already have an account?': 'لديك حساب بالفعل؟',

  // Customer account
  Purchases: 'المشتريات',
  Contract: 'العقد',
  Invoice: 'الفاتورة',
  'My cars': 'سياراتي',
  Commission: 'العمولة',
  'Cars and services': 'العربيات والخدمات',
  'Every step': 'كل خطوة',
  Voided: 'ملغاة',
  "Today's takings": 'إجمالي اليوم',
  'Every report as a file': 'كل تقرير كملف',
  'Sales by body type': 'المبيعات حسب نوع العربية',
  'Car type': 'نوع العربية',
  Unknown: 'غير معروف',
  'Takings by branch, month by month': 'التحصيل لكل فرع، شهر بشهر',
  'Each report leaves as Excel, CSV or a print view you can save as PDF.':
    'كل تقرير بينزل Excel أو CSV أو صفحة طباعة تحفظها PDF.',
  Report: 'التقرير',
  'Print / PDF': 'طباعة / PDF',
  Print: 'طباعة',
  'Slow movers': 'عربيات بطيئة الحركة',
  Collected: 'المحصّل',
  'Taken today': 'المحصّل اليوم',
  'Cars sold today': 'عربيات اتباعت النهارده',
  'How it was paid': 'اتدفع إزاي',
  'No money has come in today yet.': 'مفيش فلوس دخلت النهارده لسه.',
  'This sale is voided': 'البيعة دي ملغاة',
  'Voids per staff member': 'الإلغاءات لكل موظف',
  'Staff member': 'الموظف',
  Voids: 'إلغاءات',
  'Nobody has voided a sale yet.': 'محدش لغى بيعة لسه.',
  'That sale is already voided.': 'البيعة دي ملغاة بالفعل.',
  'Sale voided and the car is available again.': 'البيعة اتلغت والعربية رجعت متاحة.',
  'The sale is voided, not deleted: it stays on the books marked as voided, the car goes back to available, and the reason is kept with it for the manager.':
    'البيعة بتتلغي مش بتتمسح: بتفضل في الدفاتر متعلّمة إنها ملغاة، والعربية بترجع متاحة، والسبب بيتحفظ معاها للمدير.',
  'Receipt no.': 'رقم الإيصال',
  'Received from': 'مستلم من',
  'Paid in full': 'مدفوع بالكامل',
  'PAID IN FULL': 'مدفوع بالكامل',
  'Total received': 'إجمالي المستلم',
  'Thank you for choosing Auto Hub. This receipt confirms the payment above; keep it with your invoice and your contract.':
    'شكرًا لاختيارك أوتو هب. الإيصال ده بيأكد الدفع اللي فوق، احتفظ بيه مع الفاتورة والعقد.',
  'All sales': 'كل المبيعات',
  'Purchase request': 'طلب شراء',
  'Trade-in received': 'استبدال مستلم',
  'Nothing recorded yet.': 'مفيش حاجة متسجلة لسه.',
  'What happened on this sale, in order, and whose name is on each step.':
    'اللي حصل في البيع ده بالترتيب، واسم مين على كل خطوة.',
  'Search by phone number': 'ابحث برقم التليفون',
  'An account with this email already exists. Try logging in.':
    'في حساب بالإيميل ده بالفعل. جرّب تسجيل الدخول.',
  'A customer with this phone number already exists. Try logging in.':
    'في عميل بالرقم ده بالفعل. جرّب تسجيل الدخول.',
  'Show everyone': 'اعرض الكل',
  'No payments yet.': 'مفيش دفعات لسه.',
  'Pay a deposit from a car page': 'ادفع عربون من صفحة العربية',
  'No test drives booked yet.': 'مفيش تجارب قيادة محجوزة لسه.',
  'Book one from a car page': 'احجز واحدة من صفحة العربية',
  'No cars match.': 'مفيش سيارات مطابقة.',
  'No featured cars yet. Pick one from the stock list and feature it.': 'مفيش سيارات مميزة لسه. اختار واحدة من قائمة المخزون وميّزها.',
  'No employees yet. Add the first one above.': 'مفيش موظفين لسه. ضيف أول واحد من الفورم اللي فوق.',
  'No branches yet. Add the first one above.': 'مفيش فروع لسه. ضيف أول فرع من الفورم اللي فوق.',
  'No purchase orders yet. Raise the first one above.': 'مفيش أوامر شراء لسه. اعمل أول واحد من الفورم اللي فوق.',
  'Matching customers': 'العملاء المطابقون',
  'No customer has that number.': 'مفيش عميل بالرقم ده.',
  'Every car this customer has, what we sold it for, and the work we have done on it.':
    'كل عربية عند العميل، بعناها بكام، والشغل اللي اتعمل فيها.',
  Paid: 'مدفوع',
  'Service spend': 'مصروف الخدمة',
  'No services yet.': 'مفيش خدمات لسه.',
  'Not bought here': 'مش متشترية من هنا',
  'No cars yet.': 'مفيش عربيات لسه.',
  'Commission is 1.5% of the sale value. The owner sees every line; a salesperson sees only their own.':
    'العمولة 1.5% من قيمة البيع. صاحب المعرض بيشوف كل سطر، والبائع بيشوف سطوره بس.',
  Payment: 'الدفع',
  Amount: 'المبلغ',
  'Service status': 'حالة الصيانة',
  'Your bookings': 'حجوزاتك',

  // Staff
  'Add a car': 'إضافة سيارة',
  'Brand, model or plate': 'الماركة أو الموديل أو رقم اللوحة',
  'All statuses': 'كل الحالات',
  // 135: the day view of the test drives.
  'Show this day': 'اعرض اليوم ده',
  Today: 'النهاردة',
  // 137: the note the salesperson leaves after a drive.
  Note: 'ملاحظة',
  'What the salesperson wrote': 'اللي كتبه موظف المبيعات',
  'Back to the day': 'رجوع لليوم',
  // 139/140: the deposit page a customer lands on, and its flashes.
  'Pay a deposit': 'ادفع مقدم',
  'Send the deposit to': 'حوّل المقدم على',
  'Not set': 'لسه متحددش',
  'Amount you transferred (EGP)': 'المبلغ اللي حوّلته (ج.م)',
  'How you sent it': 'بعتّه إزاي',
  'Transfer reference': 'رقم عملية التحويل',
  'The reference your bank app shows': 'الرقم اللي بيظهر في تطبيق البنك',
  'Receipt picture': 'صورة الإيصال',
  'A screenshot of the transfer, up to 5 MB (PNG, JPG or WebP).': 'سكرين شوت التحويل، لحد ٥ ميجا (PNG أو JPG أو WebP).',
  'Nothing is charged automatically. A member of staff opens the receipt and confirms the deposit against your order.':
    'مفيش أي خصم أوتوماتيك. موظف بيفتح الإيصال ويأكد المقدم على طلبك.',
  'Send the receipt': 'ابعت الإيصال',
  'The showroom has not published a receiving number yet. Call the branch to pay a deposit, or ask the office to switch transfers on in Settings.':
    'المعرض لسه منزّلش رقم للتحويل. كلّم الفرع عشان تدفع مقدم، أو خلّي الإدارة تشغّل التحويلات من الإعدادات.',
  'Attach the transfer receipt so we can check it.': 'ارفع صورة التحويل عشان نقدر نتأكد منه.',
  'The receipt must be a PNG, JPG or WebP picture.': 'الإيصال لازم يكون صورة PNG أو JPG أو WebP.',
  'The receipt picture is larger than 5 MB.': 'صورة الإيصال أكبر من ٥ ميجا.',
  'Deposit transfers are switched off.': 'تحويلات المقدم متقفلة.',
  'Deposit receipt to check': 'إيصال مقدم محتاج مراجعة',
  // 148: the page a visitor lands on when they open something that is not theirs.
  // A customer who follows a staff link used to get a page of English prose.
  'This page is for staff': 'الصفحة دي للموظفين',
  'This page is for the administrator': 'الصفحة دي لمدير النظام',
  'This part of the console needs a sales employee account.': 'الجزء ده من اللوحة محتاج حساب موظف مبيعات.',
  'This part of the console needs the administrator account.': 'الجزء ده من اللوحة محتاج حساب مدير النظام.',
  'Nothing is broken: the page is doing its job.': 'مفيش حاجة باظت: الصفحة بتعمل شغلها.',
  'You are signed in as': 'انت داخل بحساب',
  'This is a staff page, and your account is a customer account.': 'دي صفحة موظفين، وحسابك حساب عميل.',
  'Go to your account page': 'روح لصفحة حسابك',
  // 141: the instalment plan, written out month by month. The calculator's own
  // labels were already in the dictionary; these are the plan page's.
  'Instalment plan': 'جدول التقسيط',
  'Show the plan': 'اعرض الجدول',
  'Financed amount': 'المبلغ الممول',
  'Every month': 'كل شهر',
  'The plan, month by month': 'الجدول شهر بشهر',
  Due: 'الاستحقاق',
  Instalment: 'القسط',
  'Of which interest': 'منها فايدة',
  'Left after it': 'الباقي بعده',
  'over the cash price': 'فوق سعر الكاش',
  'Show the month-by-month plan': 'اعرض الجدول شهر بشهر',
  'The deposit is paid on the day, the first instalment a month later.': 'المقدم بيتدفع في نفس اليوم، وأول قسط بعد شهر.',
  'An estimate: the finance desk confirms the rate and the term in writing.': 'ده تقدير: قسم التمويل بيأكد الفايدة والمدة في ورقة.',
  // 143: the stamp area at the foot of a printed invoice.
  'Branch stamp': 'ختم الفرع',
  'Received by': 'استلم بواسطة',
  // 148: the trade-in section on a sale.
  'Trade-in (optional)': 'استبدال (اختياري)',
  'Trade-in brand': 'ماركة عربية الاستبدال',
  'Trade-in model': 'موديل عربية الاستبدال',
  'Trade-in year': 'سنة موديل عربية الاستبدال',
  'Mileage (km)': 'العداد (كم)',
  'Agreed trade-in value (EGP)': 'قيمة الاستبدال المتفق عليها (ج.م)',
  'Trade-in taken': 'استبدال مستلم',
  'A car the customer hands in as part of the deal. Leave the brand empty if there is none.':
    'عربية العميل بيسلمها كجزء من البيعة. سيب الماركة فاضية لو مفيش استبدال.',
  'A trade-in needs the car’s brand.': 'الاستبدال محتاج ماركة العربية.',
  'A trade-in needs the car’s model.': 'الاستبدال محتاج موديل العربية.',
  'A trade-in needs its model year.': 'الاستبدال محتاج سنة الموديل.',
  'A trade-in needs the agreed value.': 'الاستبدال محتاج القيمة المتفق عليها.',
  'The trade-in cannot be worth more than the car being sold.': 'الاستبدال ما ينفعش يكون أغلى من العربية اللي بتتباع.',

  'Demo account for this page': 'حساب تجريبي للصفحة دي',
  'The whole console is a demo, so the passwords above are published on purpose.': 'اللوحة كلها ديمو، فالباسوردات اللي فوق منشورة بقصد.',
  'Continue as staff': 'كمّل كموظف',
  'Continue as the administrator': 'كمّل كمدير النظام',
  'Signs you in with the demo sales employee account and opens the page you asked for.': 'بيدخّلك بحساب موظف المبيعات التجريبي ويفتح الصفحة اللي طلبتها.',
  'Signs you in with the demo administrator account and opens the page you asked for.': 'بيدخّلك بحساب المدير التجريبي ويفتح الصفحة اللي طلبتها.',
  'Sign in as staff and continue': 'ادخل كموظف وكمّل',
  'Sign in as the administrator and continue': 'ادخل كمدير النظام وكمّل',
  'use the login form': 'استخدم فورم الدخول',
  'with your own account.': 'بحسابك انت.',
  'Back to the showroom': 'رجوع للمعرض',
  Filter: 'فلتر',
  Edit: 'تعديل',
  Delete: 'حذف',
  Save: 'حفظ',
  'Save changes': 'حفظ التعديلات',
  'Add car': 'إضافة السيارة',
  'Stock value': 'قيمة المخزون',
  'Cars sold': 'سيارات مباعة',
  'Sales revenue': 'إيرادات المبيعات',
  'Maintenance cost': 'تكلفة الصيانة',
  'Sales by month': 'المبيعات شهريًا',
  Month: 'الشهر',
  'Sales by branch': 'المبيعات حسب الفرع',
  /* 447: two branches on one chart. */
  'Two branches, one chart': 'فرعان في رسم واحد',
  /* The jump nav names the same section in fewer words, and it had no entry, so
     an Arabic page carried an English chip. */
  'Two branches': 'فرعان',
  'First branch': 'الفرع الأول',
  'Second branch': 'الفرع الثاني',
  Compare: 'قارن',
  Difference: 'الفرق',
  'There is only one branch in scope, so there is nothing to compare it with.':
    'لا يوجد سوى فرع واحد في نطاقك، فلا شيء تقارنه به.',
  "Each pair of bars counts the live sales dated inside that Cairo month, one bar per branch, and the table repeats the same figures so the chart can be checked. A month with no sale reads 0. The demo's recorded sales start in August 2026, so the months before that are empty in this database rather than missing from the chart.":
    'كل زوج أعمدة يحسب المبيعات المسجلة داخل ذلك الشهر الميلادي، عمود لكل فرع، والجدول يعيد نفس الأرقام حتى يمكن التحقق من الرسم. الشهر الذي لا بيع فيه يظهر بصفر. المبيعات المسجلة في بيانات العرض تبدأ من أغسطس ٢٠٢٦، فالشهور قبله فارغة في قاعدة البيانات وليست ناقصة من الرسم.',
  'Two series bar chart': 'رسم أعمدة بمجموعتين',
  'Sales by brand': 'المبيعات حسب الماركة',
  'Employee performance': 'أداء الموظفين',
  Employee: 'الموظف',
  'Maintenance cost by branch': 'تكلفة الصيانة حسب الفرع',
  'Completed jobs': 'أعمال مكتملة',
  'Most expensive cars to service': 'أكثر السيارات تكلفة في الصيانة',
  Jobs: 'الأعمال',
  Revenue: 'الإيراد',
  'Total sales': 'إجمالي المبيعات',
  'Cars in stock': 'سيارات في المخزون',
  'Open jobs': 'أعمال مفتوحة',
  'Pending requests': 'طلبات معلقة',
  Photos: 'الصور',
  'Add a photo': 'أضف صورة',
  'Choose a photo': 'اختر صورة',
  'No file chosen': 'مفيش ملف متختار',
  'Upload photo': 'رفع الصورة',
  'Make main': 'اجعلها الرئيسية',
  Remove: 'إزالة',
  'Main photo': 'الصورة الرئيسية',
  'The main photo is the one customers see on the car cards and at the top of the car page.':
    'الصورة الرئيسية هي التي يراها العميل على كروت السيارات وأعلى صفحة السيارة.',
  'No photos yet, so the car uses the showroom artwork. Upload one below.':
    'لا توجد صور بعد، لذلك تُستخدم صورة المعرض الافتراضية. ارفع صورة بالأسفل.',
  'JPG, PNG or WebP, up to 6 MB.': 'JPG أو PNG أو WebP، بحد أقصى ٦ ميجابايت.',
  'Status is not edited by hand: it follows the car\'s sales, test drives and service jobs.':
    'الحالة لا تُكتب يدويًا: تُحسب من المبيعات وتجارب القيادة وأعمال الصيانة.',
  'Transfer a car': 'نقل سيارة',
  Transfer: 'نقل',
  'New sale': 'بيع جديد',
  Car: 'السيارة',
  'Representative photograph': 'صورة توضيحية',
  'Unmute sound': 'تشغيل الصوت',
  'Mute sound': 'كتم الصوت',
  'Footage: reference commercial, not Auto Hub inventory.': 'اللقطات من إعلان مرجعي وليست من مخزون أوتو هب.',
  Role: 'الدور',
  Name: 'الاسم',
  Actions: 'إجراءات',
  'Add a branch': 'إضافة فرع',
  'Add a user': 'إضافة مستخدم',
  'All branches': 'كل الفروع',
  'My branch': 'فرعي',
  'Your branch': 'فرعك',
  'Branch to work in': 'الفرع اللي هتشتغل فيه',
  '(closed)': '(مقفول)',

  // Statuses, payment methods, roles
  Available: 'متاحة',
  Reserved: 'محجوزة',
  Sold: 'مباعة',
  'In Maintenance': 'في الصيانة',  'In Maintenance': 'في الصيانة',
  'In service - not for sale': 'في الصيانة - مش للبيع',
  'In maintenance': 'في الصيانة',
  Pending: 'معلق',
  Confirmed: 'مؤكد',
  Cancelled: 'ملغي',
  // 134: a booking nobody turned up for. The pill reads «لم يحضر»; the report
  // counts the same thing as a heading, which needs its own phrase.
  'No-show': 'لم يحضر',
  'No-shows': 'عدم الحضور',
  'did not turn up': 'محضروش',
  Scheduled: 'مجدول',
  'In Progress': 'قيد التنفيذ',
  'Waiting for parts': 'في انتظار قطع الغيار',
  Bay: 'الخليّة',
  'Photos of the fault': 'صور العيب',
  'No photos on this job yet.': 'مفيش صور على أمر الشغل ده لسه.',
  'Photo of the fault': 'صورة العيب',
  'Attach photo': 'إضافة صورة',
  Caption: 'تعليق',
  Photo: 'صورة',
  Technician: 'الفني',
  "Technician's note": 'ملاحظة الفني',
  'Technician recorded on the job card.': 'تم تسجيل الفني على أمر الشغل.',
  'Not recorded': 'غير مسجل',
  /* The security page explains each header it sends and each one it does not;
     the whole page was Arabic except the explanations, which is the part a
     reader actually needs. */
  'Stops a browser guessing that a file is a script when the server said it was text or an image.': 'بيمنع المتصفح إنه يخمّن إن الملف سكريبت والسيرفر قال إنه نص أو صورة.',
  'Stops another site putting this one in a frame and dressing it up as its own page.': 'بيمنع أي موقع تاني إنه يحط الموقع ده جوه فريم ويقدّمه كأنه صفحته.',
  'Lets this site ask for the camera - the parts counter reads a job card barcode - and refuses the microphone and every other feature to anything embedded here.': 'بيسمح للموقع ده يطلب الكاميرا - كاونتر قطع الغيار بيقرا باركود كارت الشغل - وبيرفض المايك وأي حاجة تانية لأي حاجة متضمّنة هنا.',
  'Every page carries inline style and script blocks, so a policy needs a nonce threaded through the templates first. Adding one now would break the pages it is meant to protect.': 'كل صفحة فيها بلوكات ستايل وسكريبت جوه الصفحة نفسها، فأي سياسة محتاجة nonce يعدّي على كل القوالب الأول. لو حطيناها دلوقتي هتكسر الصفحات اللي المفروض تحميها.',
  'Set by the host on the https service, not by the app. The app has no way to know whether it is being served over https.': 'بيتحط من الاستضافة على خدمة https، مش من التطبيق. والتطبيق ماعندوش طريقة يعرف بيها إذا كان بيتقدّم على https ولا لأ.',
  'Nothing here links out with a token in the address, but a no-referrer policy is still missing.': 'مفيش حاجة هنا بتطلّع لينك فيه توكن في العنوان، بس سياسة no-referrer لسه ناقصة.',
  /* This one is a sentence split by a <code> tag, so the text node starts with a
     comma and never matched the entry that has no comma. */
  ', and the login page signs you in with one press for every role except the manager.': '، وصفحة الدخول بتسجّلك بضغطة واحدة لكل دور ما عدا المدير.',
  /* The settings page lists every key with a plain-words label; the labels were
     English on the Arabic page, so the person who changes a setting read the
     help in a language the rest of the page is not in. */
  'Showroom name': 'اسم المعرض',
  'Website address': 'عنوان الموقع',
  'Accept deposit transfers (1 = on, 0 = off)': 'استقبال تحويلات الحجز (1 = مفتوح، 0 = مقفول)',
  'InstaPay address / wallet number that receives deposits': 'عنوان إنستاباي أو رقم المحفظة اللي بتستقبل الحجوزات',
  'Bank name shown with the transfer instructions': 'اسم البنك اللي يظهر مع تعليمات التحويل',
  'WhatsApp Business connected (1 = yes, 0 = no)': 'واتساب بزنس متوصل (1 = أيوه، 0 = لأ)',
  'WhatsApp Business number': 'رقم واتساب بزنس',
  'Version shown in the footer': 'الإصدار اللي يظهر في الفوتر',
  'Discount over this amount needs the owner (EGP, empty = no limit)': 'خصم أكبر من المبلغ ده محتاج المالك (بالجنيه، فاضي = مفيش حد)',
  'A discount over the limit: approval (waits for a manager) or refuse (blocked)': 'خصم فوق الحد: موافقة (يستنى مدير) أو رفض (يتقفل)',
  'Who may export a report (comma list: admin, employee, manager)': 'مين يقدر ينزّل تقرير (بفاصلة: admin، employee، manager)',
  /* The test-drives page's button to the month view. */
  'The month': 'الشهر',
  /* Payment review states, printed raw by the status pill until now. */
  'Awaiting review': 'مستني المراجعة',
  Rejected: 'مرفوض',
  'Nothing yet': 'لسه مفيش',
  /* The backups page, before the first backup has been taken. */
  'No backup yet. Take the first one above.': 'مفيش نسخة احتياطية لسه. خد أول واحدة من فوق.',
  /* The year-ago column of the report table, when that month had no sale. */
  'None recorded': 'مفيش حاجة متسجلة',
  // 472-474: what a buyer asks before the price.
  'Safety and warranty': 'الأمان والضمان',
  'Safety rating': 'تقييم الأمان',
  'Delivery from this branch': 'التسليم من هذا الفرع',
  'Ask the branch': 'اسأل الفرع',
  // 482: the bulk price preview.
  'Check before saving': 'راجع قبل الحفظ',
  'Check the new prices before they are saved': 'راجع الأسعار الجديدة قبل ما تتحفظ',
  'Nothing has been written yet. This is what the database will hold if you press Apply.': 'لسه مفيش حاجة اتكتبت. ده اللي قاعدة البيانات هتحتفظ بيه لو ضغطت تطبيق.',
  'Apply these changes': 'طبّق التغييرات دي',
  'Price now': 'السعر دلوقتي',
  'Price after': 'السعر بعد',
  'Up': 'زيادة',
  // 486: putting a backup file back from the console.
  'Put a backup file back': 'رجّع ملف نسخة احتياطية',
  'Choose an Auto Hub database file. Nothing is replaced until you have seen what the file holds and said yes, and the database as it is now is backed up first.':
    'اختار ملف قاعدة بيانات من أوتو هب. مفيش حاجة هتتبدل قبل ما تشوف اللي في الملف وتوافق، وقاعدة البيانات الحالية هتتاخد منها نسخة الأول.',
  'Backup file to restore': 'ملف النسخة الاحتياطية',
  'Look inside the file': 'بص جوه الملف',
  'What this file holds': 'الملف ده فيه إيه',
  'Table': 'الجدول',
  'Cars': 'العربيات',
  'Customers': 'العملاء',
  'Sales': 'المبيعات',
  'Employees': 'الموظفين',
  'Service jobs': 'أوامر الصيانة',
  // 266: what the demo data is not.
  'What this data is not': 'البيانات دي مش إيه',
  'Every car, customer, price and sale here was generated for the demo. Nothing on this page describes a real person or a real car.':
    'كل عربية وعميل وسعر وبيعة هنا متولّدين للديمو. مفيش حاجة في الصفحة دي بتوصف شخص حقيقي أو عربية حقيقية.',
  'Payments are recorded, not taken: there is no card or bank connection, so a sale here never moves money.':
    'المدفوعات بتتسجل، مش بتتحصّل: مفيش ربط بكارت أو بنك، فالبيعة هنا مش بتحرّك فلوس.',
  "Part prices, labour rates and warranty terms are sample values, not a manufacturer's.":
    'أسعار قطع الغيار وأسعار الساعات وشروط الضمان قيم تجريبية، مش بتاعة المصنّع.',
  'Nothing is imported from outside the app, so a figure is only as complete as what staff typed in.':
    'مفيش حاجة بتتستورد من برّه التطبيق، فالرقم كامل بقدر اللي الموظفين كتبوه.',
  'In the database now': 'في قاعدة البيانات دلوقتي',
  'In the file': 'في الملف',
  'more': 'أكتر',
  'fewer': 'أقل',
  'the same': 'نفس العدد',
  'Replace the database with this file': 'استبدل قاعدة البيانات بالملف ده',
  'A backup of the database as it is now is written first, so this can itself be undone.':
    'هتتكتب نسخة من قاعدة البيانات الحالية الأول، فالخطوة دي نفسها ممكن تترجع.',
  'Choose a backup file first.': 'اختار ملف نسخة احتياطية الأول.',
  'That file is not a SQLite database, so it cannot be a backup of this showroom.':
    'الملف ده مش قاعدة بيانات SQLite، فمينفعش يكون نسخة احتياطية للمعرض ده.',
  'That file is not an Auto Hub database: it has no Car and Customer tables.':
    'الملف ده مش قاعدة بيانات أوتو هب: مفيش فيه جدولي العربيات والعملاء.',
  'That file could not be read as a database.': 'الملف ده مقدرناش نقراه كقاعدة بيانات.',
  'That uploaded file is no longer here. Upload it again.': 'الملف المرفوع مش موجود دلوقتي. ارفعه تاني.',
  'Down': 'خصم',
  'Cancel': 'إلغاء',
  'Save technician': 'حفظ الفني',
  'Waiting since': 'منتظر من',
  'Service revenue': 'إيراد الصيانة',
  'Service reminders': 'تذكيرات الصيانة',
  Interval: 'المدة',
  Plate: 'رقم اللوحة',
  Owners: 'الملاك',
  Reopen: 'إعادة الفتح',
  'Parts stock': 'مخزون قطع الغيار',
  'Staff console': 'لوحة الموظفين',
  'What the shelf holds, and what it is worth': 'اللي على الرف، وقيمته',
  Low: 'قليل',
  'Reorder at': 'إعادة الطلب عند',
  Parts: 'القطع',
  'In stock': 'المتاح',
  'Save count': 'حفظ العدد',
  'Add a part': 'إضافة قطعة',
  'Add the part': 'ضيف القطعة',
  'No parts on the shelf yet.': 'مفيش قطع على الرف لسه.',
  'Parts on the shelf': 'قطع على الرف',
  'Unit price': 'سعر الوحدة',
  'What was done': 'اللي اتعمل',
  'A job cannot be closed without a note saying what was done.': 'أمر الشغل مايتقفلش من غير ملاحظة تقول اتعمل إيه.',
  'Reopen the job': 'افتح أمر الشغل تاني',
  'A finished job can be opened again if the car came back or the work was not right. The reason stays on the job.':
    'أمر الشغل الخلصان ينفع يتفتح تاني لو العربية رجعت أو الشغل ماكانش مظبوط. السبب بيفضل مسجل على الأمر.',
  'Only a finished job can be reopened.': 'أمر الشغل الخلصان بس هو اللي ينفع يتفتح تاني.',
  'A job cannot be reopened without a reason.': 'أمر الشغل مايتفتحش تاني من غير سبب.',
  'The job is open again.': 'أمر الشغل اتفتح تاني.',
  'Job card': 'أمر شغل',
  'The main photo is the one customers see on the car cards and at the top of the car page. Drag a photo to change the order, or use Earlier and Later.':
    'الصورة الرئيسية هي اللي العملاء بيشوفوها على كروت العربيات وفي أول صفحة العربية. اسحب الصورة لتغيير الترتيب، أو استخدم «قدّم» و«أخّر».',
  Owner: 'المالك',
  'Bought': 'اتشرت في',
  'Sold by': 'باعها',
  'Sale voided': 'البيعة ملغية',
  'This car has not been sold yet.': 'العربية دي ما اتباعتش لسه.',
  'An Egyptian plate is three Arabic letters and four digits, like أ ب ج 1234.':
    'اللوحة المصرية تلات حروف عربي وأربع أرقام، زي أ ب ج ١٢٣٤.',
  'A Saudi plate is three letters and four digits, like ABC 1234 or أ ب ج 1234.':
    'اللوحة السعودية تلات حروف وأربع أرقام، زي ABC 1234 أو أ ب ج ١٢٣٤.',
  'Plate country': 'بلد اللوحة',
  'Saudi Arabia': 'السعودية',
  'The country whose plate shape the number above is checked against.':
    'البلد اللي بيتأكد عليها شكل رقم اللوحة اللي فوق.',
  'A plate is required.': 'رقم اللوحة مطلوب.',
  'Service book': 'دفتر الصيانة',
  Visits: 'الزيارات',
  'Print this service book': 'اطبع دفتر الصيانة',
  'Back to the car': 'رجوع للعربية',
  'No completed visit on this car yet.': 'مفيش زيارة مكتملة على العربية دي لسه.',
  'Due now': 'مستحقة دلوقتي',
  'No car is due in the next month.': 'مفيش عربية مستحقة الشهر الجاي.',
  Warranty: 'الضمان',
  'Warranty work': 'شغل ضمان',
  'Covered by the warranty - no charge': 'على الضمان - مفيش مبلغ مستحق',
  'Work done under warranty': 'الشغل على الضمان',
  'Save warranty': 'حفظ الضمان',
  'No warranty': 'بدون ضمان',
  'No warranty cover recorded on this job.': 'مفيش ضمان مسجل على أمر الشغل ده.',
  'Warranty recorded on the job card.': 'تم تسجيل الضمان على أمر الشغل.',
  'A warranty runs between 0 and 60 months.': 'الضمان بين ٠ و٦٠ شهر.',
  'Carried over work': 'أعمال مرحّلة',
  'No completed service work yet.': 'لا توجد أعمال صيانة مكتملة لسه.',
  'Average per job': 'متوسط الفاتورة',
  'Approved adjustments': 'تسويات معتمدة',
  'Jobs per technician': 'الأعمال لكل فني',
  'No technicians.': 'لا يوجد فنيون.',
  'No service jobs.': 'لا توجد أعمال صيانة.',
  'Photo attached to the job.': 'تمت إضافة الصورة على أمر الشغل.',
  'Photo removed from the job.': 'تم حذف الصورة من أمر الشغل.',
  'Bay 1': 'خليّة ١',
  'Bay 2': 'خليّة ٢',
  'Bay 3': 'خليّة ٣',
  'Save bay': 'حفظ الخليّة',
  'Not in a bay': 'مش في خليّة',
  'The job is in a bay.': 'أمر الشغل بقى في خليّة.',
  'The job is not in a bay.': 'أمر الشغل مش في خليّة.',
  "That bay is not in this job's branch.": 'الخليّة دي مش في فرع أمر الشغل ده.',
  'That bay is holding': 'الخليّة دي فيها',
  Completed: 'مكتمل',
  Open: 'مفتوح',
  'No action': 'بدون إجراء',
  Cash: 'نقدًا',
  Card: 'بطاقة',
  'Bank Transfer': 'تحويل بنكي',
  Installments: 'تقسيط',
  'Sales employee:': 'موظف مبيعات:',

  // Documents
  'Contract no.': 'رقم العقد',
  'Invoice no.': 'رقم الفاتورة',
  Seller: 'البائع',
  Buyer: 'المشتري',
  Total: 'الإجمالي',
  Subtotal: 'المجموع',
  'Print this page': 'اطبع هذه الصفحة',

  // Branches
  'Auto Hub': 'أوتو هب',
  'Auto Hub Alexandria': 'أوتو هب الإسكندرية',
  'Auto Hub Cairo': 'أوتو هب القاهرة',
  'Auto Hub Giza': 'أوتو هب الجيزة',
};

/**
 * v2 vocabulary: the staff console, the admin pages and the expanded catalogue.
 * Kept as a second object and merged, so the original dictionary stays readable.
 */
const EXTRA = {
  'For the assignment report': 'لتقرير الواجب',
  'Database design': 'تصميم قاعدة البيانات',
  'Developer API': 'واجهة للمبرمجين',
  'Message templates': 'قوالب الرسائل',
  'Schedule': 'المواعيد',
  'Calendar': 'التقويم',
  'Database schema': 'تصميم قاعدة البيانات',
  'REST API': 'واجهة REST',
  'API reference': 'دليل الواجهة',
  'Postman collection': 'ملف Postman',
  'Schema notes (.md)': 'ملاحظات التصميم (.md)',
  'The seven entities': 'الجداول السبعة',
  'Supporting tables': 'جداول مساندة',
  'The endpoint list': 'قائمة الوظائف المتاحة',
  'Endpoints': 'الوظائف المتاحة',
  'Getting a token': 'الحصول على مفتاح الدخول',
  'Sign in with the same email and password as the web app, then send the token on every call:': 'سجّل الدخول بنفس بريد وكلمة مرور الموقع، وبعدها ابعت المفتاح مع كل طلب:',
  'The same data over JSON, for a mobile client or an integration': 'نفس البيانات بصيغة JSON لتطبيق موبايل أو أي نظام آخر (للتقرير).',
  'Tokens last 12 hours. The JSON API authenticates with the token instead of the session cookie, which is why it does not need a CSRF token: there is no cookie to forge.': 'المفتاح صالح ١٢ ساعة. الواجهة بتتحقق بالمفتاح بدل كوكي الجلسة، ولذلك ما تحتاجش رمز حماية من التزوير: ما فيش كوكي يتزوّر.',
  'By': 'بواسطة',
  // 484: the person filter on the activity log.
  Everyone: 'الكل',
  'Only what': 'بس اللي عمله',
  'did, newest first.': 'الأحدث الأول.',
  'Nothing recorded for this person in this range.': 'مفيش حاجة متسجلة للشخص ده في الفترة دي.',
  'You': 'أنت',
  'Copy': 'نسخ',
  'Path': 'المسار',
  'File': 'الملف',
  'Kind': 'النوع',
  'Size': 'الحجم',
  'Order': 'الطلب',
  'Dates': 'التواريخ',
  'Notes': 'ملاحظات',
  'Valid': 'صالح',
  'Count': 'العدد',
  'Other': 'أخرى',
  'staff': 'موظفين',
  'Taken': 'محجوز',
  'Schema': 'التصميم',
  'Bronze': 'برونزي',
  'Orders': 'الطلبات',
  'Reason': 'السبب',
  'Method': 'الطريقة',
  'anyone': 'أي حد',
  'Salary': 'الراتب',
  'Action': 'الإجراء',
  'manual': 'يدوي',
  'Backups': 'النسخ الاحتياطية',
  'English': 'إنجليزي',
  'Move to': 'انقل إلى',
  'Contact': 'جهة الاتصال',
  'Address': 'العنوان',
  'Ordered': 'تم الطلب',
  'Expired': 'منتهي',
  'Add branch': 'إضافة فرع',
  'Details': 'التفاصيل',
  Activity: 'النشاط',
  Roles: 'الأدوار',
  'Stock ageing': 'أعمار المخزون',
  'What has been standing, and for how long': 'إيه اللي قاعد، ومن امتى',
  'How long the stock has been standing': 'المخزون قاعد من امتى',
  'Counted from the day each car arrived at the showroom, for the cars on sale today. A reserved car is not counted here, so the total matches the catalogue.': 'محسوب من يوم وصول كل عربية للمعرض، للعربيات المعروضة للبيع النهاردة. العربية المحجوزة مش محسوبة هنا، فالرقم بيطابق الكاتالوج.',
  Age: 'العمر',
  Undo: 'تراجع',
  'Are you sure?': 'متأكد؟',
  'Yes, continue': 'آه، كمّل',
  'No, take me back': 'لأ، رجّعني',
  'Delete this employee?': 'تحذف الموظف ده؟',
  'Delete this customer?': 'تحذف العميل ده؟',
  'Delete this branch?': 'تحذف الفرع ده؟',
  'Delete this supplier?': 'تحذف المورّد ده؟',
  'Delete this car?': 'تحذف العربية دي؟',
  'Remove this photo?': 'تشيل الصورة دي؟',
  'Replace everything in the database with the demo data?': 'تستبدل كل حاجة في قاعدة البيانات ببيانات الديمو؟',

  'Car added': 'عربية اتضافت',
  'Car updated': 'عربية اتعدلت',
  'Car deleted': 'عربية اتحذفت',
  'Car restored': 'عربية رجعت',
  'Car transferred': 'عربية اتنقلت',
  'Car photo uploaded': 'صورة عربية اترفعت',
  'Car photo removed': 'صورة عربية اتشالت',
  'Car held': 'عربية اتحجزت',
  'Car hold released': 'حجز العربية اتفك',
  'Sale recorded': 'بيعة اتسجلت',
  'Sale cancelled': 'بيعة اتلغت',
  'Service booked': 'خدمة اتحجزت',
  'Test drive confirmed': 'تجربة قيادة اتأكدت',
  'Test drive completed': 'تجربة قيادة خلصت',
  'Test drive cancelled': 'تجربة قيادة اتلغت',
  'Test drive moved': 'تجربة قيادة اتنقلت',
  'Branch added': 'فرع اتضاف',
  'Branch updated': 'فرع اتعدل',
  'Branch deleted': 'فرع اتحذف',
  'Employee added': 'موظف اتضاف',
  'Employee updated': 'موظف اتعدل',
  'Employee deleted': 'موظف اتحذف',
  'Customer deleted': 'عميل اتحذف',
  'Customer note': 'ملاحظة على عميل',
  'Supplier added': 'مورّد اتضاف',
  'Supplier deleted': 'مورّد اتحذف',
  'Purchase order created': 'أمر شراء اتعمل',
  'Purchase order updated': 'أمر شراء اتعدل',
  'Purchase order status': 'حالة أمر شراء اتغيرت',
  'Purchase request confirmed': 'طلب شراء اتأكد',
  'Purchase request cancelled': 'طلب شراء اتلغى',
  'Compliance updated': 'بيانات التأمين اتحدثت',
  'Inventory exported': 'المخزون اتصدّر',
  'Inventory imported': 'المخزون اتحمّل',
  'Password changed': 'كلمة السر اتغيرت',
  'Backup taken': 'نسخة احتياطية اتعملت',
  'Demo data reset': 'بيانات الديمو اترجعت',

  'This month against last month': 'الشهر ده مقابل الشهر اللي فات',
  'This month': 'الشهر ده',
  'Last month': 'الشهر اللي فات',
  Share: 'النسبة',

  '0-30 days': '0-30 يوم',
  '31-60 days': '31-60 يوم',
  '61-90 days': '61-90 يوم',
  '91-180 days': '91-180 يوم',
  'Over 180 days': 'أكتر من 180 يوم',
  'The ten cars that have been standing longest': 'أكتر عشر عربيات قاعدة من زمان',
  'Available cars that have never sold, oldest arrival first.': 'عربيات متاحة ماباعتش ولا مرة، الأقدم وصولًا الأول.',
  'Every car on the floor has sold at least once.': 'كل عربية في المعرض اتباعت مرة على الأقل.',
  'The ten cars that sold fastest': 'أسرع عشر عربيات اتباعت',
  'Cars sold at least once, from the day they arrived to the day they sold, shortest first.': 'عربيات اتباعت، من يوم ما وصلت ليوم ما اتباعت، الأسرع الأول.',
  'Days to sell': 'أيام لحد البيع',
  'No car has sold yet, so there is nothing to compare.': 'لسه مفيش عربية اتباعت، فمفيش حاجة نقارنها.',
  'This year so far': 'السنة دي لحد دلوقتي',
  'From 1 January to today, counted in Cairo months.': 'من أول يناير لحد النهارده، بحساب شهور القاهرة.',

  Password: 'كلمة السر',
  'Change your password': 'غيّر كلمة السر',
  'At least 8 characters.': '٨ حروف على الأقل.',
  'Current password': 'كلمة السر الحالية',
  'New password': 'كلمة السر الجديدة',
  'New password again': 'كلمة السر الجديدة تاني',
  'Save the new password': 'احفظ كلمة السر الجديدة',
  'That is not your current password.': 'دي مش كلمة السر الحالية بتاعتك.',
  'Use at least 8 characters.': 'استخدم ٨ حروف على الأقل.',
  'The new password is the same as the old one.': 'كلمة السر الجديدة زي القديمة.',
  'The two new passwords do not match.': 'كلمتين السر الجداد مش زي بعض.',
  'Your password has been changed.': 'كلمة السر اتغيرت.',
  'Change password': 'غيّر كلمة السر',

  'Browse the catalogue and see prices': 'تصفح الكاتالوج وشوف الأسعار',
  'See your own bookings, alerts and saved searches': 'شوف حجوزاتك وتنبيهاتك وأبحاثك المحفوظة',
  'See the test drives booked at the branch': 'شوف تجارب القيادة المحجوزة في الفرع',
  'Add, edit and delete cars': 'ضيف وعدّل واحذف عربيات',
  'Add, edit and delete cars (a manager edits cars and their photos, in their own branch)':
    'ضيف وعدّل واحذف عربيات (المدير بيعدّل العربيات وصورها في فرعه بس)',
  'A manager edits cars, records sales and approves discounts. Everything else here is read-only.':
    'المدير بيعدّل العربيات، بيسجل بيعة، وبيوافق على الخصم. أي حاجة تانية هنا للقراءة بس.',
  'Move stock between branches': 'انقل المخزون بين الفروع',
  'See reports and the owner dashboard': 'شوف التقارير ولوحة المالك',
  'See what changed in the last day': 'شوف إيه اللي اتغير في آخر يوم',
  'Create and edit staff accounts': 'اعمل وعدّل حسابات الموظفين',

  'What each role may do': 'كل دور مسموح له بإيه',
  'Three roles, and the route that enforces each line. A sales employee sees only their own branch; an admin sees every branch.': 'تلات أدوار، وجنب كل سطر المسار اللي بينفذه. موظف المبيعات بيشوف فرعه بس، والمدير بيشوف كل الفروع.',
  'Admin': 'مدير',
  'Customer': 'عميل',
  Yes: 'آه',
  No: 'لأ',
  'Who changed what, in the last day': 'مين غيّر إيه، في آخر يوم',
  'Everything recorded in the last 24 hours, newest first.': 'كل حاجة اتسجلت في آخر ٢٤ ساعة، الأحدث الأول.',
  When: 'الوقت',
  Who: 'مين',
  What: 'إيه',
  'No activity in the last day.': 'مفيش نشاط في آخر يوم.',
  'Nothing has been changed yet today.': 'مفيش حاجة اتغيرت النهاردة لسه.',
  'Complete': 'إكمال',
  'Supplier': 'المورد',
  'Vehicles': 'سيارات',
  'Category': 'الفئة',
  'Received': 'تم الاستلام',
  'Quantity': 'الكمية',
  'Provider': 'شركة التأمين',
  'Location': 'الموقع',
  'Download': 'تنزيل',
  'Suppliers': 'الموردون',
  'Insurance': 'التأمين',
  'Templates': 'القوالب',
  'Requested': 'تاريخ الطلب',
  'scheduled': 'مجدول',
  'Record sale': 'تسجيل بيع',
  'Spare parts': 'قطع غيار',
  'Consumables': 'مستلزمات',
  'test drives': 'تجارب القيادة',
  'service jobs': 'أعمال صيانة',
  'Back up now': 'اعمل نسخة الآن',
  'Confirm sale': 'تأكيد البيع',
  'Add supplier': 'إضافة مورد',
  'Add a supplier': 'إضافة مورد',
  'Add employee': 'إضافة موظف',
  'Add an employee': 'إضافة موظف',
  'Create order': 'إنشاء طلب',
  'Cars tracked': 'سيارات متتبعة',
  'Every action': 'كل حركة',
  'Cancellations': 'الإلغاءات',
  'Total ordered': 'إجمالي الطلب',
  'Expected date': 'التاريخ المتوقع',
  'Cancel a sale': 'إلغاء بيع',
  'Cancel the sale': 'إلغاء البيع',
  'Cancelled sales': 'مبيعات ملغية',
  'Cancelled sales and why': 'المبيعات الملغية وأسبابها',
  'Why sales are cancelled': 'أسباب إلغاء المبيعات',
  'Top customer:': 'أفضل عميل:',
  'Tyres and oils': 'إطارات وزيوت',
  'Contact person': 'مسؤول التواصل',
  'Licence expiry': 'انتهاء الترخيص',
  'Insurance expiry': 'انتهاء التأمين',
  'Insurance and licence': 'التأمين والترخيص',
  'Insurance and licences': 'التأمين والتراخيص',
  'Insurance or licence expiring': 'تأمين أو ترخيص قارب على الانتهاء',
  'Price too high': 'السعر عالي',
  'Stored backups': 'النسخ المحفوظة',
  'Database copies': 'نسخ قاعدة البيانات',
  'Purchase orders': 'أوامر الشراء',
  'New purchase order': 'أمر شراء جديد',
  'Needs attention': 'محتاج متابعة',
  'Note (optional)': 'ملاحظة (اختياري)',
  'Choose a sale...': 'اختر عملية بيع...',
  'Choose a reason...': 'اختر سبب...',
  'Email and address': 'البريد والعنوان',
  'Duplicate booking': 'حجز مكرر',
  'How leads convert': 'نسبة تحويل العملاء',
  'CSV file to import': 'ملف CSV للاستيراد',
  'Showroom locations': 'مواقع الفروع',
  'Words ready to send': 'رسائل جاهزة للإرسال',
  'Finance not approved': 'التمويل لم يُوافق',
  'Confirm a test drive': 'تأكيد تجربة قيادة',
  'Test drive requested': 'تم طلب تجربة قيادة',
  'Oil and filter change': 'تغيير الزيت والفلتر',
  'Stock of your showroom': 'مخزون معرضك',
  'Delivery took too long': 'التسليم اتأخر',
  'Excel import and export': 'استيراد وتصدير Excel',
  'First line: description': 'أول سطر: الوصف',
  'Reminder the day before': 'تذكير قبل الموعد بيوم',
  'Orders sent to suppliers': 'الطلبات المرسلة للموردين',
  'Test drives and workshop': 'تجارب القيادة والورشة',
  'Branches, month by month': 'الفروع شهرًا بشهر',
  'Test drives, same scoping': 'تجارب القيادة بنفس النطاق',
  'New stock for the showroom': 'مخزون جديد للمعرض',
  'Who the showroom buys from': 'مين بيورد للمعرض',
  'Thank you after a purchase': 'شكر بعد الشراء',
  'Customer changed their mind': 'العميل غير رأيه',
  'Tyre replacement, four tyres': 'تغيير أربع إطارات',
  'Download the inventory (CSV)': 'تنزيل المخزون (CSV)',
  'The CRM side of the showroom': 'متابعة العملاء في المعرض',
  'Service ready for collection': 'الصيانة جاهزة للاستلام',
  'Suspension check and bushings': 'فحص العفشة والجلبة',
  'Wheel alignment and balancing': 'ضبط زوايا وترصيص',
  'Employees and customer accounts': 'الموظفون وحسابات العملاء',
  'Brake pads and discs replacement': 'تغيير تيل وأقراص الفرامل',
  'Workshop jobs and service history': 'أعمال الورشة وسجل الصيانة',
  'Confirm, complete or cancel bookings': 'تأكيد أو إكمال أو إلغاء الحجوزات',
  'Software update and full diagnostics': 'تحديث برمجيات وفحص شامل',
  'Sales, revenue, stock value, per branch': 'المبيعات والإيراد وقيمة المخزون لكل فرع',
  'Contracts, invoices and purchase requests': 'العقود والفواتير وطلبات الشراء',
  'Vehicles, spare parts, tyres, consumables': 'سيارات وقطع غيار وإطارات ومستلزمات',
  'Email and password in, a bearer token out': 'بريد وكلمة مرور، والناتج مفتاح دخول',
  'Purchase requests waiting for confirmation': 'طلبات شراء في انتظار التأكيد',
  'Book a test drive on an available car': 'احجز تجربة قيادة على سيارة متاحة',
  'Service jobs with their workshop status': 'أعمال الصيانة وحالتها في الورشة',
  'Branches with their car counts': 'الفروع وعدد السيارات في كل فرع',
  'Only cars that are available can be moved between branches.': 'السيارات المتاحة فقط يمكن نقلها بين الفروع.',
  'Choose a car to update its insurance and licence dates.': 'اختر سيارة لتحديث التأمين والترخيص.',
  'Creates the contract and the invoice and marks the car as sold': 'يُنشئ العقد والفاتورة ويحوّل السيارة إلى مباعة',
  'What the showroom has ordered from its suppliers, and what has arrived.': 'اللي طلبه المعرض من الموردين، واللي وصل.',
  'The amount starts at the list price and can be changed to record a discount.': 'المبلغ يبدأ بسعر القائمة ويمكن تعديله لتسجيل خصم.',
  'The seven entities of the assignment diagram, and the tables built around them': 'الجداول السبعة في رسم الواجب، والجداول المبنية حولها',
  'Every sale, car change, booking and account change is written here automatically.': 'كل بيع وتغيير في سيارة وحجز وحساب يُسجَّل هنا تلقائيًا.',
  'Confirming a test drive reserves the car until the drive is completed or cancelled.': 'تأكيد تجربة القيادة يحجز السيارة لحد ما التجربة تخلص أو تتلغي.',
  'Every customer, what they bought, and how many notes the team has written about them.': 'كل عميل، واشترى إيه، وعدد الملاحظات المكتوبة عنه.',
  'Where the showroom buys stock: cars from dealers, parts and consumables from local suppliers.': 'منين المعرض بيشتري: سيارات من الموزعين، وقطع ومستلزمات من موردين محليين.',
  'Columns: Brand, Model, Year, Color, Price, Branch. Each valid row becomes a new available car.': 'الأعمدة: الماركة، الموديل، السنة، اللون، السعر، الفرع. كل سطر صحيح يتحول لسيارة متاحة جديدة.',
  'A car whose insurance or licence has expired should not be sold or test driven until it is renewed.': 'السيارة اللي تأمينها أو ترخيصها منتهي ما تتْبَاعش ولا تتجرب قبل التجديد.',
  'Confirming a request records the sale, creates the contract and the invoice, and marks the car as sold': 'تأكيد الطلب يسجّل البيع ويُنشئ العقد والفاتورة ويحوّل السيارة إلى مباعة',
  'The sale is removed from the books, the car goes back to available, and the reason is kept here for the manager.': 'البيع يتشال من الدفاتر، والسيارة ترجع متاحة، والسبب محفوظ هنا للمدير.',
  'A car is "In Maintenance" while a job is scheduled or in progress, and goes back to its previous status when the job is completed.': 'السيارة تكون "في الصيانة" طالما فيه شغل مجدول أو جاري، وترجع لحالتها السابقة لما الشغل يخلص.',
  'Ready-made wording for the messages the team sends every day, filled in with the next test drive and the latest sale. Copy, paste, send.': 'كلام جاهز للرسايل اللي الفريق بيبعتها كل يوم، متعبّى بأقرب تجربة قيادة وآخر بيع. انسخ والصق وابعت.',
  'The export is a CSV file that opens in Excel; the import reads the same columns, so you can download it, edit it in Excel and upload it back.': 'التصدير ملف CSV يفتح في Excel، والاستيراد بيقرأ نفس الأعمدة، فتقدر تنزّله وتعدّله في Excel وترفعه تاني.',
  'Everything the application needs beyond the diagram lives in its own table and points back at the seven, so no entity and no attribute of the document is altered.': 'كل ما يحتاجه التطبيق خارج الرسم في جدول خاص به ويشير للجداول السبعة، فما فيش كيان أو صفة في الوثيقة اتغيرت.',
  'Branch, Employee, Customer, Car, Sale, TestDrive and Maintenance, exactly as the assignment draws them. The crow\'s foot marks the table that holds the foreign key.': 'الفرع والموظف والعميل والسيارة والبيع وتجربة القيادة والصيانة، زي ما الواجب رسمهم بالظبط. علامة "رجل الغراب" بتحدد الجدول اللي فيه المفتاح الأجنبي.',
  'Sales and revenue, branch-scoped for a sales employee': 'المبيعات والإيراد، بنطاق الفرع لموظف المبيعات',
  'List cars: status, brand, model, q, branch, limit, offset': 'قائمة السيارات: الحالة، الماركة، الموديل، البحث، الفرع، العدد، البداية',
  'Move a car to another branch': 'نقل سيارة لفرع آخر',
  'Update a car': 'تحديث سيارة',
  'Create a car': 'إضافة سيارة',
  'Import cars': 'استيراد سيارات',
  'Saved cars': 'السيارات المحفوظة',
  'Stock across branches': 'المخزون بين الفروع',
  'Stock by branch': 'المخزون حسب الفرع',
  'Paperwork per car': 'أوراق كل سيارة',
  'Found another car': 'لقى سيارة تانية',
  'Automatic status': 'حالة تلقائية',
  'Top models': 'أفضل الموديلات',
  'Upcoming test drives': 'تجارب القيادة القادمة',
  'Open service jobs': 'أعمال صيانة مفتوحة',
  'Recent sales': 'أحدث المبيعات',
  'Maintenance cost by month': 'تكلفة الصيانة شهريًا',
  'Sales Employee': 'موظف مبيعات',
  'Sales employee': 'موظف مبيعات',
  'Administrator': 'مدير النظام',
  'customer': 'عميل',
  'admin': 'مدير',
  'employee': 'موظف',
  'Auto Hub New Cairo': 'أوتو هب القاهرة الجديدة',
  'Auto Hub 6th of October': 'أوتو هب ٦ أكتوبر',
  'Pearl White': 'أبيض لؤلؤي',
  'White': 'أبيض',
  'Black': 'أسود',
  'Silver': 'فضي',
  'Grey': 'رمادي',
  'Gray': 'رمادي',
  'Blue': 'أزرق',
  'Red': 'أحمر',
  'Yellow': 'أصفر',
  'Green': 'أخضر',
  'Beige': 'بيج',
  'Brown': 'بني',
  'Orange': 'برتقالي',
  'Gold': 'ذهبي',
  'Sedan': 'سيدان',
  'SUV': 'إس يو في',
  'Hatchback': 'هاتشباك',
  'Coupe': 'كوبيه',
  'Pickup': 'بيك أب',
  'MPV': 'عائلية',
  'Van': 'فان',
  'Wagon': 'ستيشن',
  'Petrol': 'بنزين',
  'Diesel': 'ديزل',
  'Hybrid': 'هايبرد',
  'Electric': 'كهرباء',
  'Automatic': 'أوتوماتيك',
  'Manual': 'مانيوال',
  'CVT': 'CVT',
  'DCT': 'DCT',
  'Body type': 'نوع الجسم',
  'Fuel': 'الوقود',
  'Gearbox': 'ناقل الحركة',
  'Engine': 'المحرك',
  'Power': 'القوة',
  'Seats': 'المقاعد',
  'Origin': 'بلد الصنع',
  'Any body type': 'أي نوع',
  'Any fuel': 'أي وقود',
  'Any gearbox': 'أي ناقل حركة',
  'Clear all': 'مسح الكل',
};

Object.assign(EXACT, EXTRA);

Object.assign(EXACT, {
  'Deliver to': 'التسليم إلى',
  'Sale': 'البيع',
  'Conversion': 'نسبة التحويل',
  'Switch theme': 'تغيير الوضع',
  'Switch language': 'تغيير اللغة',
  'Search brand or model': 'ابحث بالماركة أو الموديل',
  'A copy of the database you can download and keep. A scheduled backup runs automatically every 24 hours while the app is running.': 'نسخة من قاعدة البيانات تقدر تنزّلها وتحتفظ بها. وفي نسخة تلقائية كل ٢٤ ساعة طول ما التطبيق شغال.',
  'Kept in data/backups, newest first, and the oldest are deleted once there are more than 30.': 'محفوظة في data/backups، الأحدث أولًا، وأقدم النسخ تتشال لما يزيد عددها عن ٣٠.',
  'Confirming a request records the sale, creates the contract and the invoice, and marks the car as sold.': 'تأكيد الطلب يسجّل البيع ويُنشئ العقد والفاتورة ويحوّل السيارة إلى مباعة.',
  'Delete a car (refused with 409 while it has a sale)': 'حذف سيارة (يُرفض إذا كان عليها عملية بيع)',
  'One car with its photos and service history': 'سيارة واحدة بصورها وسجل صيانتها',
  'This supplier has purchase orders': 'المورد عنده أوامر شراء',
  'First service at 1,000 km': 'أول صيانة عند ١٠٠٠ كم',
  Mon: 'الاثنين',
  Tue: 'الثلاثاء',
  Wed: 'الأربعاء',
  Thu: 'الخميس',
  Fri: 'الجمعة',
  Sat: 'السبت',
  Sun: 'الأحد',
  'Full periodic service at 40,000 km': 'صيانة دورية كاملة عند ٤٠٠٠٠ كم',
  'Periodic maintenance at 15,000 km': 'صيانة دورية عند ١٥٠٠٠ كم',
  'Periodic maintenance at 20,000 km': 'صيانة دورية عند ٢٠٠٠٠ كم',
  'Oil change': 'تغيير زيت',
  'Oil change for': 'تغيير زيت لـ',
  'Brake fluid change and full inspection': 'تغيير زيت فرامل وفحص شامل',
  'Air conditioning service and gas refill': 'صيانة تكييف وتعبئة فريون',
  'Pre-delivery inspection': 'فحص ما قبل التسليم',
  'GIG Egypt': 'GIG مصر',
  'AXA Egypt': 'AXA مصر',
  'Cairo Auto Parts': 'قطع غيار القاهرة',
  'Nile Motors Trading': 'النيل لتجارة السيارات',
  'Delta Tyres & Lubricants': 'دلتا للإطارات والزيوت',
  'Egyptian Detailing Supplies': 'المصرية لمستلزمات التلميع',
});


/** Weekday and month names, for the dates the app formats itself. */
const WEEKDAYS = {
  Mon: 'الاثنين', Tue: 'الثلاثاء', Wed: 'الأربعاء', Thu: 'الخميس', Fri: 'الجمعة', Sat: 'السبت', Sun: 'الأحد',
};

const MONTHS = {
  Jan: 'يناير', Feb: 'فبراير', Mar: 'مارس', Apr: 'أبريل', May: 'مايو', Jun: 'يونيو',
  Jul: 'يوليو', Aug: 'أغسطس', Sept: 'سبتمبر', Sep: 'سبتمبر', Oct: 'أكتوبر', Nov: 'نوفمبر', Dec: 'ديسمبر',
};

/** Words that appear inside longer sentences (colours, weekdays, months). */
const WORDS = {
  White: 'أبيض',
  Black: 'أسود',
  Silver: 'فضي',
  Grey: 'رمادي',
  Gray: 'رمادي',
  Blue: 'أزرق',
  Red: 'أحمر',
  Yellow: 'أصفر',
  Green: 'أخضر',
  'Pearl White': 'أبيض لؤلؤي',
  cars: 'سيارات',
  car: 'سيارة',
  branches: 'فروع',
  branch: 'فرع',
  employees: 'موظفين',
  Alexandria: 'الإسكندرية',
  Cairo: 'القاهرة',
  Giza: 'الجيزة',
  Sat: 'السبت',
  Sun: 'الأحد',
  Mon: 'الاثنين',
  Tue: 'الثلاثاء',
  Wed: 'الأربعاء',
  Thu: 'الخميس',
  Fri: 'الجمعة',
  Jan: 'يناير',
  Feb: 'فبراير',
  Mar: 'مارس',
  Apr: 'أبريل',
  May: 'مايو',
  Jun: 'يونيو',
  Jul: 'يوليو',
  Aug: 'أغسطس',
  Sept: 'سبتمبر',
  Sep: 'سبتمبر',
  Oct: 'أكتوبر',
  Nov: 'نوفمبر',
  Dec: 'ديسمبر',
  am: 'ص',
  pm: 'م',
};

/** Whole-string patterns for values that carry numbers. */
/* ---------------------------------------------------------------------------
 * Messages: the confirmations, warnings and form errors shown after an action.
 * They carry values (a name, a branch, a date), so a whole-string dictionary
 * cannot hold them; each shape gets a pattern instead. Patterns here are tried
 * before the page-level ones below, and a status word goes through the
 * dictionary so "Pending" becomes "معلق" inside the sentence.
 * ------------------------------------------------------------------------- */

const statusWord = (value) => {
  const word = String(value || '');
  return translateText(word.charAt(0).toUpperCase() + word.slice(1));
};

const MESSAGES = [
  // Form validation (src/validate.js).
  [/^(.+?) date is required\.$/, (m) => `مطلوب: تاريخ ${translateText(m[1])}.`],
  [/^(.+?) is required\.$/, (m) => `مطلوب: ${translateText(m[1])}.`],
  [/^(.+?) must be at least (\d+) characters\.$/, (m) => `${translateText(m[1])} لازم يكون ${m[2]} حرف على الأقل.`],
  [/^(.+?) must be at most (\d+) characters\.$/, (m) => `${translateText(m[1])} لازم يكون ${m[2]} حرف على الأكثر.`],
  [/^(.+?) must be a whole number\.$/, (m) => `${translateText(m[1])} لازم يكون رقم صحيح.`],
  [/^(.+?) must be (\d+) or more\.$/, (m) => `${translateText(m[1])} لازم يكون ${m[2]} أو أكثر.`],
  [/^(.+?) must be (\d+) or less\.$/, (m) => `${translateText(m[1])} لازم يكون ${m[2]} أو أقل.`],
  [/^(.+?) must be at least (\d+)\.$/, (m) => `${translateText(m[1])} لازم يكون ${m[2]} على الأقل.`],
  [/^(.+?) must be a positive amount, for example .+$/, (m) => `${translateText(m[1])} لازم يكون مبلغ موجب، مثال 1250000 أو 1250000.50.`],
  [/^(.+?) is too large\.$/, (m) => `${translateText(m[1])} أكبر من المسموح.`],
  [/^(.+?) is too long\.$/, (m) => `${translateText(m[1])} طويل أكثر من اللازم.`],
  [/^(.+?) must be a valid phone number\.$/, (m) => `${translateText(m[1])} لازم يكون رقم تليفون صحيح.`],
  [/^(.+?) must be a valid date\.$/, (m) => `${translateText(m[1])} لازم يكون تاريخ صحيح.`],
  [/^(.+?) cannot be in the past\.$/, (m) => `${translateText(m[1])} ما ينفعش يكون في الماضي.`],
  [/^(.+?) must be within (\d+) days from today\.$/, (m) => `${translateText(m[1])} لازم يكون خلال ${m[2]} يوم من النهارده.`],
  [/^Choose a valid (.+?)\.$/, (m) => `اختر ${translateText(m[1])} صحيح.`],

  // 123: the note that offers to drop one filter, and the button that does it.
  [/^Nothing matches all of these filters\. Without (.+?) there (?:is|are) ([\d,]+) cars?\.$/,
    (m) => `مفيش عربية بتطابق كل الفلاتر دي. من غير ${translateText(m[1])} فيه ${m[2]} عربية.`],
  [/^Drop (.+)$/, (m) => `شيل ${translateText(m[1])}`],
  // 140: the confirmation after a customer sends a deposit receipt.
  [/^Receipt received for the (.+?)\. The showroom checks it and confirms your deposit\. Reference (\d+)\.$/,
    (m) => `وصلنا إيصال ${m[1]}. المعرض هيراجعه ويأكد المقدم. رقم العملية ${m[2]}.`],

  // 131: the hours note on the booking form, which carries the last start time.
  [/^Pick a time inside the branch hours\. A drive takes an hour, so the last one starts at (.+?)\.$/,
    (m) => `اختار وقت جوه مواعيد الفرع. التجربة بتاخد ساعة، فآخر ميعاد بيبدأ ${m[1]}.`],
  [/^On Friday it opens at (.+?)\.$/, (m) => `يوم الجمعة بيفتح ${m[1]}.`],

  // 135: the day view of test drives.
  [/^The next one is on (.+?),$/, (m) => `اللي بعده يوم ${translateText(m[1])}،`],

  // 131: the branch's own hours, which the booking form now enforces.
  [/^This branch takes test drives from (.+?) to (.+?)\. Choose a time inside those hours\.$/,
    (m) => `الفرع ده بيعمل تجارب قيادة من ${m[1]} لـ${m[2]}. اختار وقت جوه المواعيد دي.`],

  // 136: a test drive that would put a car, or a person, in two places at once.
  [/^This car is already booked for a test drive at (.+?)\. Choose another time\.$/, (m) => `العربية دي محجوزة لتجربة قيادة في ${translateText(m[1])}. اختار وقت تاني.`],
  [/^You already have a test drive at (.+?)\. Choose another time\.$/, (m) => `عندك تجربة قيادة في ${translateText(m[1])} بالفعل. اختار وقت تاني.`],

  // 121 and 122: the saved-search messages carry the name the customer chose.
  [/^Saved "(.+)"\. We will tell you in your account when a matching car drops in price\.$/, (m) => `اتحفظ "${m[1]}". هنقولك في حسابك لما عربية مطابقة ينزل سعرها.`],
  [/^A search someone shared: (.+)\.$/, (m) => `بحث حد شاركه: ${m[1]}.`],

  // Signing in and out.
  // The full stop is left off in Arabic: after a Latin name it was being drawn at
  // the far end of the line, away from the sentence it ends.
  [/^Welcome back, (.+)\.$/, (m) => `أهلاً بعودتك، ${m[1]}`],
  [/^Welcome to Auto Hub, (.+)\. Your account is ready\.$/, (m) => `أهلاً بك في أوتو هب، ${m[1]}. حسابك جاهز.`],
  [/^(.+) can now log in as an administrator\.$/, (m) => `${m[1]} يقدر دلوقتي يدخل كمدير.`],
  [/^(.+) can now log in as a sales employee\.$/, (m) => `${m[1]} يقدر دلوقتي يدخل كموظف مبيعات.`],

  // Buying a car.
  [
    /^Purchase request (AH-REQ-\d{4}-\d+) sent to (.+)\. The car is reserved for you until they confirm\.$/,
    (m) => `تم إرسال طلب الشراء ${m[1]} إلى ${translateText(m[2])}. السيارة محجوزة لك لحد ما الفرع يأكد.`,
  ],
  [
    /^Purchase request sent to (.+)\. The car is reserved for you until they confirm\.$/,
    (m) => `تم إرسال طلب الشراء إلى ${translateText(m[1])}. السيارة محجوزة لك لحد ما الفرع يأكد.`,
  ],
  [/^Purchase confirmed\. The car is sold and the contract is ready\.$/, () => 'تم تأكيد الشراء. السيارة اتباعت والعقد جاهز.'],
  [/^Only a pending purchase request can be confirmed or cancelled\.$/, () => 'ما ينفعش تأكد أو تلغي غير طلب شراء لسه معلق.'],
  [/^Purchase request cancelled\. The car is available again\.$/, () => 'تم إلغاء طلب الشراء، والسيارة متاحة تاني.'],
  [/^Sale recorded\. The contract and the invoice are ready\.$/, () => 'تم تسجيل البيع. العقد والفاتورة جاهزين.'],
  [/^Sale cancelled and the car is available again\.$/, () => 'تم إلغاء البيع، والسيارة متاحة تاني.'],
  [/^This car cannot be sold right now\.$/, () => 'السيارة دي ما ينفعش تتباع دلوقتي.'],
  [/^This car is (.+) and cannot be booked right now\.$/, (m) => `حالة السيارة «${statusWord(m[1])}»، فما ينفعش تتحجز دلوقتي.`],

  // Deposits.
  [
    /^Receipt received for the (.+?)\. The showroom checks it and confirms your deposit\. Reference (\d+)\.$/,
    (m) => `تم استلام الإيصال لـ${m[1]}. المعرض يراجعه ويأكد العربون. المرجع ${m[2]}.`,
  ],
  [/^Deposit confirmed\.$/, () => 'تم تأكيد العربون.'],
  [/^Deposit rejected\.$/, () => 'تم رفض العربون.'],

  // Test drives, service, finance, alerts.
  [/^Test drive requested for (.+)\. (.+) will confirm it\.$/, (m) => `تم طلب تجربة قيادة في ${translateText(m[1])}. ${translateText(m[2])} هيأكدها.`],
  [/^Service booked for (.+) at (.+)\.$/, (m) => `تم حجز الصيانة في ${translateText(m[1])} بـ${translateText(m[2])}.`],
  [/^Thanks (.+)\. We will call (.+) when a matching car arrives\.$/, (m) => `شكراً ${m[1]}. هنكلمك على ${m[2]} لما توصل سيارة مطابقة.`],
  [/^Request sent\. We will call (.+) with a quote for the (.+)\.$/, (m) => `تم إرسال الطلب. هنكلمك على ${m[1]} بعرض سعر لـ${m[2]}.`],
  [/^Application received\. The finance desk will call (.+)\.$/, (m) => `تم استلام الطلب. قسم التمويل هيكلمك على ${m[1]}.`],
  [/^Watching the (.+)\. We call (.+) when the price drops\.$/, (m) => `نتابع ${m[1]}. هنكلمك على ${m[2]} لما السعر ينزل.`],
  [/^Saved "(.+)"\. A price drop on a matching car will appear in your account\.$/, (m) => `تم حفظ "${m[1]}". نزول سعر سيارة مطابقة هيظهر في حسابك.`],

  // "Saved Wed, 2 Dec 2026, 12:00 pm" under a saved search, and its counter.
  [/^Saved (.+) \u00b7 no longer watched$/, (m) => `محفوظ ${translateText(m[1])} · لم يعد متابعاً`],
  // "Saved search" is the name of an action in the audit log, not a saved
  // search with a name: the word "search" alone must not be run through.
  [/^Saved (?!search$)(.+)$/, (m) => `محفوظ ${translateText(m[1])}`],
  [/^(\d+) new price drops?$/, (m) => `${m[1]} نزول سعر جديد`],
  /* 457: the count of cars due a service, beside My cars on the account page. */
  [/^(\d+) cars? due a service$/, (m) => `${m[1]} سيارة تحتاج صيانة`],

  // Saved cars and comparison.
  [/^(.+) removed from your saved cars\.$/, (m) => `تم حذف ${m[1]} من سياراتك المحفوظة.`],
  [/^(.+) saved\. Open your saved cars to compare\.$/, (m) => `تم حفظ ${m[1]}. افتح سياراتك المحفوظة للمقارنة.`],

  // Staff actions.
  [/^(.+) was added to the stock\.$/, (m) => `تم إضافة ${m[1]} إلى المخزون.`],
  // "Toyota Yaris moved to deleted cars." - the list itself has a name too.
  [/^(.+) moved to deleted cars\.$/, (m) => `${m[1]} اتنقلت للعربيات المحذوفة.`],
  [/^(.+) is back in the inventory\.$/, (m) => `${m[1]} رجعت للمخزون.`],
  [/^(.+) moved to (.+)\.$/, (m) => `تم نقل ${m[1]} إلى ${translateText(m[2])}.`],
  [/^A (.+) test drive cannot be changed to (.+)\.$/, (m) => `ما ينفعش تحوّل تجربة قيادة حالتها «${statusWord(m[1])}» إلى «${statusWord(m[2])}».`],
  [/^This car is (.+) and cannot be reserved for a test drive\.$/, (m) => `حالة السيارة «${statusWord(m[1])}»، فما ينفعش تتحجز لتجربة قيادة.`],
  [/^Test drive marked as (.+)\.$/, (m) => `تم تحويل تجربة القيادة إلى «${statusWord(m[1])}».`],
  [/^A (.+) job cannot be changed to (.+)\.$/, (m) => `ما ينفعش تحوّل عمل صيانة حالته «${statusWord(m[1])}» إلى «${statusWord(m[2])}».`],
  [/^Service job marked as (.+)\.$/, (m) => `تم تحويل عمل الصيانة إلى «${statusWord(m[1])}».`],
  [/^Order marked (.+)\.$/, (m) => `تم تحديث أمر الشراء إلى «${statusWord(m[1])}».`],
  [/^PO-(\d+) created\.$/, (m) => `تم إنشاء أمر الشراء PO-${m[1]}.`],
  // "Toyota Corolla 2024 added." from the car form. Sentences that only end in
  // the word ("... since it was added.") are not confirmations.
  [/^(?!.*\b(?:has|have|had|was|were|is|are|been|since|not)\b)(.+) added\.$/, (m) => `تم إضافة ${m[1]}.`],

  // Import and backup.
  [/^The file is missing these columns: (.+)\. Use the export as a template\.$/, (m) => `الملف ناقصه الأعمدة دي: ${m[1]}. استخدم ملف التصدير كقالب.`],
  [/^(\d+) cars? imported\.$/, (m) => `تم استيراد ${m[1]} سيارة.`],
  [/^Skipped (\d+) lines?: (.+)$/, (m) => `تم تخطي ${m[1]} سطر: ${m[2]}`],
  [/^Backup written: (.+)$/, (m) => `تم إنشاء النسخة الاحتياطية: ${m[1]}`],
  [/^The backup failed: (.+)$/, (m) => `فشل إنشاء النسخة الاحتياطية: ${m[1]}`],
];

/* Messages with no value in them, so one entry each. */
Object.assign(EXACT, {
  'Please log in to continue.': 'سجّل الدخول للمتابعة.',
  'You have been logged out.': 'تم تسجيل خروجك.',
  'Employee updated.': 'تم تحديث بيانات الموظف.',
  'Employee deleted.': 'تم حذف الموظف.',
  'You cannot delete your own account.': 'ما ينفعش تحذف حسابك أنت.',
  'This employee has recorded sales, so the account is kept for the records.':
    'الموظف ده له مبيعات مسجلة، فالحساب محفوظ للسجلات.',
  'This customer has sales, test drives or service records, so the account is kept for the records.':
    'العميل ده له مبيعات أو تجارب قيادة أو سجلات صيانة، فالحساب محفوظ للسجلات.',
  'Customer deleted.': 'تم حذف العميل.',
  'Branch added.': 'تم إضافة الفرع.',
  'Branch updated.': 'تم تحديث الفرع.',
  'Branch deleted.': 'تم حذف الفرع.',
  'This branch still has cars or employees. Move them first.': 'الفرع ده لسه فيه سيارات أو موظفين. انقلهم الأول.',
  'Deposit transfers are switched off.': 'تحويلات العربون متوقفة.',
  'Choose confirm or reject.': 'اختر تأكيد أو رفض.',
  'Settings saved.': 'تم حفظ الإعدادات.',
  'That car does not exist.': 'السيارة دي غير موجودة.',
  'Price alert cancelled.': 'تم إلغاء تنبيه السعر.',
  'Conversation closed.': 'تم إغلاق المحادثة.',
  'Choose one of the listed statuses.': 'اختر واحدة من الحالات الموجودة.',
  'Request updated.': 'تم تحديث الطلب.',
  'Choose at least two cars to compare.': 'اختر سيارتين على الأقل للمقارنة.',
  'Those cars can no longer be compared.': 'السيارات دي ما ينفعش تتقارن تاني.',
  'You can rate a service once the work is completed.': 'تقدر تقيّم الصيانة بعد ما العمل يخلص.',
  'Thanks, your rating is saved.': 'شكراً، تم حفظ تقييمك.',
  'Note saved.': 'تم حفظ الملاحظة.',
  'This supplier has purchase orders, so it cannot be deleted.': 'المورد ده له أوامر شراء، فما ينفعش يتحذف.',
  'Supplier deleted.': 'تم حذف المورد.',
  'Line added.': 'تم إضافة السطر.',
  'Unknown order status.': 'حالة أمر شراء غير معروفة.',
  'Choose a CSV file exported from Excel first.': 'اختر ملف CSV مصدّر من إكسل الأول.',
  'That file has a header row but no cars in it.': 'الملف فيه سطر عناوين بس مفيش سيارات.',
  'Dates saved.': 'تم حفظ التواريخ.',
  'That sale no longer exists.': 'البيعة دي لم تعد موجودة.',
  'You can only see the service history of a car you own.': 'تقدر تشوف سجل صيانة سيارة تملكها بس.',
  'This car has sales, test drives or service records, so it cannot be deleted. Edit it instead.':
    'السيارة دي لها مبيعات أو تجارب قيادة أو سجلات صيانة، فما ينفعش تتحذف. عدّلها بدل كده.',
  'Car deleted.': 'تم حذف السيارة.',
  'Photo uploaded.': 'تم رفع الصورة.',
  'Main photo changed.': 'تم تغيير الصورة الرئيسية.',
  'Photo removed.': 'تم حذف الصورة.',
  'Enter a valid email address, for example name@example.com.': 'اكتب بريد إلكتروني صحيح، مثال name@example.com.',
  'Choose a valid time.': 'اختر وقت صحيح.',
  'Waiting for the branch': 'في انتظار الفرع.',
  'Confirmed, the branch is preparing your documents': 'الطلب اتأكد، والفرع بيجهّز أوراقك.',
  'The branch finished this request': 'الفرع خلّص الطلب ده.',
  'The branch cancelled this request': 'الفرع ألغى الطلب ده.',
  'The branch rejected this request': 'الفرع رفض الطلب ده.',
  'No price drop yet. We check every time a price is changed.': 'لا يوجد نزول سعر بعد. نتحقق كل مرة يتغير فيها سعر.',
  'Walk-around: exterior and interior': 'جولة حول السيارة: الخارج والداخل',
  PAID: 'مدفوع',
  Request: 'الطلب',
  Requested: 'تاريخ الطلب',
  'Sales employee': 'موظف مبيعات',
});

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const PATTERNS = [
  // 445: the scanner page says which number it could not find.
  [/^No job with the number "(.+)" in this branch\.$/, (m) => `مفيش أمر شغل بالرقم "${m[1]}" في الفرع ده.`],
  // 455: the calendar names its month and counts its bookings.
  [/^(\d+) bookings? in (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/,
    (m) => `${m[1]} حجز في ${['','يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][[...MONTH_NAMES].indexOf(m[2]) + 1]} ${m[3]}`],
  [/^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/,
    (m) => `${['','يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][[...MONTH_NAMES].indexOf(m[1]) + 1]} ${m[2]}`],
  // 448: the forecast, and the refusal when the history is shorter than a year.
  /* 451: a saved search describes itself as "Toyota · SUV · up to EGP 2,500,000".
     The tail is written in lower case, so the dictionary's "Up to EGP" entry never
     matched it and the Arabic page kept an English price. */
  [/^(.+?) · up to (EGP [\d,]+)$/, (m) => `${translateText(m[1])} · حتى ${translateText(m[2])}`],
  /* 451: the digest's own counts, which carry live numbers. */
  [/^(\d+) price drops? across (\d+) days?, newest first\.$/, (m) => `${m[1]} انخفاض سعر في ${m[2]} يوم، الأحدث أولًا.`],
  [/^(\d+) drops?, (EGP [\d,]+) off in total$/, (m) => `${m[1]} انخفاض، بإجمالي ${translateText(m[2])} خصم`],
  [/^No forecast: (\d+) months? of recorded sales, and a forecast needs (\d+)\. The app will not guess a figure from less than a year of history\.$/,
    (m) => `لا يوجد توقع: ${m[1]} شهرًا من المبيعات المسجلة، والتوقع يحتاج ${m[2]}. والتطبيق لا يخمّن رقمًا من تاريخ أقصر من سنة.`],
  [/^(\d+) months? of recorded sales, and a forecast needs (\d+)\. The app will not guess a figure from less than a year of history\.$/,
    (m) => `${m[1]} شهرًا من المبيعات المسجلة، والتوقع يحتاج ${m[2]}. والتطبيق لا يخمّن رقمًا من تاريخ أقصر من سنة.`],
  [/^The average of the twelve months from (\w{3,4} \d{4}) to (\w{3,4} \d{4}), and nothing more than that: no seasonal adjustment, and a month with no sale counts as zero\.$/,
    (m) => `متوسط الاثني عشر شهرًا من ${translateText(m[1])} إلى ${translateText(m[2])}، ولا شيء أكثر من ذلك: بلا تعديل موسمي، والشهر الذي لا بيع فيه يُحسب صفرًا.`],
  // 458: the documents folder counts itself, "8 documents across 2 purchases".
  [/^(\d+) documents? across (\d+) purchases?$/, (m) => `${m[1]} مستند في ${m[2]} عملية شراء`],
  ...MESSAGES,

  // 141: the plan's own count line, "60 instalments." The number is the live one.
  [/^(\d+) instalments?\.$/, (m) => `${m[1]} قسط.`],
  // 153: the heading of a sale's own page, "Sale #1".
  [/^Sale #(\d+)$/, (m) => `بيعة #${m[1]}`],
  // 498: the status page's live readings.
  [/^Readable, in ([\d.]+) ms$/, (m) => `مقروءة في ${m[1]} مللي ثانية`],
  [/^Readable, in under 0\.1 ms$/, () => 'مقروءة في أقل من 0.1 مللي ثانية'],
  [/^(\d+) hours, (\d+) minutes$/, (m) => `${m[1]} ساعة و${m[2]} دقيقة`],
  [/^(\d+) MB$/, (m) => `${m[1]} ميجابايت`],
  // 495: the lock-out rule stated up front on the login page. The numbers are
  // the guard's own, so the sentence is a pattern rather than a fixed string.
  [
    /^(\d+) wrong passwords on one address lock it for (\d+) minutes\. A right password clears the count\.$/,
    (m) => `${m[1]} كلمات سر غلط على نفس العنوان بتقفلها ${m[2]} دقيقة. كلمة السر الصح بتصفّر العداد.`,
  ],
  // 151: the count above the customer list once a phone number is typed. A
  // count-and-of line has no plural agreement to get wrong in either language.
  [/^Matching customers: (\d+) of (\d+)$/, (m) => `عدد العملاء المطابقين: ${m[1]} من ${m[2]}`],
  // 209: a bay that already holds a car, named in the refusal. A template
  // sentence never reaches the dictionary whole, so it gets a pattern.
  [/^That bay is holding (.+)\.$/, (m) => `الخليّة دي فيها ${m[1]}.`],
  // 209: the same thing in the bay list, where a taken bay is offered disabled
  // with the car in it. The bay's own name is translated inside the phrase.
  [/^(.+) - holding (.+)$/, (m) => `${translateText(m[1])} - فيها ${m[2]}`],
  // 148: the small line under a customer's name on the sales list.
  [/^Trade-in: (.+)$/, (m) => `استبدال: ${m[1]}`],
  // 147: an option in the cancel-a-sale list. An <option> holds one string, so
  // the money inside it needs a whole-line pattern, not a node of its own.
  [/^(.+?) - (.+?) - EGP ([\d,]+)$/, (m) => `${m[1]} - ${m[2]} - ${m[3]} ج.م`],
  // The car list on the sale form: "Abarth 500e 2023 - EGP 1,280,000 (Auto Hub New Cairo)".
  [/^(.+?) - EGP ([\d,]+) \((.+)\)$/, (m) => `${m[1]} - ${m[2]} ج.م (${translateText(m[3])})`],

  // A car's spec line on a card: "Sedan · 2025 · Silver · Auto Hub Cairo".
  [/^(.+?) \u00b7 (\d{4}) \u00b7 (.+?) \u00b7 (.+)$/,
    (m) => `${translateText(m[1])} \u00b7 ${m[2]} \u00b7 ${translateText(m[3])} \u00b7 ${translateText(m[4])}`],
  // "SUV · 299" in the body-type breakdown on a branch page.
  [/^(.+?) \u00b7 ([\d,]+)$/, (m) => `${translateText(m[1])} \u00b7 ${m[2]}`],
  // "Up to EGP 800,000" in the price filter.
  [/^Up to EGP ([\d,]+)$/, (m) => `حتى ${m[1]} ج.م`],
  // "3,023 cars in stock, page 1 of 126." on the browse page.
  [/^([\d,]+)\s+cars in stock, page (\d+) of (\d+)\.$/,
    (m) => `${m[1]} سيارة في المخزون، صفحة ${m[2]} من ${m[3]}.`],
  // A discount is a negative amount, and it used to fall through to English.
  // A discount reads like accounting: in parentheses, so the sign cannot drift
  // to the other end of the amount in a right-to-left line.
  [/^EGP\s+(-?[\d,]+)$/, (m) => (m[1].startsWith('-') ? `(${m[1].slice(1)} ج.م)` : `ج.م ${m[1]}`)],
  // "EGP 14,761 / month" in the instalment calculator.
  [/^EGP\s+([\d,]+)\s*\/\s*month$/, (m) => `${m[1]} ج.م في الشهر`],
  [/^(\d+)\s+cars match your filters\.$/, (m) => `${m[1]} سيارة تطابق البحث.`],
  [/^([\d,]+)\s+cars in stock$/, (m) => `${m[1]} سيارة في المخزون`],
  // "0 cars in stock." on the browse page when nothing matches: the line has
  // no page part, so it ends in a full stop and missed the rule above.
  [/^([\d,]+)\s+cars in stock\.$/, (m) => `${m[1]} سيارة في المخزون.`],
  [/^1 car in stock\.$/, () => 'سيارة واحدة في المخزون.'],
  // "0 results" under a list that has none.
  [/^([\d,]+)\s+results$/, (m) => `${m[1]} نتيجة`],
  // 251: the staff car list counts cars, not results, with its thousands separated.
  [/^([\d,]+)\s+cars$/, (m) => `${m[1]} عربية`],
  [/^1 car$/, () => 'عربية واحدة'],
  [/^1 result$/, () => 'نتيجة واحدة'],
  // 135: the two lines of the test-drive day view. Both carry a live value (the
  // date, the count), so the whole line gets a pattern: the count and the date
  // stay inside one string so the Arabic keeps them where they belong.
  [/^The drives of (.+?), earliest first$/, (m) => `تجارب القيادة يوم ${translateText(m[1])}، بالترتيب`],
  [/^(\d+) bookings? on (.+)$/, (m) => `${m[1]} حجز يوم ${translateText(m[2])}`],
  // 139/140: the deposit page's own lines. Each carries a value (a bank, a car
  // number, an amount), so each is one string with a pattern rather than a
  // dictionary entry, and the values keep their place in the Arabic.
  [/^InstaPay or any mobile wallet\.(?:\s+Bank: (.+?)\.)?\s+Put the car number (\d+) in the transfer note\.$/,
    (m) => `إنستاباي أو أي محفظة موبايل.${m[1] ? ` البنك: ${translateText(m[1])}.` : ''} اكتب رقم العربية ${m[2]} في ملاحظة التحويل.`],
  [/^(.+?) sent EGP ([\d,]+) for the (.+?)\.$/, (m) => `${m[1]} حوّل ${m[2]} ج.م لـ ${m[3]}.`],
  // "Reset the demo data (about 2 seconds)" - the button that says how long it takes.
  [/^Reset the demo data \(about (\d+) seconds?\)$/, (m) => `إعادة ضبط بيانات الديمو (حوالي ${m[1]} ثانية)`],
  [/^Reset the demo data \(takes a few seconds\)$/, () => 'إعادة ضبط بيانات الديمو (بتحتاج كام ثانية)'],
  [/^The last reset on this server took ([\d.]+) seconds?\.$/, (m) => `آخر إعادة ضبط على السيرفر ده خدت ${m[1]} ثانية.`],
  // 412: when the demo data was last put back, not only how long it took.
  [/^The demo data was last put back on (.+?)\.$/, (m) => `بيانات العرض آخر مرة اترجعت في ${translateText(m[1])}.`],
  [/^The demo data has not been put back since this database was made\.$/, () => 'بيانات العرض ما اترجعتش من ساعة ما الداتابيز دي اتعملت.'],
  // 416: the measured cold start, so the strip at the top of the page can be checked.
  [/^The first request after this server started took ([\d.]+) seconds?\.$/, (m) => `أول طلب بعد ما السيرفر قام خد ${m[1]} ثانية.`],
  [/^The first request after the server starts is timed, and the figure appears here afterwards\.$/, () => 'أول طلب بعد ما السيرفر يقوم بيتقاس، والرقم بيظهر هنا بعدها.'],
  [/^Page (\d+) of (\d+) · ([\d,]+) cars$/, (m) => `صفحة ${m[1]} من ${m[2]} · ${m[3]} سيارة`],
  [/^(\d+) cars$/, (m) => `${m[1]} سيارة`],
  [/^(\d+) tables$/, (m) => `${m[1]} جدول`],
  // The ratio under a step of the sales funnel: "110% of drives". The number is
  // the live one, so a dictionary entry cannot hold the line; the whole line is
  // one string so the number keeps its place at the start of the Arabic.
  [/^(\d+)% of the people who asked$/, (m) => `${m[1]}% من اللي سألوا`],
  [/^\u2014 of the people who asked$/, () => '\u2014 من اللي سألوا'],
  [/^VIN is already on car #(\d+), a (.+) (.+)$/, (m) => `الشاسيه ده موجود على العربية رقم ${m[1]}، ${m[2]} ${m[3]}`],
  [/^VIN is on line (\d+) of this file$/, (m) => `الشاسيه ده متكرر في الملف، في السطر ${m[1]}`],
  [
    /^That plate is already on car #(\d+), a (.+) (.+)\.$/,
    (m) => `النمرة دي متسجلة على العربية رقم ${m[1]}، ${m[2]} ${m[3]}.`,
  ],
  [/^(\d+) waiting$/, (m) => `${m[1]} مستنيين`],
  [/^(\d+) of their targets are met at the price here\.$/, (m) => `${m[1]} من الأسعار اللي طالبينها اتحققت بالسعر الحالي.`],
  [/^(\d+) sold yesterday$/, (m) => `${m[1]} اتباعوا امبارح`],
  [
    /^(\d+) bought without a test drive\.$/,
    (m) => (m[1] === '1' ? 'واحد اشترى من غير تجربة قيادة.' : m[1] === '2' ? 'اتنين اشتروا من غير تجربة قيادة.' : `${m[1]} اشتروا من غير تجربة قيادة.`),
  ],
  [/^AH-C-(\d{4})-(\d+)$/, (m) => `AH-C-${m[1]}-${m[2]}`],
  // 164: the gap between what the shop asked and what the customer paid, in
  // money and as a share. Both numbers are live, so each line is one pattern.
  [/^Sold EGP ([\d,]+) below the asking price of EGP ([\d,]+)$/,
    (m) => `اتبيع أقل من سعر الطلب بـ ${m[1]} ج.م (سعر الطلب ${m[2]} ج.م)`],
  [/^That is (\d+)% off the asking price$/, (m) => `يعني خصم ${m[1]}% من سعر الطلب`],
  [/^(\d+)% off$/, (m) => `خصم ${m[1]}%`],
  /* 503: the gap under a price is a figure someone reads, and on a phone it
     was breaking after the comma - ٣٠, then ٠٠٠ then ج.م. The spaces hold the
     amount to its unit and a word joiner keeps the thousands in one piece, so
     the line wraps between words and never inside the number. */
  /* A signed-out visitor on the catalogue was being told, in English, that a
     customer can save the search. */
  [/^Signed in as a customer you can save this search and be told in your account when a matching car drops in price\.$/,
    () => 'سجّل دخول كعميل وتحفظ البحث ده، ونبلّغك في حسابك أول ما تنزل عربية مطابقة للسعر.'],
  [/^Below asking price by EGP ([\d,]+)$/, (m) => `أقل من سعر الطلب بـ\u00A0${m[1].replace(/,/g, ',\u2060')}\u00A0ج.م`],
  // 171: the line a write leaves when the handler had nothing to say about it.
  [/^Edited (\/.*)$/, (m) => `عدّل ${m[1]}`],
  // "Reports · Auto Hub" and other page titles (the entity form is what the
  // templates emit, the character form is what a browser hands back).
  [/^(.*?)\s*(?:·|&middot;)\s*Auto Hub$/, (m) => `${translateText(m[1])} · أوتو هب`],
  // "Contract no. AH-C-2026-0001" and other document headers.
  [/^Contract no\.\s*(.+)$/, (m) => `رقم العقد ${m[1]}`],
  [/^Invoice no\.\s*(.+)$/, (m) => `رقم الفاتورة ${m[1]}`],
  [/^Date\s+(.+)$/, (m) => `التاريخ ${translateText(m[1])}`],

  // Dates as the app formats them: "Wed, 9 Dec 2026, 9:00 am" and "2 Dec 2026".
  [
    /^([A-Z][a-z]{2}), (\d{1,2}) ([A-Z][a-z]{2,3}) (\d{4}),\s(\d{1,2}):(\d{2}) (am|pm)$/,
    (m) => `${WEEKDAYS[m[1]] || m[1]}، ${m[2]} ${MONTHS[m[3]] || m[3]} ${m[4]}،\u00A0${m[5]}:${m[6]}\u00A0${m[7] === 'am' ? 'ص' : 'م'}`,
  ],
  [/^(\d{1,2}) ([A-Za-z]{3,4}) (\d{4})$/, (m) => `${m[1]} ${monthName(m[2]) || m[2]} ${m[3]}`],
  [/^([A-Za-z]{3,4}) (\d{4})$/, (m) => `${monthName(m[1]) || m[1]} ${m[2]}`],
  [/^([A-Za-z]{3,4}) (\d{1,2}), (\d{4})$/, (m) => `${monthName(m[1]) || m[1]} ${m[2]}، ${m[3]}`],
  [/^expected (.+)$/, (m) => `متوقع ${translateText(m[1])}`],
  [/^(\d+)\s+jobs?$/, (m) => `${m[1]} عمل`],
  [/^(\d+)\s+completed jobs?$/, (m) => `${m[1]} عمل مكتمل`],
  [/^(\d+)\s+bookings?$/, (m) => `${m[1]} حجز`],
  [/^(\d+)\s+entr(y|ies)$/, (m) => `${m[1]} سجل`],
  [/^(\d+)\s+lines?$/, (m) => `${m[1]} سطر`],
  [/^(\d+)\s+completed$/, (m) => `${m[1]} مكتمل`],
  [/^(\d+)\s+cars? on the books$/, (m) => `${m[1]} سيارة مسجلة`],
  [/^(\d+) of (\d+) ended in a sale$/, (m) => `${m[1]} من ${m[2]} انتهت ببيع`],
  [/^Expires in (\d+) days?$/, (m) => `ينتهي خلال ${m[1]} يوم`],
  [/^Expiring in (\d+) days?$/, (m) => `قارب على الانتهاء خلال ${m[1]} يوم`],
  [/^Expired (\d+) days? ago$/, (m) => `منتهي من ${m[1]} يوم`],
  [/^(\d+)\s+cars? (?:are|is) reserved but not sold\. Follow up before the customer walks\.$/,
    (m) => `${m[1]} سيارة محجوزة ولم تُبَع. تابع قبل ما العميل يمشي.`],
  [/^(\d+)\s+car has an expired insurance policy or licence\.$/, (m) => `${m[1]} سيارة تأمينها أو ترخيصها منتهي.`],
  [/^(\d+)\s+cars have an expired insurance policy or licence\.$/, (m) => `${m[1]} سيارة تأمينها أو ترخيصها منتهي.`],
  [/^(\d+)\s+test drives? and (\d+)\s+service jobs? this month\.$/,
    (m) => `${m[1]} تجربة قيادة و${m[2]} عمل صيانة هذا الشهر.`],

  // Active filter chips: "Brand: Toyota", "Body: SUV".
  [/^(Brand|Model|Body type|Body|Fuel|Gearbox|Branch|Year|Price|Status|Colour|Color|Sort by|Search): (.+)$/,
    (m) => `${EXACT[m[1]] || m[1]}: ${translateText(m[2])}`],
  [/^Show photo (\d+)$/, (m) => `اعرض الصورة ${m[1]}`],
  // Engine size and power.
  [/^(\d[\d,]*)\s*cc$/, (m) => `${m[1]} سي سي`],
  [/^(\d[\d,]*)\s*hp$/, (m) => `${m[1]} حصان`],
  // "stock AH-0018" in a car's spec line. The rest of the line ("· bought ...") is
  // translated too: this rule used to swallow it and leave it in English.
  [/^stock (.+)$/, (m) => `رقم المخزون ${translateText(m[1])}`],
  // Branch names, only the five real ones, so a sentence that merely starts with
  // "Auto Hub" is left to the whole-string rules above.
  [/^Auto Hub (Alexandria|Cairo|Giza|New Cairo|6th of October)$/, (m) => `أوتو هب ${EXACT[m[1]]}`],

  // Last resort for the lines the templates build from parts: translate each part
  // and keep the separator. Only reached when no whole-string rule matched.
  [/^(.+?) \u00b7 (.+?) \u00b7 (.+?) \u00b7 (.+)$/,
    (m) => [m[1], m[2], m[3], m[4]].map(translateText).join(' \u00b7 ')],
  [/^(.+?) \u00b7 (.+)$/, (m) => `${translateText(m[1])} \u00b7 ${translateText(m[2])}`],
  // The drawn gallery captions: "Chery Tiggo 7 - front".
  // "0 cars saved. Compare up to three side by side."
  [/^(\d+) cars saved\. Compare up to three side by side\.$/,
    (m) => `${m[1]} عربية محفوظة. تقدر تقارن لحد تلاتة جنب بعض.`],
  // "Hello, Ahmed" on the account page.
  [/^Hello, (.+)$/, (m) => `أهلاً ${m[1]}`],
  // "bought Sat, 7 Nov 2026, 1:00 pm" in the garage list.
  [/^\s*bought\s+(.+?)\s*$/, (m) => `تم الشراء ${translateText(m[1])}`],
  // "Sat, 7 Nov 2026, 1:00 pm" - the app's own date format.
  [/^\s*(\w{3}), (\d{1,2}) (\w{3,4}) (\d{4}),\s(\d{1,2}):(\d{2}) (am|pm)\s*$/,
    (m) => `${WEEKDAYS[m[1]] || m[1]} ${m[2]} ${MONTHS[m[3]] || m[3]} ${m[4]}،\u00A0${m[5]}:${m[6]}\u00A0${m[7] === 'am' ? 'ص' : 'م'}`],
  [/^(.+?) - (front|side|rear|interior|engine|chassis)$/,
    (m) => `${m[1]} - ${{ front: 'أمامي', side: 'جانبي', rear: 'خلفي', interior: 'داخلي', engine: 'المحرك', chassis: 'الشاسيه' }[m[2]]}`],
  // 202: the reminder under a car in the customer's own garage. The figure is a
  // quantity a person reads, so it takes Arabic digits like every other count.
  [/^Service due - last visit (\d+) days ago$/, (m) => `الصيانة مستحقة - آخر زيارة من ${arNum(m[1])} يوم`],
  [/^Service due - ([\d,]+) km since the last visit$/, (m) => `الصيانة مستحقة - ${arNum(m[1])} كم من آخر زيارة`],
];

/** The templates write &middot; and &amp; in the HTML; look the string up as text. */
/**
 * v3 vocabulary: analytics, saved searches, price-drop alerts and the demo
 * reset - the screens added after the first two passes.
 */
Object.assign(EXACT, {
  // Accessibility and shell
  'Skip to content': 'انتقل إلى المحتوى',
  'Please log in to continue.': 'سجّل الدخول للمتابعة.',
  'You need an account to do that.': 'تحتاج إلى حساب للقيام بذلك.',

  // Analytics
  Analytics: 'التحليلات',
  'What customers looked at': 'ما شاهده العملاء',
  'Views in the last 7 days': 'المشاهدات في آخر 7 أيام',
  'Views all time': 'إجمالي المشاهدات',
  'Busiest day': 'أكثر يوم نشاطاً',
  'Views over the last seven days': 'المشاهدات خلال آخر سبعة أيام',
  'One bar per day, today on the right. Each bar counts the car pages opened that day.':
    'عمود لكل يوم، واليوم على اليمين. كل عمود يحسب صفحات السيارات التي فُتحت في ذلك اليوم.',
  'Most-viewed cars': 'أكثر السيارات مشاهدة',
  'Most-viewed models': 'أكثر الموديلات مشاهدة',
  'Last view': 'آخر مشاهدة',
  Views: 'مشاهدات',
  'No car page has been opened yet.': 'لم تُفتح أي صفحة سيارة بعد.',
  'No views yet.': 'لا توجد مشاهدات بعد.',
  'Views are recorded on the server when a customer opens a car page. Staff previews are not counted.':
    'تُسجَّل المشاهدات على الخادم عند فتح العميل لصفحة السيارة، ولا تُحسب معاينات الموظفين.',
  /* 464: the same sentence beside the stock list, where the number sits next to
     each car rather than at the top of the analytics page. */
  "Views counts the times a customer opened this car's page, recorded on the server. Staff previews are not counted, so a car nobody has opened reads 0.":
    'المشاهدات هي عدد مرات فتح العميل لصفحة السيارة، وتُسجَّل على الخادم. لا تُحسب معاينات الموظفين، والسيارة التي لم يفتحها أحد تظهر بصفر.',

  // Demo data
  'Demo data': 'بيانات العرض',
  'Start the presentation from a clean state': 'ابدأ العرض من حالة نظيفة',
  'Put the demo data back': 'إرجاع بيانات العرض',
  'Reset the demo data': 'إعادة تعيين بيانات العرض',
  'The site starts with a fixed set of demo data: five branches, seven staff accounts, six customers, a stock of cars with photographs, sales, test drives, service records and saved alerts. The dates are relative to today, so the demo never looks stale.':
    'الموقع يبدأ بمجموعة ثابتة من بيانات العرض: خمسة فروع، سبعة حسابات موظفين، ستة عملاء، ومخزون سيارات بصور ومبيعات وتجارب قيادة وسجلات صيانة وتنبيهات محفوظة. التواريخ محسوبة من تاريخ اليوم، فلا يبدو العرض قديماً.',
  'This deletes every record in the database and writes the demo data again, exactly as a fresh install has it. Anything typed in while demonstrating - a test drive, a purchase request, a new car - is removed. Use it right before a presentation so the site starts clean.':
    'هذا يحذف كل سجل في قاعدة البيانات ويكتب بيانات العرض من جديد، كما تكون في تثبيت جديد تماماً. أي شيء أُدخل أثناء العرض - تجربة قيادة، طلب شراء، سيارة جديدة - يُحذف. استخدمه قبل العرض مباشرة ليبدأ الموقع نظيفاً.',
  'The same thing from a terminal:': 'الشيء نفسه من الطرفية:',
  'Demo data restored. Every screen starts clean again.': 'تمت استعادة بيانات العرض. كل شاشة تبدأ نظيفة من جديد.',
  'Recorded views': 'المشاهدات المسجلة',
  Cars: 'السيارات',
  Customers: 'العملاء',
  Sales: 'المبيعات',

  // Saved searches and price drops
  'Save this search': 'احفظ هذا البحث',
  'Name this search (optional)': 'اسم البحث (اختياري)',
  'Share link': 'لينك المشاركة',
  // 124, 125 and 126: the photo manager.
  Earlier: 'بدري',
  Later: 'بعدين',
  'Make main': 'خليها الرئيسية',
  'Main photo': 'الصورة الرئيسية',
  'Main photo changed.': 'الصورة الرئيسية اتغيرت.',
  'Photo order saved.': 'ترتيب الصور اتحفظ.',
  'Photo moved.': 'الصورة اتنقلت.',
  'That photo cannot move any further.': 'الصورة دي مش ممكن تتحرك أكتر من كده.',
  'Photo uploaded.': 'الصورة اترفعت.',
  'That image is larger than 6 MB. Use a smaller one.': 'الصورة دي أكبر من 6 ميجا. استخدم صورة أصغر.',
  'Only JPG, PNG and WebP images are accepted.': 'بنقبل صور JPG أو PNG أو WebP بس.',
  'Choose an image file to upload.': 'اختار صورة ترفعها.',
  'JPG, PNG or WebP, up to 6 MB.': 'JPG أو PNG أو WebP، لحد 6 ميجا.',
  'Pick a time inside the branch hours.': 'اختار وقت جوه مواعيد الفرع.',
  'The next one is tomorrow,': 'اللي بعده بكرة،',
  'Show that day': 'اعرض اليوم ده',
  'Nothing booked for this day.': 'مفيش حجوزات في اليوم ده.',

  'That upload is too large': 'الملف اللي بترفعه كبير أوي',
  'Photos can be up to 6 MB. Try a smaller picture.': 'الصور لحد 6 ميجا. جرب صورة أصغر.',
  'New share link': 'لينك مشاركة جديد',
  Copy: 'نسخ',
  'See my searches': 'شوف بحوثي',
  'Set at least one filter first, then save the search.': 'اختار فلتر واحد على الأقل الأول، وبعدها احفظ البحث.',
  // 123: the names a filter goes by when the page offers to drop it.
  'the search': 'البحث',
  'the brand': 'الماركة',
  'the model': 'الموديل',
  'the body type': 'نوع العربية',
  'the fuel': 'الوقود',
  'the gearbox': 'ناقل الحركة',
  'the colour': 'اللون',
  'the branch': 'الفرع',
  'the earliest year': 'أقدم سنة',
  'the latest year': 'أحدث سنة',
  'the mileage limit': 'حد العداد',
  'the price limit': 'حد السعر',
  'the lowest price': 'أقل سعر',
  'The share link is ready below. Anyone who opens it sees the same search, without seeing your account.':
    'لينك المشاركة جاهز تحت. أي حد يفتحه هيشوف نفس البحث، من غير ما يشوف حسابك.',
  'That search is no longer watched.': 'البحث ده مبقالوش متابعة.',
  'That search was not found.': 'البحث ده مش موجود.',
  'We will tell you in your account when a matching car drops in price.': 'هنقولك في حسابك لما عربية مطابقة ينزل سعرها.',
  'Saved searches': 'أبحاث محفوظة',
  'Name it (optional)': 'اسم اختياري',
  'Stop watching': 'إيقاف المتابعة',
  'We keep these filters and show a price drop in your account.':
    'نحفظ هذه الفلاتر ونعرض لك انخفاض السعر في حسابك.',
  'Create an account and we will show you, in your account, when a matching car drops in price.':
    'أنشئ حساباً وسنعرض لك في حسابك عندما ينخفض سعر سيارة مطابقة.',
  'Log in to save it': 'سجّل الدخول لحفظه',
  'No price drop yet. We check every time a price is changed.':
    'لا يوجد انخفاض سعر بعد. نتحقق في كل مرة يتغير فيها السعر.',
  // Printable documents: invoice, contract, tax invoice
  Parties: 'الأطراف',
  Vehicle: 'السيارة',
  Terms: 'الشروط',
  'Make and model': 'الماركة والموديل',
  'Model year': 'سنة الموديل',
  Colour: 'اللون',
  'Stock number': 'رقم المخزون',
  'List price': 'سعر القائمة',
  'Agreed price': 'السعر المتفق عليه',
  'Payment method': 'طريقة الدفع',
  Description: 'البيان',
  Qty: 'الكمية',
  // Column headings on the purchasing and customer-payments tables. They were
  // the last Latin words left in a table header, so a phone card and a printed
  // sheet both read half English.
  'Unit cost': 'تكلفة الوحدة',
  'Line total': 'إجمالي البند',
  Remaining: 'الباقي',
  Amount: 'القيمة',
  'Unit price (excl. VAT)': 'سعر الوحدة (بدون ضريبة)',
  'Billed to': 'فاتورة إلى',
  'Issued by': 'صادرة من',
  'Sales contract': 'عقد بيع',
  'Tax invoice': 'فاتورة ضريبية',
  Invoice: 'فاتورة',
  'Total due': 'الإجمالي المستحق',
  'Thank you for choosing Auto Hub. Keep this invoice with your contract.':
    'شكراً لاختيارك أوتو هب. احتفظ بهذه الفاتورة مع العقد.',
});


function decodeEntities(text) {
  return text
    .replace(/&middot;/g, '\u00b7')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function translateText(text) {
  const decoded = decodeEntities(text);
  const trimmed = decoded.trim();
  if (!trimmed) return text;
  const lead = decoded.slice(0, decoded.indexOf(trimmed));
  const tail = decoded.slice(decoded.indexOf(trimmed) + trimmed.length);

  let result = EXACT[trimmed];
  if (!result) {
    for (const [pattern, build] of PATTERNS) {
      const match = pattern.exec(trimmed);
      if (match) {
        // A pattern that cannot say the whole line (it returns nothing) hands
        // the line to the next one instead of ending the search.
        const built = build(match);
        if (built) {
          result = built;
          break;
        }
      }
    }
  }
  // No word-by-word fallback on purpose: it turned "Auto Hub New Cairo" into
  // half Arabic and left sentences like "4 سيارات are reserved". A string is
  // either translated as a whole or left exactly as written.
  if (!result && /\.\s+\S/.test(trimmed)) {
    // Two messages joined into one line ("Brand is required. Price must be a
    // whole number."): translate each sentence, and only use the result when
    // every sentence translated, so a half-Arabic line is never produced.
    const parts = trimmed.split(/(?<=\.)\s+/);
    const done = parts.map((part) => translateText(part));
    if (done.every((part, index) => part !== parts[index])) result = done.join(' ');
  }
  if (!result) {
    // Nothing to translate, but a lone count in a table cell is still a number a
    // reader sees, and Arabic writes it in its own digits.
    const converted = arabicDigits(trimmed);
    return converted === trimmed ? text : `${lead}${converted}${tail}`;
  }
  return `${lead}${arabicDigits(result)}${tail}`;
}

/** Translate a finished HTML page. Script and style blocks are left untouched. */
function translatePage(html) {
  return html
    .split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>)/i)
    .map((chunk, index) => {
      if (index % 2 === 1) return chunk;
      return chunk
        // data-confirm carries the question a dialog will show, and content
        // carries the card a shared link shows, so both are text a person
        // reads even though they never sit between two tags.
        /* data-label is the heading a table cell shows once the table becomes a
           card on a phone; it was left in English while the header row above it
           read in Arabic. */
        .replace(/(title|placeholder|aria-label|alt|data-confirm|content|data-label)="([^"]*)"/g, (whole, attr, value) =>
          `${attr}="${translateText(value)}"`)
        .replace(/>([^<>]+)</g, (whole, text) => `>${translateText(text)}<`);
    })
    .join('');
}


/* ---- Arabic for the 25 additions (requests, chat, deposits, owner, branches) ---- */
Object.assign(EXACT, {
  "(empty)": "(فارغ)",
  "1 receipt waiting to be checked.": "إيصال واحد في انتظار المراجعة.",
  "2 years": "سنتان",
  "3 years": "3 سنوات",
  "4 years": "4 سنوات",
  "5 years": "5 سنوات",
  "6 years": "6 سنوات",
  "7 years": "7 سنوات",
  "A Google Play developer account ($25 once) and an Apple Developer account ($99 a year) to publish a native build in the stores.": "حساب مطوّر على Google Play (25 دولار مرة واحدة) وحساب مطوّر على Apple (99 دولار سنوياً) لنشر نسخة أصلية في المتاجر.",
  "A Meta Business account, a phone number verified for WhatsApp Business, the Cloud API access token, and approval for the message templates you send.": "حساب Meta Business، ورقم هاتف موثّق لواتساب بزنس، ومفتاح وصول Cloud API، وموافقة على قوالب الرسائل التي ترسلها.",
  "A provider such as DocuSign, Adobe Acrobat Sign or a local Egyptian certificate authority, with a paid plan.": "مزوّد مثل DocuSign أو Adobe Acrobat Sign أو جهة تصديق مصرية، باشتراك مدفوع.",
  "Accept deposit transfers (1 = on, 0 = off)": "استقبال تحويلات العربون (1 = مفعّل، 0 = متوقف)",
  "Alerts, imports, trade-ins and finance applications in one desk.": "التنبيهات وطلبات الاستيراد والاستبدال وطلبات التقسيط في شاشة واحدة.",
  "All 597 cars here": "كل الـ597 سيارة هنا",
  "Answered": "تم الرد",
  "Anything else we should know?": "أي تفاصيل أخرى؟",
  "Apply for instalments": "تقديم طلب تقسيط",
  "Ask about a price, an instalment, a branch, a test drive or a trade-in. An Arabic or English question both work.": "اسأل عن سعر أو قسط أو فرع أو تجربة قيادة أو استبدال. السؤال بالعربي أو الإنجليزي كلاهما يعمل.",
  "Ask for a model we do not stock in Egypt. A buyer will come back with a price and a delivery date.": "اطلب موديل غير متوفر في مصر، ومسؤول المشتريات يعود إليك بالسعر ومدة التسليم.",
  "Ask on WhatsApp": "اسأل على واتساب",
  "Auto Hub Alexandria showroom": "معرض أوتو هب الإسكندرية",
  "Auto Hub Cairo showroom": "معرض أوتو هب القاهرة",
  "Auto Hub Giza showroom": "معرض أوتو هب الجيزة",
  "Auto Hub New Cairo showroom": "معرض أوتو هب القاهرة الجديدة",
  "Auto Hub 6th of October showroom": "معرض أوتو هب ٦ أكتوبر",
  "Auto Hub: your test drive is confirmed for Saturday 11:30 am at the Cairo branch.": "أوتو هب: تم تأكيد تجربة القيادة يوم السبت 11:30 صباحاً في فرع القاهرة.",
  "Awaiting review": "في انتظار المراجعة",
  "Bank name shown with the transfer instructions": "اسم البنك الذي يظهر مع تعليمات التحويل",
  "Booking confirmations and reminders are written to the message outbox and stay there, marked Not connected, until a business account exists.": "تأكيدات الحجز والتذكيرات تُكتب في صندوق الرسائل وتبقى هناك بحالة «غير متصل» حتى يتم ربط حساب واتساب بزنس.",
  "Branch page": "صفحة الفرع",
  "Budget (EGP)": "الميزانية (جنيه)",
  "Car showroom management system · Assignment 2 · team Automatrix": "نظام إدارة معرض سيارات · التكليف الثاني · فريق أوتوماتريكس",
  "Certified electronic signature": "توقيع إلكتروني معتمد",
  "Chat inbox": "صندوق المحادثات",
  "Chat with the showroom": "تحدث مع المعرض",
  "Closed": "مغلق",
  "Colour, gearbox, options, delivery city": "اللون، ناقل الحركة، الإضافات، مدينة التسليم",
  "Company or self-employed": "شركة أو عمل حر",
  "Compare this car": "قارن هذه السيارة",
  "Compare": "قارن",
  "Create your account": "أنشئ حسابك",
  "One account to book test drives, buy a car and follow every service visit.":
    "حساب واحد لحجز تجربة قيادة، وشراء عربية، ومتابعة كل زيارة صيانة.",
  "Book a test drive in a few clicks": "احجز تجربة قيادة في خطوات قليلة",
  "Buy online and download your contract and invoice": "اشتري أونلاين ونزّل العقد والفاتورة",
  "Keep the service history of your car in one place": "تاريخ صيانة عربيتك في مكان واحد",
  "Confirm password": "تأكيد كلمة المرور",
  "Already registered?": "عندك حساب بالفعل؟",
  "Save this car": "احفظ هذه السيارة",
  "Saved to your cars": "محفوظة في سياراتك",
  "Load more cars": "عرض المزيد من السيارات",
  "Loading...": "جارٍ التحميل...",
  "Auto Hub - buy, test drive and service cars across our branches.":
    "أوتو هب - اشتري وجرّب وصيّن عربيتك في فروعنا.",
  "Auto Hub - car showroom": "أوتو هب - معرض سيارات",
  "The server just woke up, so this page may have taken a moment. Everything is quick from here.":
    "السيرفر كان لسه صاحي، فالصفحة دي يمكن خدت لحظة. اللي بعدها سريع على طول.",
  "Demo build: every car, price and name here is sample data.":
    "نسخة تجريبية: كل عربية وسعر واسم هنا بيانات وهمية.",
  "The first reset on this server times itself, and the figure appears here afterwards.":
    "أول إعادة ضبط على السيرفر ده بتقيس نفسها، والرقم بيظهر هنا بعدها.",
  "Resetting…": "بيتم الضبط…",
  "See what to click": "شوف تضغط إيه",
  "This is the showroom at a glance. To buy a car, book a test drive or open the staff console, sign in.":
    "ده المعرض في نظرة سريعة. عشان تشتري عربية أو تحجز تجربة قيادة أو تفتح كونسول الموظفين، سجّل الدخول.",
  "Everything on this page is read-only. Nothing you press here can change the showroom.":
    "كل حاجة في الصفحة دي للقراءة فقط. مفيش زرار هنا بيغيّر حاجة في المعرض.",
  "Sign in": "تسجيل الدخول",
  "Your account": "حسابك",
  "Enter as a guest": "ادخل كضيف",
  "Look around without an account: a read-only dashboard, nothing to change.":
    "اتفرّج من غير حساب: لوحة للقراءة بس، مفيش حاجة تتغير.",
  "The showroom at a glance": "المعرض في نظرة",
  "Live numbers from the demo showroom, refreshed on every visit.":
    "أرقام حقيقية من معرض الديمو، بتتحدث مع كل زيارة.",
  "Guest mode": "وضع الضيف",
  "Leave guest mode": "اخرج من وضع الضيف",
  "Read-only view": "عرض للقراءة فقط",
  "Cars on sale": "سيارات معروضة",
  "Branches": "الفروع",
  "Arrived this month": "وصلت الشهر ده",
  "Average price": "متوسط السعر",
  "Newest arrivals": "أحدث ما وصل",
  "Where the cars are": "العربيات فين",
  "Nothing on this page is a form that writes: the numbers come from the same tables the console reads.":
    "مفيش في الصفحة دي أي فورم بيكتب: الأرقام جاية من نفس الجداول اللي الكونسول بيقرا منها.",
  "You are browsing as a guest. Nothing here can be changed.":
    "إنت بتتفرج كضيف. مفيش حاجة هنا بتتغير.",
  "Guest mode is off.": "وضع الضيف اتقفل.",
  "Five-minute tour": "جولة الخمس دقايق",
  "Five minutes, five clicks": "خمس دقايق، خمس ضغطات",
  "Five minutes in Auto Hub": "خمس دقايق في أوتو هب",
  "Nothing to install and nothing to sign up for. These five clicks show what the demo does, in the order a buyer would meet it.":
    "مفيش حاجة تتنزّل ومفيش تسجيل. الخمس ضغطات دول بيورّوك الديمو بيعمل إيه، بالترتيب اللي المشتري بيقابله بيه.",
  "Browse the catalogue": "اتفرّج على الكتالوج",
  "Filter by brand, body type and price. The count and the order change as you go.":
    "فلتر بالماركة ونوع العربية والسعر. العدد والترتيب بيتغيروا وإنت بتفلتر.",
  "Open the catalogue": "افتح الكتالوج",
  "Open one car": "افتح عربية واحدة",
  "Photos, the full specification, a monthly instalment and a test-drive form on one page.":
    "صور، والمواصفات كاملة، والقسط الشهري، وفورم تجربة القيادة في صفحة واحدة.",
  "Open a car": "افتح عربية",
  "Save it and compare": "احفظها وقارن",
  "Signed in as the demo customer, the heart keeps a car and three saved cars compare side by side.":
    "وإنت داخل بحساب العميل التجريبي، القلب بيحفظ العربية، وتلات عربيات محفوظة بتتقارن جنب بعض.",
  "Sign in as the customer": "ادخل بحساب العميل",
  "Buy it and take the papers": "اشتريها وخد الورق",
  "A purchase produces a contract and an invoice, in Arabic when the page is in Arabic.":
    "الشراء بيطلّع عقد وفاتورة، بالعربي لما الصفحة تكون بالعربي.",
  "Look from the staff side": "شوفها من ناحية الموظفين",
  "Stock ageing, sales, payments and the audit log, all behind one sign-in.":
    "أعمار المخزون، والمبيعات، والمدفوعات، وسجل التدقيق، كلهم ورا تسجيل دخول واحد.",
  "Sign in as a sales employee": "ادخل بحساب موظف مبيعات",
  "Sample data, published passwords": "بيانات تجريبية وكلمات سر منشورة",
  "Every car, price and name on this site is sample data. The demo accounts are printed here on purpose:":
    "كل عربية وسعر واسم على الموقع ده بيانات تجريبية. وحسابات الديمو مكتوبة هنا بالقصد:",
  "Something went wrong": "حصلت مشكلة",
  "The page did not finish loading. The error was written to the server log, so nothing you did is lost.":
    "الصفحة مكمّلتش تحميل. الخطأ اتكتب في سجل السيرفر، فمفيش حاجة عملتها ضاعت.",
  "Search the showroom": "ابحث في المعرض",
  "Try this page again": "جرّب الصفحة دي تاني",
  "You asked for": "إنت طلبت",
  "Page not found": "الصفحة غير موجودة",
  "That page does not exist. It may have been moved or removed.":
    "الصفحة دي مش موجودة. يمكن تكون اتغير مكانها أو اتشالت.",
  "Back to Auto Hub": "رجوع إلى أوتو هب",
  "Chery, Tiggo, SUV, Alexandria": "شيري، تيجو، إس يو في، الإسكندرية",
  "Your cars, bookings and documents in one place.": "سياراتك وحجوزاتك ومستنداتك في مكان واحد.",
  "My garage": "جراجي",
  "Back to my account": "رجوع إلى حسابي",
  "Open test drives": "تجارب القيادة المفتوحة",
  "Open services": "الصيانات المفتوحة",
  "Service appointments": "مواعيد الصيانة",
  "Everything you have asked the showroom for, and where each one stands.":
    "كل اللي طلبته من المعرض، وكل طلب واصل لإيه.",
  "My requests": "طلباتي",
  "No import requests": "مفيش طلبات استيراد",
  "No valuations yet": "مفيش تقييمات لسه",
  "No stock alerts": "مفيش تنبيهات وصول",
  "No price alerts": "مفيش تنبيهات أسعار",
  "No applications": "مفيش طلبات تقسيط",
  "No transfers": "مفيش تحويلات",
  "Ask for a model we do not stock.": "اطلب موديل مش عندنا.",
  "Open a car and ask us to watch its price.": "افتح أي عربية واطلب مننا نتابع سعرها.",
  "Ask us to call you when a model arrives.": "اطلب مننا نكلمك لما الموديل يوصل.",
  "Value your current car in a minute.": "قيّم عربيتك الحالية في دقيقة.",
  "Apply for instalments from any car page.": "اطلب تقسيط من أي صفحة عربية.",
  "Choose at least two cars to compare.": "اختار عربيتين على الأقل للمقارنة.",
  "Pay a deposit from a car page when you are ready.": "ادفع مقدم من صفحة العربية لما تكون جاهز.",
  'No saved cars yet. Open any car and press "Save this car" to keep it here.':
    "مفيش عربيات محفوظة لسه. افتح أي عربية واضغط \"احفظ هذه السيارة\" تفضل هنا.",
  "No connection": "مفيش اتصال",
  "Try again": "جرّب تاني",
  "Offline": "بدون اتصال",
  "Auto Hub could not reach the showroom. The cars you already opened are still here; check your connection and try again.":
    "أوتو هب مش قادر يوصل للمعرض. العربيات اللي فتحتها لسه موجودة؛ اتأكد من الاتصال وجرّب تاني.",
  "Condition": "الحالة",
  "Confirm": "تأكيد",
  "Confirmation and reminder messages, and their real delivery state.": "رسائل التأكيد والتذكير، وحالة الإرسال الحقيقية لها.",
  "Connections": "الربط بالخدمات",
  "Contracts are printed and signed in person. Nothing in the system pretends to be a certified signature.": "العقود تُطبع وتُوقّع يدوياً. لا شيء في النظام يدّعي أنه توقيع إلكتروني معتمد.",
  "Created": "تاريخ الإنشاء",
  "Customer requests": "طلبات العملاء",
  "Customers transfer to 01223291624 and upload the receipt; staff confirm each one by hand.": "العميل يحوّل على 01223291624 ويرفع صورة الإيصال، والموظف يراجع كل إيصال بيده.",
  // 481: the aged-and-marked-down card on the stock ageing page.
  'Aged and marked down': 'عربيات قديمة ونزل سعرها',
  'Cars that have stood more than sixty days and whose last price change was a cut. The oldest are first, because waiting has already cost the most there.':
    'عربيات قعدت أكتر من ستين يوم وآخر تغيير في سعرها كان تخفيض. الأقدم الأول، لأن الانتظار كلّف أكتر فيها.',
  Was: 'كان',
  Now: 'بقى',
  Cut: 'التخفيض',
  Changed: 'اتغير',
  'No car over sixty days has been marked down.': 'مفيش عربية فوق الستين يوم اتخفض سعرها.',
  // 491: the security page. The header explanations are data in
  // src/security-headers.js, so each sentence is translated here by its text.
  Security: 'الأمان',
  'What the browser is told, and what is missing': 'اللي بيتبعت للمتصفح، واللي ناقص',
  'Headers sent on every page': 'هيدرات بتتبعت مع كل صفحة',
  'The request handler reads this list and sends it, and a test reads a real page back and fails if any of these is missing or different.':
    'السيرفر بيقرأ القايمة دي ويبعتها، وفيه اختبار بيقرأ صفحة حقيقية ويفشل لو أي واحد منها ناقص أو مختلف.',
  Header: 'الهيدر',
  Value: 'القيمة',
  'What it stops': 'بيمنع إيه',
  'Headers this app does not send': 'هيدرات التطبيق مش بيبعتها',
  'Each with the reason it is missing, so the gap is written down instead of found later.':
    'كل واحد مع سبب غيابه، عشان النقص يبقى مكتوب بدل ما حد يكتشفه بعدين.',
  'Why it is not there': 'ليه مش موجود',
  'Two-factor sign-in': 'الدخول بخطوتين',
  'Not built. The switch below is off and does nothing: it is here so the gap is visible to whoever picks this up, not hidden behind a promise.':
    'مش مبني. المفتاح اللي تحت مقفول ومش بيعمل حاجة: موجود عشان النقص يبان لأي حد يكمّل، مش مستخبي ورا وعد.',
  'Ask for a code after the password': 'اطلب كود بعد كلمة السر',
  'Off - not built yet': 'مقفول - لسه مش مبني',
  'What it would take: a secret per person stored with the account, a code checked on every sign-in, and a way to lose the phone without losing the account. It is also off on purpose here: the demo signs people in with one press, and a second factor in front of a one-press login would be a lock on a door with no wall.':
    'اللي محتاجه: سر لكل شخص متخزن مع الحساب، وكود بيتأكد كل دخول، وطريقة تخسر بيها الموبايل من غير ما تخسر الحساب. وهو مقفول هنا بقصد كمان: الديمو بيدخّل الناس بضغطة واحدة، وطبقة تانية قدام دخول بضغطة تبقى قفل على باب من غير حيطة.',
  'Stops a browser guessing that a file is a script when the server said it was text or an image.':
    'بيمنع المتصفح يخمّن إن الملف سكريبت والسيرفر قال إنه نص أو صورة.',
  'Stops another site putting this one in a frame and dressing it up as its own page.':
    'بيمنع موقع تاني يحط الصفحة دي في إطار ويقدّمها كأنها صفحته.',
  'Every page carries inline style and script blocks, so a policy needs a nonce threaded through the templates first. Adding one now would break the pages it is meant to protect.':
    'كل صفحة فيها ستايل وسكريبت جوّاها، فالسياسة محتاجة nonce يعدي على كل القوالب الأول. إضافتها دلوقتي هتكسر الصفحات اللي المفروض تحميها.',
  'Set by the host on the https service, not by the app. The app has no way to know whether it is being served over https.':
    'بيتحط من الاستضافة على خدمة https، مش من التطبيق. والتطبيق مش عارف إذا كان بيتقدّم على https ولا لأ.',
  'Nothing here links out with a token in the address, but a no-referrer policy is still missing.':
    'مفيش حاجة هنا بتطلع لينك فيه توكن في العنوان، بس سياسة منع الـ referrer لسه ناقصة.',
  'No page asks for the camera or the microphone, so the header is missing rather than wrong.':
    'مفيش صفحة بتطلب الكاميرا أو المايك، فالهيدر ناقص مش غلط.',
  // 498: the status page.
  Status: 'الحالة',
  "The app's own health, read from the app": 'صحة التطبيق، من التطبيق نفسه',
  'The app right now': 'التطبيق دلوقتي',
  Database: 'قاعدة البيانات',
  'Up for': 'شغال من',
  Node: 'نود',
  'Memory in use': 'الذاكرة المستخدمة',
  'Last backup': 'آخر نسخة احتياطية',
  'What is in the tables': 'اللي في الجداول',
  'Cars on the floor': 'عربيات في المعرض',
  'Sales recorded': 'بيوع متسجلة',
  Customers: 'العملاء',
  Employees: 'الموظفين',
  'Activity entries': 'سجلات النشاط',
  'Could not be read': 'مقدرتش أقراها',
  'No backup taken yet': 'مفيش نسخة احتياطية لسه',
  'A monitor reads the same thing as JSON at': 'المونيتور بيقرأ نفس الحاجة JSON على',
  ', which answers 503 when the database cannot be read.': '، وبيرد 503 لما قاعدة البيانات متتقراش.',
  // 499 and 500: the changelog and handover pages. The rendered file stays in
  // the language it is written in; the chrome around it is translated.
  Changelog: 'سجل التغييرات',
  Handover: 'ملف التسليم',
  'What each round was for': 'كل جولة كانت ليه',
  'What is finished, and what is not': 'اللي خلص، واللي لسه',
  'Rendered from CHANGELOG.md in the repository, so the page and the file are the same text.':
    'متقرأ من CHANGELOG.md في المستودع، فالصفحة والملف نفس النص.',
  'Items still open in the ideas file:': 'بنود لسه مفتوحة في ملف الأفكار:',
  'The changelog file could not be read on this deployment.': 'ملف سجل التغييرات مقروش على النشر ده.',
  'The handover file could not be read on this deployment.': 'ملف التسليم مقروش على النشر ده.',
  'The list of items could not be read on this deployment.': 'قايمة البنود مقروتش على النشر ده.',
  // 466: the strip at the foot of a car page.
  'Recently viewed': 'شوفتها قريب',
  "Days in stock": "أيام في المخزون",
  "Dead stock": "مخزون راكد",
  "Delivery centre for east Cairo and the new cities.": "مركز تسليم لشرق القاهرة والمدن الجديدة.",
  "Deposit transfers": "تحويلات العربون",
  "Down payment": "المقدم",
  "Down payment (EGP)": "المقدم (جنيه)",
  "Download the QR code": "تحميل رمز QR",
  "Edit settings": "تعديل الإعدادات",
  "EGP 28,866 / month": "28,866 جنيه / شهر",
  "Employer": "جهة العمل",
  "Estimated monthly payment": "القسط الشهري التقديري",
  "Every model has stock.": "كل الموديلات متوفرة.",
  "Every value here is read at run time. The deposit block only appears on car pages when \"Accept deposit transfers\" is 1.": "كل قيمة هنا تُقرأ أثناء التشغيل. قسم العربون يظهر في صفحة السيارة فقط عندما تكون قيمة «استقبال تحويلات العربون» تساوي 1.",
  "Excellent": "ممتازة",
  "Fair": "مقبولة",
  "Finance applications": "طلبات التقسيط",
  "Five showrooms across Cairo, Giza and Alexandria. Every branch has its own stock and its own page.": "خمسة معارض في القاهرة والجيزة والإسكندرية، ولكل فرع مخزونه وصفحته.",
  "From": "من",
  "Good": "جيدة",
  "Gross profit": "إجمالي الربح",
  "Hours": "مواعيد العمل",
  "If we do not have it in Egypt, we can quote it for you.": "لو غير متوفر في مصر، نقدر نجيبلك عرض سعر.",
  "Import requests": "طلبات الاستيراد",
  "In stock": "في المخزون",
  "Installable web app": "تطبيق ويب قابل للتثبيت",
  "Instalment calculator": "حاسبة التقسيط",
  "Total paid over the term": "إجمالي المدفوع على المدة",
  "Reminder: your test drive is tomorrow": "تذكير: تست درايف بكرة",
  "Price history": "سجل السعر",
  "Similar cars": "عربيات زيها",
  "Only an admin can cancel a sale.": "إلغاء عملية بيع لازم يكون من الأدمن.",
  "The branch confirms the slot. If you cannot make it, reschedule or cancel from the list below, so the car is free for someone else.":
    "الفرع بيثبّت الميعاد. لو مش هتقدر تحضر، أجّله أو الغيه من القايمة تحت، عشان العربية تبقى متاحة لحد تاني.",
  "The car": "العربية",
  "Of which": "منها",
  "is the cost of the instalments, over the cash price.": "تكلفة التقسيط فوق سعر الكاش.",
  "InstaPay": "إنستاباي",
  "InstaPay / mobile wallet deposits": "تحويلات إنستاباي والمحفظة",
  "InstaPay address / wallet number that receives deposits": "عنوان إنستاباي أو رقم المحفظة التي تستقبل العربون",
  "Last message": "آخر رسالة",
  "Leave your number and we call you the day the model you want arrives.": "اترك رقمك ونتصل بك يوم وصول الموديل الذي تريده.",
  "Message": "الرسالة",
  "Request status": "حالة الطلب",
  "Wall screen": "شاشة العرض",

  "Total cost of completed work": "إجمالي تكلفة الأعمال المكتملة",

  "Message outbox": "صندوق الرسائل",
  "Mileage (km)": "العداد (كم)",
  "Mobile app": "تطبيق الموبايل",
  "Model year": "سنة الموديل",
  "Models with two cars or fewer left in the whole group.": "موديلات بقي منها سيارتان أو أقل في كل الفروع.",
  "Monthly income (EGP)": "الدخل الشهري (جنيه)",
  "Names, numbers and switches.": "الأسماء والأرقام والمفاتيح.",
  "Newest at Auto Hub Alexandria": "أحدث ما وصل لفرع الإسكندرية",
  "No WhatsApp Business account is connected, so nothing is sent. Each message is written here with the exact text it would carry, which is what a connector would send once the account exists.": "لا يوجد حساب واتساب بزنس مرتبط، لذلك لا يُرسل شيء. كل رسالة تُكتب هنا بنصها الكامل، وهو ما سيرسله الربط بعد إنشاء الحساب.",
  "Not connected": "غير متصل",
  "Not included": "غير متاح",
  "Nothing to obtain. To take card payments later you would need a Paymob or Fawry merchant account.": "لا تحتاج أي حساب. لو أردت تحصيل المدفوعات بالبطاقة لاحقاً تحتاج حساب تاجر من بايموب أو فوري.",
  "Notified": "تم الإبلاغ",
  "Notify me when available": "عرّفني عند التوفر",
  "Notify me when it is available": "عرّفني عند توفره",
  "On": "مفعّل",
  "On the Corniche, with covered parking for test drives.": "على الكورنيش، مع باركنج مغطى لتجارب القيادة.",
  "Open the map": "افتح الخريطة",
  "Opens this car's page. Useful on the showroom floor.": "يفتح صفحة هذه السيارة. مفيد على أرضية المعرض.",
  "Other branches": "فروع أخرى",
  "Our biggest yard: new cars, trade-ins and the service centre.": "أكبر فروعنا: سيارات جديدة واستبدال ومركز صيانة.",
  "over 90 days, still unsold": "أكثر من 90 يوماً ولم تُبع",
  "Owner dashboard": "لوحة المالك",
  "Part exchange against anything in the showroom.": "استبدل عربيتك بأي سيارة في المعرض.",
  "Price alerts": "تنبيهات الأسعار",
  "Profit": "الربح",
  "Profit to Excel": "الربح إلى إكسل",
  "QR code": "رمز QR",
  "Questions the assistant could not answer, waiting for a person.": "أسئلة لم يجب عليها المساعد، في انتظار موظف.",
  "Receipt": "الإيصال",
  "Reference": "الرقم المرجعي",
  "Reject": "رفض",
  "Request": "الطلب",
  "Request an import": "طلب استيراد",
  "Revenue, 12 months": "الإيراد خلال 12 شهراً",
  "Revenue, profit, dead stock and turnover. Cost per car comes from the intake record, and a car with no recorded cost is left out of profit rather than given an assumed one.": "الإيراد والربح والمخزون الراكد ومعدل الدوران. تكلفة كل سيارة من سجل التوريد، والعربية اللي ملهاش تكلفة مسجلة بتستبعد من الربح بدل ما نفترضلها تكلفة.",
  "sales left out, no recorded cost": "بيعة مستبعدة لأن التكلفة مش مسجلة",
  "no sale has a recorded cost yet": "لسه مفيش بيعة بتكلفة مسجلة",
  'Averages': 'المتوسطات',
  'Cars on the floor today, every sale on record, and completed test drives for each car sold.': 'العربيات اللي في المعرض النهارده، وكل بيعة مسجلة، وتجارب القيادة المكتملة لكل عربية اتباعت.',
  'Average days in stock': 'متوسط الأيام في المخزون',
  'Average sale price': 'متوسط سعر البيع',
  'Average discount given': 'متوسط الخصم الممنوح',
  'Average time from enquiry to sale': 'متوسط الوقت من الاستفسار للبيعة',
  'Average time from enquiry to sale: days from the first thing recorded about the customer, a note on their record or a test drive they booked, to the day they bought.': 'متوسط الوقت من الاستفسار للبيعة: عدد الأيام من أول حاجة مسجلة عن العميل، ملاحظة في سجله أو تجربة قيادة حجزها، ليوم ما اشترى.',
  'This month against the same month last year': 'الشهر ده مقابل نفس الشهر السنة اللي فاتت',
  'The same month last year': 'نفس الشهر السنة اللي فاتت',
  'The same Cairo month one year earlier, so the comparison is like for like.': 'نفس شهر القاهرة قبل سنة، فالمقارنة زي زي.',
  'Average discount given: the agreed amount off the asking price on approved discount requests, and that as a share of the asking price.': 'متوسط الخصم الممنوح: المبلغ اللي اتخصم من سعر الطلب في طلبات الخصم الموافق عليها، ونسبته من سعر الطلب.',
  'Test drives per sale': 'تجارب القيادة لكل بيعة',
  'Figure': 'الرقم',
  'Each month counts the sales dated inside it, in Cairo months.': 'كل شهر بيعدّ البيعات اللي تاريخها جواه، بحساب شهور القاهرة.',
  'The change is the difference between the two columns as a share of last month.': 'التغيير هو الفرق بين العمودين كنسبة من الشهر اللي فات.',
  'Every live sale dated this year, added up. A voided sale is not counted.': 'كل بيعة سارية تاريخها السنة دي، مجموع. البيعة الملغية مش محسوبة.',
  "Average days in stock: the days from each car's arrival to today, averaged over the cars for sale now.": 'متوسط الأيام في المخزون: عدد الأيام من وصول كل عربية لحد النهارده، متوسط على العربيات المعروضة حاليًا.',
  'Average sale price: the mean of every live sale, all time.': 'متوسط سعر البيع: متوسط كل بيعة سارية من أول ما النظام اشتغل.',
  'Test drives per sale: completed test drives divided by live sales.': 'تجارب القيادة لكل بيعة: تجارب القيادة المكتملة مقسومة على البيعات السارية.',
  'Cars with no photo': 'عربيات من غير صورة',
  'Cars with no price': 'عربيات من غير سعر',
  'Customers with no phone': 'عملاء من غير تليفون',
  'Staff activity per day': 'نشاط الموظفين يوم بيوم',
  'Failed logins': 'محاولات الدخول الفاشلة',
  'Emails that have failed to sign in, most failures first, with the time the first one came and whether the door is shut.': 'الإيميلات اللي فشلت في تسجيل الدخول، الأكتر فشلًا الأول، مع وقت أول محاولة وهل الحساب مقفول.',
  'Failures': 'مرات الفشل',
  'First failure': 'أول محاولة',
  'Locked until': 'مقفول لحد',
  'Not locked': 'مش مقفول',
  'How many actions each member of staff recorded on each day, newest first, over the last 90 days.': 'كل موظف عمل كام حركة في كل يوم، الأحدث الأول، خلال آخر ٩٠ يوم.',
  'Staff member': 'الموظف',
  'Actions': 'الحركات',
  'What they did': 'عمل إيه',
  'Data health': 'صحة البيانات',
  'Figures calculated at': 'الأرقام محسوبة الساعة',
  'Refresh': 'تحديث',
  'The newest sale on record is from': 'آخر بيعة مسجلة بتاريخ',
  'so the profit above has not moved since then.': 'فالربح فوق ما اتغيرش من ساعتها.',
  'From': 'من',
  'To': 'لحد',
  'Show': 'اعرض',
  'Showing': 'بتعرض',
  'Last 24 hours': 'آخر ٢٤ ساعة',
  'to': 'لحد',
  'The gaps in the records, in one place': 'النواقص في البيانات، في مكان واحد',
  'What is missing from the records': 'إيه الناقص في البيانات',
  'Across the whole group, every branch. Each row counts one kind of gap and opens the report that lists it.': 'على مستوى المجموعة كلها، كل الفروع. كل سطر بيعدّ نوع من النواقص ويفتح التقرير اللي بيسردها.',
  'Gap': 'النقص',
  'Rows': 'الصفوف',
  'Where to fix it': 'فين تتصلح',
  'Open the report': 'افتح التقرير',
  'Cars with no arrival date': 'عربيات من غير تاريخ وصول',
  'Sales with no recorded cost': 'بيعات من غير تكلفة مسجلة',
  'Nothing is missing. Every row above is zero.': 'مفيش حاجة ناقصة. كل السطور فوق بصفر.',
  'gaps in total': 'نقص إجمالًا',
  'Customers whose phone number is empty, so nobody can call them back about a car.': 'عملاء رقم تليفونهم فاضي، فمحدش يقدر يكلمهم عن عربية.',
  'Cars on the floor with no photo uploaded, the 500 that have waited longest first.': 'عربيات في المعرض من غير صورة مرفوعة، أقدم ٥٠٠ عربية استنت الأول.',
  'Cars on the floor whose price is still zero, the 500 that have waited longest first.': 'عربيات في المعرض سعرها لسه صفر، أقدم ٥٠٠ عربية استنت الأول.',
  "Rough": "تحتاج إصلاحات",
  "Running low": "مخزون قارب على الانتهاء",
  "Sale price": "سعر البيع",
  "Saturday to Thursday 09:00–20:00 · Friday 14:00–20:00": "السبت إلى الخميس 09:00–20:00 · الجمعة 14:00–20:00",
  "Saturday to Thursday 09:00–21:00 · Friday 14:00–21:00": "السبت إلى الخميس 09:00–21:00 · الجمعة 14:00–21:00",
  "Saturday to Thursday 09:00–22:00 · Friday 14:00–22:00": "السبت إلى الخميس 09:00–22:00 · الجمعة 14:00–22:00",
  "Saturday to Thursday 10:00–21:00 · Friday 15:00–21:00": "السبت إلى الخميس 10:00–21:00 · الجمعة 15:00–21:00",
  "Save settings": "حفظ الإعدادات",
  "Scan on your phone": "امسحه بالموبايل",
  "See the stock": "شاهد المخزون",
  "Send": "إرسال",
  "Send the application": "إرسال الطلب",
  "Send the request": "إرسال الطلب",
  "Service": "الخدمة",
  "Settings": "الإعدادات",
  "Showroom name": "اسم المعرض",
  "Sitting the longest": "الأطول بقاءً في المخزون",
  "Sold, 12 months": "مبيعات 12 شهراً",
  "Staff dashboard": "لوحة الموظفين",
  "State": "الحالة",
  "Stock alerts": "تنبيهات التوفر",
  "Talk to us": "تواصل معنا",
  "Tell me when it is here": "عرّفني لما توصل",
  "Tell us about your current car and get a price range immediately. A buyer confirms it after seeing the car.": "احكيلنا عن عربيتك واحصل على نطاق سعر فوري، والمشتري يؤكده بعد معاينة السيارة.",
  "Tell us which car you are interested in and how much you can put down.": "قولنا السيارة التي تهمك والمقدم الذي تقدر عليه.",
  "Template": "القالب",
  "The application goes to the showroom's finance desk. Nothing is sent to a bank automatically.": "الطلب يذهب إلى قسم التمويل في المعرض، ولا يُرسل إلى أي بنك تلقائياً.",
  "The assistant answers from the showroom's own stock. When it cannot, a person takes over and the thread appears in the staff console.": "المساعد يجيب من مخزون المعرض نفسه، وإذا لم يستطع يتحول الأمر لموظف وتظهر المحادثة في لوحة الموظفين.",
  "The cars that made the most": "السيارات الأعلى ربحاً",
  "The finance desk reviews every application by hand.": "قسم التمويل يراجع كل طلب يدوياً.",
  "The original showroom, ten minutes from the ring road.": "المعرض الأول، على عشر دقائق من الطريق الدائري.",
  "The site installs to an Android or iPhone home screen and works offline for pages already visited. The JSON API is documented at /staff/api.": "الموقع يُثبّت على شاشة أندرويد أو آيفون ويعمل بدون إنترنت للصفحات التي زرتها. واجهة JSON موثقة في صفحة واجهة المطورين.",
  "These are the values the app reads at run time. Change them on the settings page; no code editing.": "هذه القيم يقرأها النظام أثناء التشغيل، وتُعدّل من صفحة الإعدادات بدون تعديل الكود.",
  "Thread": "المحادثة",
  "To": "إلى",
  "Trade-in valuations": "تقييمات الاستبدال",
  "Turnover": "معدل الدوران",
  "Turnover by branch": "معدل الدوران لكل فرع",
  "Units left": "المتبقي",
  "Value": "القيمة",
  "Value my car": "قيّم عربيتي",
  "Value your current car": "قيّم عربيتك الحالية",
  "Version shown in the footer": "الإصدار الظاهر في التذييل",
  "Waiting": "في الانتظار",
  "Waiting for staff": "في انتظار موظف",
  "We will call you when a car like this reaches a branch. No account needed.": "نتصل بك عندما تصل سيارة مثل هذه إلى أحد الفروع. بدون حساب.",
  "Website address": "عنوان الموقع",
  "West Cairo hub with the parts warehouse behind it.": "فرع غرب القاهرة ومخزن قطع الغيار خلفه.",
  "What is connected": "ما هو مرتبط فعلاً",
  "What is live, what is waiting for an account, and what each one needs.": "ما يعمل الآن، وما ينتظر حساباً، وما يحتاجه كل خدمة.",
  "What it does": "وظيفته",
  "What it needs": "ما يحتاجه",
  "What this branch stocks": "ما يوفره هذا الفرع",
  "WhatsApp Business connected (1 = yes, 0 = no)": "واتساب بزنس مرتبط (1 = نعم، 0 = لا)",
  "WhatsApp Business messages": "رسائل واتساب بزنس",
  "WhatsApp Business number": "رقم واتساب بزنس",
  "Years": "عدد السنوات",
  "Your name": "اسمك",
  "none": "لا يوجد",
  "local": "محلي",
  "MI": "م.إ",
  "Key": "المفتاح",
  "average 104 days on the floor": "متوسط 104 يوماً في المعرض",
  "11 cars delivered": "11 سيارة تم تسليمها",
  "10.9% margin": "هامش 10.9%",
});


/* ---- place names, origins and the last few labels ---- */
Object.assign(EXACT, {
  "(administrator).": "(مسؤول).",
  "Back to the showroom": "رجوع إلى المعرض",
  "Continue as staff": "المتابعة كموظف",
  "Demo account for this page": "حساب تجريبي لهذه الصفحة",
  "21.5% annual rate, estimate only": "فائدة 21.5% سنوياً، تقديري فقط",
  "Alexandria": "الإسكندرية",
  "Cairo": "القاهرة",
  "Giza": "الجيزة",
  "New Cairo": "القاهرة الجديدة",
  "6th of October": "6 أكتوبر",
  "Egypt": "مصر",
  "Japan": "اليابان",
  "Korea": "كوريا",
  "Germany": "ألمانيا",
  "USA": "أمريكا",
  "China": "الصين",
  "France": "فرنسا",
  "Italy": "إيطاليا",
  "UK": "بريطانيا",
  "Spain": "إسبانيا",
  "Czechia": "التشيك",
  "Turkey": "تركيا",
  "India": "الهند",
  "Morocco": "المغرب",
  "Romania": "رومانيا",
  "Russia": "روسيا",
  "Sweden": "السويد",
  "Thailand": "تايلاند",
  "Mexico": "المكسيك",
  "Malaysia": "ماليزيا",
  "South Africa": "جنوب أفريقيا",
  "Slovakia": "سلوفاكيا",
  "Hungary": "المجر",
});


/* ---- brands, body types, colours and the last of the public-page wording ---- */
Object.assign(EXACT, {
  'Abarth': 'أبارث',
  'Acura': 'أكيورا',
  'Alfa Romeo': 'ألفا روميو',
  'Aston Martin': 'أستون مارتن',
  'Audi': 'أودي',
  'BAIC': 'بايك',
  'BMW': 'بي إم دبليو',
  'BYD': 'بي واي دي',
  'Bentley': 'بنتلي',
  'Brilliance': 'بريليانس',
  'Buick': 'بيوك',
  'Cadillac': 'كاديلاك',
  'Changan': 'تشانجان',
  'Chery': 'شيري',
  'Chevrolet': 'شيفروليه',
  'Chrysler': 'كرايسلر',
  'Citroen': 'ستروين',
  'Cupra': 'كوبرا',
  'DS': 'دي إس',
  'Dacia': 'داتشيا',
  'Deepal': 'ديبال',
  'Dodge': 'دودج',
  'Dongfeng': 'دونج فينج',
  'Exeed': 'إكسيد',
  'Ferrari': 'فيراري',
  'Fiat': 'فيات',
  'Ford': 'فورد',
  'GMC': 'جي إم سي',
  'Geely': 'جيلي',
  'Genesis': 'جينيسيس',
  'Great Wall': 'جريت وول',
  'Haval': 'هافال',
  'Honda': 'هوندا',
  'Hongqi': 'هونجي',
  'Hyundai': 'هيونداي',
  'Infiniti': 'إنفينيتي',
  'Isuzu': 'إيسوزو',
  'JAC': 'جاك',
  'Jaecoo': 'جايكو',
  'Jaguar': 'جاجوار',
  'Jeep': 'جيب',
  'Jetour': 'جيتور',
  'KGM': 'كي جي إم',
  'Kaiyi': 'كايي',
  'Kia': 'كيا',
  'Kia Commercial': 'كيا التجارية',
  'Lada': 'لادا',
  'Lamborghini': 'لامبورجيني',
  'Lancia': 'لانشيا',
  'Land Rover': 'لاند روفر',
  'Leapmotor': 'ليب موتور',
  'Lexus': 'لكزس',
  'Li Auto': 'لي أوتو',
  'Lincoln': 'لينكولن',
  'MG': 'إم جي',
  'Mahindra': 'ماهيندرا',
  'Maserati': 'مازيراتي',
  'Mazda': 'مازدا',
  'McLaren': 'ماكلارين',
  'Mercedes-Benz': 'مرسيدس-بنز',
  'Mini': 'ميني',
  'Mitsubishi': 'ميتسوبيشي',
  'NIO': 'نيو',
  'Nissan': 'نيسان',
  'Omoda': 'أومودا',
  'Opel': 'أوبل',
  'Ora': 'أورا',
  'Perodua': 'بيرودوا',
  'Peugeot': 'بيجو',
  'Porsche': 'بورش',
  'Proton': 'بروتون',
  'Ram': 'رام',
  'Renault': 'رينو',
  'Rolls-Royce': 'رولز رويس',
  'Seat': 'سيات',
  'Seres': 'سيريس',
  'Skoda': 'سكودا',
  'Smart': 'سمارت',
  'Soueast': 'سوإيست',
  'Subaru': 'سوبارو',
  'Suzuki': 'سوزوكي',
  'Tank': 'تانك',
  'Tata': 'تاتا',
  'Tesla': 'تيسلا',
  'Toyota': 'تويوتا',
  'Volkswagen': 'فولكس فاجن',
  'Volvo': 'فولفو',
  'Xpeng': 'إكس بينج',
  'Zeekr': 'زيكر',
});

Object.assign(EXACT, {
  'SUV': 'إس يو في',
  'Hatchback': 'هاتشباك',
  'Coupe': 'كوبيه',
  'Pickup': 'بيك أب',
  'Van': 'فان',
  'MPV': 'عائلية',
  'Wagon': 'ستيشن',
  'Beige': 'بيج',
  'Black': 'أسود',
  'Blue': 'أزرق',
  'Bronze': 'برونزي',
  'Green': 'أخضر',
  'Grey': 'رمادي',
  'Gray': 'رمادي',
  'Pearl White': 'أبيض لؤلؤي',
  'Red': 'أحمر',
  'White': 'أبيض',
  'Yellow': 'أصفر',
  'Petrol': 'بنزين',
  'Diesel': 'ديزل',
  'Hybrid': 'هايبرد',
  'Electric': 'كهربائي',
  'Automatic': 'أوتوماتيك',
  'Manual': 'مانيوال',
  'CVT': 'أوتوماتيك متغير (CVT)',
  'DCT': 'أوتوماتيك مزدوج (DCT)',
});

Object.assign(EXACT, {
  'Search': 'بحث',
  'Data as of': 'البيانات محدّثة لغاية',
  'Status rules': 'قواعد الحالة',
  'Main pages': 'الصفحات الأساسية',
  'Tour': 'جولة',
  'Console': 'لوحة الموظفين',
  // 390: the phone bar's console tab. The full word for the console is too wide
  // for a 360-wide bar, so the tab carries the short one.
  Console: 'الكونسول',
  'Log in': 'تسجيل الدخول',
  'What each car, job and test drive status means': 'معنى كل حالة للعربية وأمر الشغل وتجربة القيادة',
  'What each state means, and what may move it': 'كل حالة معناها إيه، وإيه اللي بيحرّكها',
  'A car': 'العربية',
  'A service job': 'أمر الشغل',
  'A test drive': 'تجربة القيادة',
  'states': 'حالة',
  'outcomes': 'نتيجة',
  'From': 'من',
  'May move to': 'ينفع يروح لـ',
  'On the floor: nobody holds it and no job is open on it.': 'على الأرض: محدش حاجزها ومفيش أمر شغل مفتوح عليها.',
  'A customer asked for it or holds it for a few hours while they decide.': 'عميل طلبها أو حاجزها كام ساعة لحد ما يقرر.',
  'A sale is recorded. The car leaves the catalogue and cannot be booked again.': 'اتسجل عليها بيع. بتخرج من الكتالوج ومينفعش تتحجز تاني.',
  'A service job is open on it, so it is in the workshop and not for sale.': 'عليها أمر شغل مفتوح، يعني في الورشة ومش للبيع.',
  'The state is stored on the car and re-derived whenever something that affects it changes, so a car cannot sit in the wrong one.': 'الحالة متخزنة على العربية وبتتحسب تاني كل ما يحصل حاجة تأثر عليها، فمينفعش تفضل في حالة غلط.',
  'The moves below are the only ones the console offers and the only ones the server accepts.': 'التحركات اللي تحت هي الوحيدة اللي اللوحة بتعرضها والسيرفر بيقبلها.',
  'A no-show is an outcome of its own: the customer did not arrive, which is neither a drive that happened nor a cancellation they asked for.': 'عدم الحضور نتيجة لوحدها: العميل مجاش، وده مش تجربة حصلت ولا إلغاء هو طلبه.',
  'Nowhere: a finished job does not move again.': 'مفيش: الأمر اللي خلص مش بيتحرك تاني.',

  'Search the console': 'ابحث في اللوحة',
  'Cars, customers and parts in one place': 'السيارات والعملاء والقطع في مكان واحد',
  'A plate, a model, a customer name or phone number, or a part. Cars, customers and parts come back in one page.': 'نمرة لوحة، موديل، اسم عميل أو رقم تليفونه، أو اسم قطعة. النتايج كلها في صفحة واحدة.',
  'Nothing matched that search': 'مفيش حاجة طابقة البحث ده',
  'Try the number on the plate without spaces, the model on its own, or the last four digits of a phone number.': 'جرّب نمرة اللوحة من غير مسافات، أو الموديل لوحده، أو آخر أربع أرقام من التليفون.',
  'See every car in stock': 'شوف كل السيارات في المخزون',
  'Search cars, customers and parts': 'ابحث في السيارات والعملاء والقطع',
  'Plate, model or phone': 'لوحة أو موديل أو تليفون',
  'Plate, model, phone or part': 'لوحة أو موديل أو تليفون أو قطعة',
  'Brand, model or body type': 'ابحث بالماركة أو الموديل',
  'Filter by brand, body type, fuel, year, price and branch to find the right car fast.': 'فلتر بالماركة ونوع الجسم والوقود وسنة الصنع والسعر والفرع للوصول للعربية المناسبة بسرعة.',
  'Choose a car': 'اختر سيارة',
  'Log in to book': 'سجّل الدخول للحجز',
  'Log in to buy': 'سجّل الدخول للشراء',
  'Staff page': 'صفحة الموظفين',
  'Sales dashboard': 'لوحة المبيعات',
  'Today\'s test drives, open requests and the stock that needs attention.': 'تجارب القيادة النهارده والطلبات المفتوحة والمخزون اللي محتاج متابعة.',
  'Open the console': 'افتح اللوحة',
  'Open inventory': 'افتح المخزون',
  'Open reports': 'افتح التقارير',
  'Stock per branch, transfers between branches and a CSV export.': 'المخزون في كل فرع، والتحويل بين الفروع، وتصدير ملف CSV.',
  'Sales by branch and by employee, stock value and maintenance cost.': 'المبيعات بحسب الفرع والموظف، وقيمة المخزون وتكلفة الصيانة.',
  'Users and roles': 'المستخدمون والصلاحيات',
  'Staff accounts and the customers registered on the site.': 'حسابات الموظفين والعملاء المسجلين في الموقع.',
  'Admin only': 'للمسؤول فقط',
  'Four of the staff screens, open to try. They need a staff login: a customer who opens one is told which demo account to use.': 'أربع شاشات من شاشات الموظفين مفتوحة للتجربة، وتحتاج تسجيل دخول موظف: العميل اللي يفتحها بتقوله أي حساب تجريبي يستخدم.',
  'Nearest branch first': 'الأقرب فرعاً أولاً',
  'Newest arrivals': 'الأحدث وصولاً',
  'Price: low to high': 'السعر: من الأقل للأعلى',
  'Price: high to low': 'السعر: من الأعلى للأقل',
  'Newest model year': 'أحدث سنة موديل',
  'Ask anything, for example: قسط تيجو 8 كام؟': 'اسأل عن أي حاجة، مثال: قسط تيجو 8 كام؟',
  'Browse our stock': 'تصفح المخزون',
});

Object.assign(EXACT, {
  'Auto Hub': 'أوتو هب',
  'Car showroom': 'معرض السيارات',
  'Body': 'نوع الجسم',
  'Model': 'الموديل',
  'Open my account': 'افتح حسابي',
  'e.g. Corolla': 'مثال: كورولا',
  'Front three-quarter': 'أمامي جانبي',
  'Rear three-quarter': 'خلفي جانبي',
  'Front': 'أمامي',
  'Side': 'جانبي',
  'Rear': 'خلفي',
  'Interior': 'داخلي',
  'Chassis': 'الشاسيه',
  'QR code for this car': 'رمز QR لهذه العربية',
  'In stock now': 'متوفر الآن',
});

Object.assign(EXACT, {
  '14 El Nasr Street, Smouha, Alexandria': '14 شارع النصر، سموحة، الإسكندرية',
  '22 Abbas El Akkad Street, Nasr City, Cairo': '22 شارع عباس العقاد، مدينة نصر، القاهرة',
  '5 Mehwar El Sheikh Zayed, Giza': '5 محور الشيخ زايد، الجيزة',
  '90th Street, Fifth Settlement, New Cairo': 'شارع التسعين، التجمع الخامس، القاهرة الجديدة',
  'Central Axis, 6th of October City, Giza': 'المحور المركزي، مدينة 6 أكتوبر، الجيزة',
});

/* ---- Arabic for the service record, the price history, the customer file,
 * the owner screen and the audit log ---- */
const SERVICE_WORK = {
  'Periodic maintenance at 20,000 km': 'صيانة دورية عند 20,000 كم',
  'Periodic maintenance at 15,000 km': 'صيانة دورية عند 15,000 كم',
  'Full periodic service at 40,000 km': 'صيانة دورية كاملة عند 40,000 كم',
  'First service at 1,000 km': 'الصيانة الأولى عند 1,000 كم',
  'Pre-delivery inspection': 'فحص ما قبل التسليم',
  'Oil change': 'تغيير زيت',
  'Oil and filter change': 'تغيير زيت وفلتر',
  'Tyre replacement, four tyres': 'تغيير أربع إطارات',
  'Brake pads and discs replacement': 'تغيير تيل وأقراص الفرامل',
  'Brake fluid change and full inspection': 'تغيير زيت الفرامل وفحص كامل',
  'Air conditioning service and gas refill': 'صيانة التكييف وشحن الفريون',
  'Software update and full diagnostics': 'تحديث السوفتوير وفحص شامل',
  'Suspension check and bushings': 'فحص العفشة والجلبات',
  'Wheel alignment and balancing': 'ضبط الزوايا والترصيص',
};

Object.assign(EXACT, SERVICE_WORK, {
  // Service record of one car.
  'Back to the car': 'رجوع للعربية',
  'Download PDF': 'تحميل PDF',
  Visits: 'الزيارات',
  'Total spent': 'إجمالي المصروف',
  'Work done': 'الشغل اللي اتعمل',
  'Rate the service': 'قيّم الخدمة',
  'How did the workshop do? Your rating stays with the service record.':
    'الورشة كانت إزاي؟ تقييمك بيفضل مع سجل الصيانة.',
  'Comment (optional)': 'تعليق (اختياري)',
  'Anything we should know?': 'حاجة تحب تقولها؟',
  'Send rating': 'ابعت التقييم',
  '5 stars': '5 نجوم',
  '4 stars': '4 نجوم',
  '3 stars': '3 نجوم',
  '2 stars': 'نجمتين',
  '1 star': 'نجمة واحدة',
  'No service records yet.': 'مفيش سجلات صيانة لسه.',

  // Price history of one car.
  'Price history': 'سجل السعر',
  'Every price change': 'كل تغيير في السعر',
  'Old price': 'السعر القديم',
  'New price': 'السعر الجديد',
  Change: 'التغيير',
  'This car has not changed price since it was added.': 'سعر العربية دي ما اتغيرش من ساعة ما اتضافت.',
  'A change is recorded automatically whenever the price is edited on the car form.':
    'أي تغيير بيتسجل أوتوماتيك لما السعر يتعدل من فورم العربية.',
  'Edit the car': 'تعديل العربية',
  'Edit settings': 'تعديل الإعدادات',
  'All cars': 'كل السيارات',

  // Customer file.
  'Customer file': 'ملف العميل',
  'All customers': 'كل العملاء',
  'Interaction log': 'سجل التعاملات',
  'Add a note': 'أضف ملاحظة',
  'Save note': 'حفظ الملاحظة',
  'No notes yet.': 'مفيش ملاحظات لسه.',
  'What was said': 'اللي اتقال',
  'No purchase yet.': 'مفيش شراء لسه.',
  Notes: 'ملاحظات',
  Kind: 'النوع',
  Complaint: 'شكوى',
  'Phone call': 'مكالمة تليفون',
  'Showroom visit': 'زيارة المعرض',
  'After-sales follow-up': 'متابعة بعد البيع',
  WhatsApp: 'واتساب',

  // Owner dashboard and audit log.
  'Share of stock sold': 'نسبة المخزون المبيع',
  'Every model has more than two cars in stock, so nothing needs ordering.':
    'كل موديل عنده أكتر من عربيتين في المخزون، فمفيش حاجة محتاجة طلب.',
  'Audit trail of sales and data changes': 'سجل تدقيق المبيعات وتغييرات البيانات',
  'Saved search': 'بحث محفوظ',

  // Forms that ask for money in EGP, and the staff account form.
  'Salary (EGP)': 'الراتب (ج.م)',
  'Amount (EGP)': 'المبلغ (ج.م)',
  'Unit cost (EGP)': 'تكلفة الوحدة (ج.م)',
  'New password': 'كلمة السر الجديدة',
  'Leave empty to keep the current password.': 'سيبها فاضية لو مش عايز تغيّر كلمة السر.',
  Main: 'القائمة الرئيسية',
  'Bar chart': 'رسم بياني بالأعمدة',
  'Donut chart': 'رسم بياني دائري',
  'Misr Insurance': 'مصر للتأمين',
  'No customer has bought a car yet.': 'مفيش عميل اشترى عربية لسه.',

  // The headings of the reports, in the print view and in the Excel and CSV
  // files. A file never passes through the page translator, so each heading
  // needs its own word here.
  'Sale #': 'رقم البيع',
  'Car #': 'رقم العربية',
  'Customer #': 'رقم العميل',
  'Drive #': 'رقم التجربة',
  Arrived: 'تاريخ الوصول',
  'Sale price (EGP)': 'سعر البيع (ج.م)',
  'Cost (EGP)': 'التكلفة (ج.م)',
  'Profit (EGP)': 'الربح (ج.م)',
  'Margin %': 'نسبة الربح %',
  'Sold (12 months)': 'اتباعت (١٢ شهر)',
  'Turnover ratio': 'معدل الدوران',
  Type: 'النوع',
  Detail: 'التفاصيل',
  'Profit per car': 'الربح لكل عربية',
  'Inventory turnover': 'دوران المخزون',

  // 164: a sale under the asking price.
  'Sold below the asking price': 'اتبيع أقل من سعر الطلب',

  // 165: the manager's queue for a discount past the limit.
  'Discounts waiting for you': 'خصومات مستنية موافقتك',
  'A sale whose discount went past the limit waits here. Approving writes the sale with the numbers the salesperson offered.':
    'البيعة اللي خصمها عدّى الحد بتستنى هنا. لو وافقت، بتتسجل بالأسعار اللي الموظف عرضها بالظبط.',
  Salesperson: 'موظف المبيعات',
  Decision: 'القرار',
  'Decided by': 'اتقرر بواسطة',
  When: 'إمتى',
  Approved: 'اتوافق عليه',
  Rejected: 'اترفض',
  'Discounts already decided': 'خصومات اتقررت خلاص',
  'Who said yes or no, and when. The same line is in the activity log.':
    'مين وافق أو رفض، وإمتى. نفس السطر موجود في سجل النشاط.',
  'Asking price': 'سعر الطلب',
  Offered: 'المعروض',
  Discount: 'الخصم',
  Approve: 'موافق',
  Reject: 'رفض',
  // 171: the details column of the activity log, which used to leave these two
  // in English on an otherwise Arabic page.
  'Demo role button': 'زرار الدخول التجريبي',
  // 166: the button that shows a branch when JavaScript is off.
  Show: 'اعرض',
});

/* These run after every other pattern: each one only answers when it can say
 * the whole line in Arabic, so a half-translated sentence never comes out. */
/** "Sep", "Sept", "SEPT" all name the same month. */
function monthName(word) {
  const wanted = String(word).toLowerCase();
  const key = Object.keys(MONTHS).find((name) => name.toLowerCase() === wanted);
  return key ? MONTHS[key] : null;
}

PATTERNS.push(
  // "Car #5 for Hassan Ali - EGP 1,950,000" in the audit log.
  [/^Car #(\d+) for (.+) - EGP ([\d,]+)$/, (m) => `عربية رقم ${m[1]} لـ ${m[2]} - ${m[3]} ج.م`],
  // "Periodic maintenance at 20,000 km for Hassan Ali".
  [
    /^(.+?) for (.+)$/,
    (m) => {
      const work = SERVICE_WORK[m[1]];
      return work ? `${work} لـ ${m[2]}` : null;
    },
  ],
  // "Service: Kia Seltos - First service at 1,000 km" on the staff calendar.
  [/^Service: (.+?) - (.+)$/, (m) => `صيانة: ${m[1]} - ${translateText(m[2])}`],
  [/^Test drive: (.+)$/, (m) => `تجربة قيادة: ${m[1]}`],
  // A service record used as a rating label: "Oil change (12 Dec 2026)".
  [
    /^(.+?) \((.+)\)$/,
    (m) => {
      const work = SERVICE_WORK[m[1]];
      return work ? `${work} (${translateText(m[2])})` : null;
    },
  ],
  // "3,038 cars on the books" on the reports screen.
  [/^([\d,]+) cars on the books$/, (m) => `${m[1]} عربية في الدفاتر`],
  // Month labels on the reports chart: "Aug 26".
  [/^([A-Za-z]{3,4}) (\d{2})$/, (m) => `${monthName(m[1]) || m[1]} ${m[2]}`],
  [/^Views per day for the last (\d+) days$/, (m) => `الزيارات في اليوم آخر ${m[1]} يوم`],
  [/^Edit (.+)$/, (m) => `تعديل ${translateText(m[1])}`],
  // "Toyota Corolla 2024 - stock AH-0001 - current price EGP 1,150,000".
  [
    /^(.+?) - stock (AH-\d+) - current price (.+)$/,
    (m) => `${m[1]} - رقم المخزون ${m[2]} - السعر الحالي ${translateText(m[3])}`,
  ],
  // "Top customer: X - 2 purchases, EGP 8,650,000 in total." on the reports screen.
  [
    /^(?:-\s*)?(\d+) purchases?, (EGP [\d,]+) in total\.$/,
    (m) => {
      const count = m[1] === '1' ? 'عملية شراء واحدة' : m[1] === '2' ? 'عمليتين شراء' : `${m[1]} عمليات شراء`;
      return `${count}، بإجمالي ${translateText(m[2])}.`;
    },
  ],
);

/* ---- Arabic for the service section of a car page ---- */
Object.assign(EXACT, {
  'Service and maintenance': 'الصيانة والخدمة',
  'Every car we sell is serviced at our workshop, and the service record stays with the car.':
    'كل عربية بنبيعها بتتصلح في ورشتنا، وسجل الصيانة بيفضل مع العربية.',
  'Service booking is for a car you bought from Auto Hub. Your own cars and their service records are in your account.':
    'حجز الصيانة بيكون لعربية اشتريتها من أوتو هاب. عربياتك وسجل صيانتها في حسابك.',
  'Service booking is for a car you bought from Auto Hub. Log in to book a service for your car.':
    'حجز الصيانة بيكون لعربية اشتريتها من أوتو هاب. سجّل الدخول لحجز صيانة لعربيتك.',
  'What needs doing?': 'محتاجة إيه؟',
  'Book appointment': 'احجز الموعد',
  // the workshop card a visitor sees before they own a car
  'What the workshop handles': 'الورشة بتعمل إيه',
  'Periodic maintenance and oil changes': 'صيانة دورية وتغيير زيت',
  'Brakes, tyres and suspension': 'فرامل وكاوتش وتعليق',
  'Air conditioning and electrical faults': 'تكييف وأعطال كهرباء',
  'A check-over before you buy a used car': 'فحص قبل ما تشتري عربية مستعملة',
  'Open Saturday to Thursday, 8:00 to 17:00. Closed Friday.': 'مفتوحة من السبت للخميس، من 8 الصبح لـ 5 العصر. الجمعة إجازة.',
  'Call the workshop': 'اتصل بالورشة',
});

/* ---- Arabic for the home page numbers and the cars below a car ---- */
Object.assign(EXACT, {
  models: 'موديل',
  brands: 'ماركة',
  'More cars like this one': 'عربيات شبه دي',
  'Same brand or body type, in stock now.': 'نفس الماركة أو نفس الفئة، متاحة دلوقتي.',
  'See the whole showroom': 'شوف المعرض كله',
});

// "You have a pending test drive on Mon, 14 Dec 2026, 12:00 pm." above the buy box.
// 238/239: the owner dashboard's profit hint. The count and the margin both
// change, so an exact entry would only ever cover one of them.
// 277: the toasts that name the job card they changed. The number changes, so
// these are patterns rather than exact entries.
PATTERNS.push([/^Warranty recorded on (JOB-\d+)\.$/, (m) => `الضمان اتسجل على ${m[1]}.`]);
/* The status-rules page counts the states a car, a job and a test drive can be
   in. The number is live, so it is a pattern: "4 states" and "5 outcomes" were
   printed in English on an Arabic page. */
PATTERNS.push([/^(\d+) states$/, (m) => `${m[1]} حالات`]);

/* The message templates on the staff page are whole sentences with the customer,
   the car and the appointment spliced into them, so no exact entry can hold one:
   the Arabic page carried five English sentences ready to be pasted into a
   customer's WhatsApp. Each shape is a pattern, and the spliced values go through
   the same translation so a date or a car name reads in Arabic too. */
PATTERNS.push([
  /^Hello (.+), this is Auto Hub\. Your test drive of the (.+) is confirmed for (.+)\. Please bring your driving licence\. Reply here if you need to move it\.$/,
  (m) => `أهلاً ${translateText(m[1])}، معاك أوتو هب. جربة قيادة ${translateText(m[2])} اتأكدت يوم ${translateText(m[3])}. خد رخصتك معاك. لو عايز تغيّر الميعاد، رد علينا هنا.`,
]);
PATTERNS.push([
  /^Hello (.+), a reminder that your test drive of the (.+) is tomorrow at (.+)\. See you at the showroom\.$/,
  (m) => `أهلاً ${translateText(m[1])}، فاكرينك بجربة قيادة ${translateText(m[2])} بكرة الساعة ${translateText(m[3])}. مستنيينك في المعرض.`,
]);
PATTERNS.push([
  /^Hello (.+), thank you for choosing Auto Hub for your (.+)\. Your contract and invoice are ready, and your first service is on us\. Call us any time on (.+)\.$/,
  (m) => `أهلاً ${translateText(m[1])}، شكراً إنك اخترت أوتو هب لـ ${translateText(m[2])}. العقد والفاتورة جاهزين، وأول صيانة علينا. كلمنا في أي وقت على ${m[3]}.`,
]);
PATTERNS.unshift([
  /^Hello, your car is ready for collection from Auto Hub\. The workshop is open until (.+) today\. Thank you for choosing us\.$/,
  (m) => `أهلاً، عربيتك جاهزة للاستلام من أوتو هب. الورشة فاتحة لحد ${m[1]} النهارده. شكراً لثقتك فينا.`,
]);
PATTERNS.unshift([
  /^Hello, a quick reminder from Auto Hub: the insurance or licence on your car is about to expire\. Reply and we will renew it for you at the branch\.$/,
  () => 'أهلاً، تذكير سريع من أوتو هب: التأمين أو الرخصة بتاعة عربيتك قرّبوا يخلصوا. رد علينا ونظبطهم لك في الفرع.',
]);
PATTERNS.push([/^(\d+) outcomes$/, (m) => `${m[1]} نتائج`]);
PATTERNS.push([/^(JOB-\d+) is open again\.$/, (m) => `${m[1]} اتفتح تاني.`]);
PATTERNS.push([/^Part added to (JOB-\d+)\.$/, (m) => `القطعة اتضافت على ${m[1]}.`]);
PATTERNS.push([/^Technician recorded on (JOB-\d+)\.$/, (m) => `الفني اتسجل على ${m[1]}.`]);
PATTERNS.push([/^Labour recorded on (JOB-\d+)\.$/, (m) => `العمالة اتسجلت على ${m[1]}.`]);
PATTERNS.push([/^The count for (.+) is saved\.$/, (m) => `جرد ${m[1]} اتسجل.`]);

PATTERNS.push([
  /^(\d+) cars delivered$/,
  (m) => `${m[1]} سيارة تم تسليمها`,
]);

PATTERNS.push([
  /^(\d+) cars with a recorded cost, ([\d.]+)% margin$/,
  (m) => `${m[1]} عربية بتكلفة مسجلة، هامش ${m[2]}%`,
]);

PATTERNS.push([
  /^You have a (.+) test drive on (.+)\.$/,
  (m) => {
    const status = { pending: 'قيد الانتظار', confirmed: 'مؤكدة' }[m[1]] || m[1];
    return `عندك تجربة قيادة ${status} يوم ${translateText(m[2])}.`;
  },
]);

// 99: the countdown on a held car, and the two sentences around the hold form.
// Arabic counts its hours and minutes in five shapes, not two: one, two, a few
// (3-10) and many, so the count picks the word rather than adding an "s".
/* Arabic writes its numbers with its own digits. Anything a reader sees inside an
   Arabic sentence goes through this, so a count never sits there in Latin. */
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arNum = (value) => String(value).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);

/**
 * Which numbers turn into Arabic digits, and which stay Latin.
 *
 * Everything a reader reads as a quantity - a count, a price, a date, a duration
 * - is written ٠-٩ inside an Arabic sentence. Three things never are: a phone
 * number, a plate and an id, and they all show up as Latin text with no Arabic
 * letter in them, which is exactly what this leaves alone. A car's model name
 * ("Abarth 500e") keeps its digits for the same reason.
 */
const arabicDigits = (text) => {
  const value = String(text);
  if (/[A-Za-z]/.test(value)) return value;
  // A quantity on its own: "100%", "1,350,000", "10:00". A phone number, a plate
  // and an id never look like this - they carry a +, a letter or a dash.
  // A change carries a sign: "+200%", "-5%". It is still a quantity - unless it
  // is long enough to be a phone number, which is a value to copy, not to read.
  const trimmed = value.trim();
  // A month bucket is written 2026-07 and drawn under a chart axis, directly
  // below value labels that are already in Arabic digits. A date a reader reads
  // is a quantity like any other, so it takes the same digits. The shape is
  // narrow on purpose: a plate, a phone number and an id are longer and carry
  // letters or a plus, and they stay Latin.
  if (/^[0-9]{4}-[0-9]{2}$/.test(trimmed)) return arNum(value);
  // A grouped number is never a phone number or an id - those carry no commas -
  // so it takes Arabic digits however many groups it has. Without this a chart
  // value above a million stayed Latin while the one beside it did not.
  if (/^[+\-−]?[0-9]{1,3}(,[0-9]{3})+$/.test(trimmed)) return arNum(value);
  if (/^[+\-−]?[0-9][0-9,.:%\s]*$/.test(trimmed) && (trimmed.match(/[0-9]/g) || []).length <= 6) {
    return arNum(value);
  }
  if (!/[\u0600-\u06FF]/.test(value)) return value;
  return arNum(value);
};

const arCount = (n, one, two, few, many) => {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return few;
  return many;
};
const arHours = (n) => arCount(n, 'ساعة', 'ساعتين', `${n} ساعات`, `${n} ساعة`);
const arMinutes = (n) => arCount(n, 'دقيقة', 'دقيقتين', `${n} دقايق`, `${n} دقيقة`);

PATTERNS.push(
  // 112: the CSV preview's reasons, which carry a branch name or a column list.
  [/^no branch called (.+)$/, (m) => `مفيش فرع اسمه ${m[1]}`],
  [/^The first line has to name the columns\. Missing: (.+)\.$/, (m) => `أول سطر لازم يسمّي الأعمدة. الناقص: ${m[1]}.`],
  [/^(\d+) hours? and (\d+) minutes? left$/, (m) => `باقي ${arHours(Number(m[1]))} و${arMinutes(Number(m[2]))}`],
  [/^(\d+) hours? left$/, (m) => `باقي ${arHours(Number(m[1]))}`],
  [/^(\d+) minutes? left$/, (m) => `باقي ${arMinutes(Number(m[1]))}`],
  [/^the hold has run out$/, () => 'الحجز خلص'],
  [
    /^Hold this car for (\d+) hours in your name, and it stays yours until you book a test drive or buy it\.$/,
    (m) => `احجزها لمدة ${m[1]} ساعة باسمك، وتفضل محجوزة لك لحد ما تحجز تست درايف أو تشتري.`,
  ],
  [/^Hold it for (\d+) hours$/, (m) => `احجزها ${m[1]} ساعة`],
  [/^The car is held for you until (.+)\.$/, (m) => `العربية محجوزة لك لحد ${m[1]}.`],
  // 100: the compare tray bar and the two answers it can give.
  [/^Comparing (\d+) of (\d+)$/, (m) => `بمقارنة ${m[1]} من ${m[2]}`],
  // 101: the "More Toyota" button over the similar-cars strip.
  [/^More (.+)$/, (m) => `كل عربيات ${translateText(m[1])}`],
  [/^(.+?) is in the compare tray\.$/, (m) => `${translateText(m[1])} بقت في المقارنة.`],
  [
    /^The compare tray holds (\d+) cars\. Remove one before adding another\.$/,
    (m) => `المقارنة بتاخد ${m[1]} عربيات. شيل واحدة قبل ما تضيف غيرها.`,
  ],
);

/* ---- Arabic for the password strength rule (176) ---- */
// The rule speaks in full sentences, one per thing that is wrong with a
// password, and the change screen shows them as they are. They are translated
// here so a staff member never reads a half-English complaint.
Object.assign(EXACT, {
  'That is the same character over and over. Mix in a few others.':
    'دي نفس الحرف مكرر. حطّ حروف تانية معاها.',
  'That runs straight along the keyboard or the alphabet. Break it up.':
    'دي ماشية على التوالي على الكيبورد أو الأبجدية. كسّرها.',
  'That is one of the first passwords anyone tries. Pick something else.':
    'دي من أول كلمات السر اللي أي حد بيجربها. اختار حاجة تانية.',
  'That contains your own name or email. Pick something that is not about you.':
    'دي فيها اسمك أو إيميلك. اختار حاجة مش عنك.',
  'Mix letters with numbers or a symbol, so it is not one kind of character.':
    'اخلط حروف مع أرقام أو رمز، عشان متبقاش نوع واحد من الحروف.',
});

PATTERNS.push(
  // The hint under the two password fields, and the two verdicts that carry a number.
  [
    /^At least (\d+) characters, mixing letters with numbers or a symbol\.$/,
    (m) => `${m[1]} حروف على الأقل، وخلي فيها حروف مع أرقام أو رمز.`,
  ],
  [/^Use at least (\d+) characters\.$/, (m) => `استخدم ${m[1]} حروف على الأقل.`],
  [/^Keep it under (\d+) characters\.$/, (m) => `خليها أقل من ${m[1]} حرف.`],
);

// 165: the two things the cashier is told about a discount past the limit. The
// amount sits inside the sentence, so each gets a whole-line pattern rather than
// a money node of its own, and the result says ج.م rather than EGP.
PATTERNS.push(
  [
    /^The sale went to the owner for approval \(a discount of EGP ([\d,]+)\)\. It does not count as a sale until the owner approves it\.$/,
    (m) => `البيعة اتبعتت لموافقة صاحب المعرض (خصم ${m[1]} ج.م). مش هتتحسب في المبيعات غير لما يوافق.`,
  ],
  [
    /^The discount is above the limit \(EGP ([\d,]+)\)\. Lower it, or have the owner record the sale themselves\.$/,
    (m) => `الخصم أكبر من الحد المسموح (${m[1]} ج.م). قلّل الخصم، أو خلي صاحب المعرض يسجل البيع بنفسه.`,
  ],
);

// 177: the page that shows where the account is signed in. Its column headers,
// its "current" marker and its "12 min ago" lines all have to read in Arabic,
// because a device list with an English column in it is worse than none.
Object.assign(EXACT, {
  Device: 'الجهاز',
  'not recorded': 'مش متسجل',
  current: 'الحالية',
  'Unknown device': 'جهاز غير معروف',
  Browser: 'متصفح',
  'Windows PC': 'كمبيوتر ويندوز',
  Mac: 'ماك',
});

PATTERNS.push(
  // 229: how many parts are short.
  [
    /^(\d+) parts? at or below the reorder level$/,
    (m) => `${arNum(m[1])} ${Number(m[1]) === 1 ? 'قطعة' : 'قطع'} عند حد إعادة الطلب أو أقل`,
  ],
  // 225: a car back from the workshop.
  [/^Back from service on (.+)$/, (m) => `رجعت من الصيانة في ${translateText(m[1])}`],
  // 220: the reminder list, and the window it covers.
  [/^Cars due in the next (\d+) days$/, (m) => `عربيات مستحقة في الـ ${arNum(m[1])} يوم الجايين`],
  [/^Due in the next (\d+) days$/, (m) => `مستحقة في الـ ${arNum(m[1])} يوم الجايين`],
  [/^([\d,]+) km \/ (\d+) months$/, (m) => `${arNum(m[1])} كم / ${arNum(m[2])} شهور`],
  // 219: the interval a model is serviced on.
  [
    /^Serviced every ([\d,]+) km or (\d+) months$/,
    (m) => `بتتخدم كل ${arNum(m[1])} كم أو ${arNum(m[2])} ${Number(m[2]) === 1 ? 'شهر' : 'شهور'}`,
  ],
  // 217: a warranty, as the job card and its sheet write it.
  [
    /^(\d+) months? - until (.+)$/,
    (m) => `${arNum(m[1])} ${Number(m[1]) === 1 ? 'شهر' : 'شهور'} - لحد ${translateText(m[2])}`,
  ],
  [/^(\d+) months?$/, (m) => `${arNum(m[1])} ${Number(m[1]) === 1 ? 'شهر' : 'شهور'}`],
  // 474: how long delivery takes, "About 3 days".
  [/^About (\d+) days?$/, (m) => `حوالي ${arNum(m[1])} ${Number(m[1]) === 1 ? 'يوم' : 'أيام'}`],
  // 482: how much the preview is about to change.
  [
    /^(\d+) prices? will change, and (\d+) cars? will move branch$/,
    (m) => `${arNum(m[1])} ${Number(m[1]) === 1 ? 'سعر هيتغير' : 'أسعار هتتغير'}، و${arNum(m[2])} ${Number(m[2]) === 1 ? 'عربية هتتنقل فرع' : 'عربيات هتتنقل فرع'}`,
  ],
  [/^(\d+) prices? will change\.$/, (m) => `${arNum(m[1])} ${Number(m[1]) === 1 ? 'سعر هيتغير' : 'أسعار هتتغير'}.`],
  // 486: what the uploaded file holds, and what happened when it was put back.
  [
    /^Nothing has been replaced yet\. (.+) was uploaded and read; the database is still the one you are using\.$/,
    (m) => `لسه مفيش حاجة اتبدلت. الملف ${m[1]} اترفع واتقرا، وقاعدة البيانات لسه هي اللي شغالة.`,
  ],
  [
    /^(\d+) tables in the file, (\d+) migrations recorded(?:, newest sale (.+))?\.$/,
    (m) => `${arNum(m[1])} جدول في الملف، و${arNum(m[2])} ترقية مسجلة${m[3] ? `، وأحدث بيعة ${translateText(m[3])}` : ''}.`,
  ],
  [
    /^The database was not replaced: the safety backup failed \((.+)\)\.$/,
    (m) => `قاعدة البيانات مااتبدلتش: النسخة الاحتياطية اللي قبل التبديل فشلت (${m[1]}).`,
  ],
  [
    /^The database was not replaced: (.+)\. The safety backup (.+) is still there\.$/,
    (m) => `قاعدة البيانات مااتبدلتش: ${m[1]}. النسخة الاحتياطية ${m[2]} لسه موجودة.`,
  ],
  [
    /^Database restored from (.+)\. The database as it was is saved as (.+)\.$/,
    (m) => `اترجعت قاعدة البيانات من ${m[1]}. وقاعدة البيانات اللي كانت موجودة اتحفظت في ${m[2]}.`,
  ],
  // 225: a car back on the floor after a service, with the date the job finished.
  [/^Back in stock after a service on (.+)\.$/, (m) => `رجعت للمخزن بعد صيانة يوم ${translateText(m[1])}.`],
  // 482: how far a price moved, "Down EGP 105,000".
  [/^(Up|Down) (EGP [\d,]+)$/, (m) => `${translateText(m[1])} ${translateText(m[2])}`],
  [/^Covered until (.+)\.$/, (m) => `الضمان ساري لحد ${translateText(m[1])}.`],
  [/^just now$/, () => 'دلوقتي'],
  [/^(\d+) min ago$/, (m) => `قبل ${arMinutes(Number(m[1]))}`],
  [/^(\d+) h ago$/, (m) => `قبل ${arHours(Number(m[1]))}`],
  [
    /^(\d+) d ago$/,
    (m) => `قبل ${arCount(Number(m[1]), 'يوم', 'يومين', `${m[1]} أيام`, `${m[1]} يوم`)}`,
  ],
  [
    /^Sign out the other (\d+) devices?$/,
    (m) => `سجّل خروج باقي ${arCount(Number(m[1]), 'جهاز', 'جهازين', `${m[1]} أجهزة`, `${m[1]} جهاز`)}`,
  ],
);

// 179: the lockout sentence, with the wait inside it.
PATTERNS.push([
  /^Too many wrong passwords\. Try again in (\d+) minutes?\.$/,
  (m) => {
    const n = Number(m[1]);
    const word = arCount(n, 'دقيقة واحدة', 'دقيقتين', `${arNum(n)} دقايق`, `${arNum(n)} دقيقة`);
    return `غلطت في كلمة السر كتير. جرّب تاني بعد ${word}.`;
  },
]);

// 180: the staff profile page.
Object.assign(EXACT, {
  'My profile': 'ملفي',
  'The team': 'الفريق',
  'Every staff account, by branch': 'كل حسابات الموظفين، بالفرع',
  'The branch and the role this account carries': 'الفرع والدور اللي الحساب ده شايله',
  'Discounts waiting for the owner': 'خصومات مستنية موافقة صاحب المعرض',
});

PATTERNS.push([
  // "EGP 1,350,000 in total" under a month's sales count.
  /^EGP ([\d,]+) in total$/,
  (m) => `${m[1]} ج.م في الإجمالي`,
]);

// 181: switching a staff account off instead of deleting it.
Object.assign(EXACT, {
  Deactivated: 'موقوف',
  'Switch off': 'إيقاف الحساب',
  'Switch back on': 'إرجاع الحساب',
  'This staff account has been switched off. Ask an administrator to switch it back on.':
    'الحساب ده متوقف. اطلب من المدير إنه يرجّعه.',
});

PATTERNS.push([
  /^(.+?) can no longer sign in\. Their sales stay on the records\.$/,
  (m) => `${m[1]} مبقاش يقدر يدخل. مبيعاته فضلت في السجلات.`,
]);

PATTERNS.push([
  /^(.+?) can sign in again\.$/,
  (m) => `${m[1]} يقدر يدخل تاني.`,
]);

// 182: what a switched-off account means for the work it already did.
Object.assign(EXACT, {
  'Switching an account off keeps the person\'s sales and their name on them; the records still show who sold what. Switch it back on when they return.':
    'إيقاف الحساب بيخلي مبيعاته واسمه عليها زي ما هي؛ السجلات لسه بتقول مين باع إيه. رجّعه لما يرجع.',
  'This account is switched off. Everything it sold stays on the records with this person\'s name on it, and an admin can switch the account back on from the staff list.':
    'الحساب ده متوقف. كل اللي اتباع عليه فضل في السجلات واسمه عليها، والمدير يقدر يرجّعه من صفحة الموظفين.',
});

// 183: the shift note.
Object.assign(EXACT, {
  'Shift note': 'ملاحظة الشيفت',
  'One note a day for this branch': 'ملاحظة واحدة في اليوم للفرع ده',
  "Today's note": 'ملاحظة النهاردة',
  'What the next shift should know': 'اللي الشيفت اللي بعده لازم يعرفه',
  'A lift is out of order, a customer is coming back at four, the cash drawer is short.':
    'مثلاً: ونش عطلان، عميل راجع الساعة ٤، الدرج ناقص.',
  'Write the note': 'اكتب الملاحظة',
  'Save the note': 'احفظ الملاحظة',
  'Earlier notes': 'ملاحظات فاتت',
  'The last week': 'آخر أسبوع',
  'Written by': 'كتبها',
  "Today's shift note": 'ملاحظة شيفت النهاردة',
  'Left for you': 'مسيبة لك',
  "Edit today's note": 'عدّل ملاحظة النهاردة',
  'Nothing written yet': 'مفيش حاجة مكتوبة',
  // The empty dashboard card splits the sentence around a link, so each half
  // needs its own line or the card reads half in English.
  'Nothing for today.': 'مفيش حاجة النهاردة.',
  'Write the note the next shift should see': 'اكتب الملاحظة اللي الشيفت اللي بعده يشوفها',
});

PATTERNS.push([
  /^Nothing for today\. (.+)$/,
  (m) => `مفيش حاجة النهاردة. ${translateText(m[1])}`,
]);

PATTERNS.push([
  /^The note for today is cleared\.$/,
  () => 'ملاحظة النهاردة اتشالت.',
]);

PATTERNS.push([
  /^Saved\. Whoever opens the console next sees it\.$/,
  () => 'اتحفظت. اللي هيفتح اللوحة بعدك هيشوفها.',
]);

// 190: the branches page intro no longer names a fixed list of cities.
Object.assign(EXACT, {
  'Every branch has its own stock and its own page.': 'كل فرع ليه مخزونه وصفحته.',
});

// 192: a car on its way between branches.
Object.assign(EXACT, {
  'Cars on their way': 'عربيات في الطريق',
  'Nothing in transit': 'مفيش حاجة في الطريق',
  "A car stays on the sending branch's books until the branch it is going to signs for it. Press Arrived when it is there.":
    'العربية بتفضل في حساب الفرع اللي طالعة منه لحد ما الفرع اللي رايحة له يستلمها. اضغط وصلت لما توصل.',
  'No car is on the road right now.': 'مفيش عربية في الطريق دلوقتي.',
  'Sent by': 'بعتها',
  Sent: 'وقت الإرسال',
  Arrived: 'وصلت',
  'That car is already on its way to another branch.': 'العربية دي أصلها في الطريق لفرع تاني.',
  'Why it is coming back': 'ليه راجعة',
  'Call it back': 'رجّعها',
  'Only the branch that sent the car can call it back.': 'الفرع اللي بعت العربية بس هو اللي يقدر يرجّعها.',
  'Write why it is coming back.': 'اكتب ليه العربية راجعة.',
  'The transfer is cancelled. The car stays where it is.': 'التحويل اتلغى. العربية فضلت مكانها.',
  'Stock count sheet': 'ورقة الجرد',
  'Print the sheet': 'اطبع الورقة',
  'Print a count sheet': 'اطبع ورقة الجرد',
  'Tick every car you see on the floor.': 'علّم على كل عربية تشوفها في المعرض.',
  'Seen': 'اتشافت',
  'Counted by: ______________': 'عدّها: ______________',
  'Signature: ______________': 'التوقيع: ______________',
  'Date: ______________': 'التاريخ: ______________',
  'Back to the inventory': 'رجوع للمخزون',
  'Show': 'اعرض',
  'No car is at this branch.': 'مفيش عربية في الفرع ده.',
  'Save the count': 'احفظ الجرد',
  'Tick what you actually saw on the floor, then save. What you leave unticked comes back as the difference.':
    'علّم على اللي شفته بعينك في المعرض وبعدين احفظ. اللي مش هتعلّم عليه هيرجعلك في الفرق.',
  'Anything the next person should know': 'أي حاجة لازم اللي بعدك يعرفها',
  'The count is saved.': 'الجرد اتسجل.',
  'There is no car at this branch to count.': 'مفيش عربية في الفرع ده تتحسب.',
  'Recent counts': 'آخر الجردات',
  'Stock count': 'جرد المخزون',
  'Differences': 'الفرق',
  'Not seen': 'مش موجودة',

  'Nothing missing': 'مفيش فرق',
  'Everything on the sheet was ticked.': 'كل اللي على الورقة اتعلّم عليه.',
  'Back to the sheet': 'رجوع للورقة',
  'The stock count is due': 'الجرد مستني',
  'This branch has never been counted.': 'الفرع ده لسه ما اتجردش ولا مرة.',
  'Count it': 'اعمل الجرد',
  Move: 'انقل الموعد',
  'Training notes': 'دلائل الاستخدام',
  'Training note': 'دليل الاستخدام',
  'One page per role: what the role is for, where the day starts, and what the server refuses. Print it and hand it over with the login.':
    'صفحة لكل دور: الدور ده ليه، تبدأ منين، وإيه اللي السيرفر بيرفضه. اطبعها وسلّمها مع الدخول.',
  'Start here': 'ابدأ من هنا',
  'What this role may do': 'اللي الدور ده يقدر يعمله',
  'What it may not do': 'اللي مش مسموح له',
  'The server refuses these, not only the page: the button is hidden and the address is turned away.':
    'السيرفر بيرفض دول، مش الصفحة بس: الزرار مخفي والعنوان بيترفض.',
  'Print this page': 'اطبع الصفحة دي',
  'Back to the guides': 'رجوع للدلائل',
  'The dashboard': 'لوحة التحكم',
  'Who is on duty, what is due, and the numbers for every branch.': 'مين في الخدمة، وإيه المستني، وأرقام كل فرع.',
  'The cars': 'العربيات',
  'Add a car, fix a price, or take one off the catalogue.': 'ضيف عربية، صلّح سعر، أو شيل واحدة من الكتالوج.',
  'The staff accounts': 'حسابات الموظفين',
  'One login per person. The role on the account decides what they can do.': 'دخول واحد لكل شخص، والدور على الحساب هو اللي بيحدد يقدر يعمل إيه.',
  'The stock': 'المخزون',
  'Move a car between branches, and print the count sheet for a branch.': 'انقل عربية بين الفروع، واطبع ورقة جرد الفرع.',
  'The reports': 'التقارير',
  'The books, and the file each report leaves behind.': 'الدفاتر، والملف اللي كل تقرير بيسيبه.',
  'The day in one screen: stock, sales this month, the funnel and what is due.':
    'اليوم في شاشة واحدة: المخزون، مبيعات الشهر، المسار، واللي مستني.',
  'Every report, with the file it leaves behind when you take one.': 'كل تقرير، والملف اللي بيسيبه لما تنزّله.',
  'What is on the floor in each branch and how long it has been standing.': 'اللي في كل فرع وقد إيه واقف.',
  'What changed': 'اللي اتغيّر',
  'Who did what, and when.': 'مين عمل إيه وامتى.',
  'Your branch, the cars in it, and the day ahead.': 'فرعك، وعربياته، واليوم اللي جاي.',
  'What you have, what it costs, and the one you are about to sell.': 'اللي عندك، بسعره، والواحدة اللي هتبيعها.',
  'Record a sale': 'سجّل بيعة',
  'Approve a discount over the shop limit': 'وافق على خصم أكبر من حد المعرض',
  'The customer, the car and the money, in one form.': 'العميل والعربية والفلوس في فورم واحد.',
  'The test drives': 'تجارب القيادة',
  'Who is coming in, and when.': 'مين جاي امتى.',
  'The count sheet': 'ورقة الجرد',
  'Print it, walk the floor, tick what you see, save it.': 'اطبعها، لف المعرض، علّم على اللي شايفه، واحفظ.',
  'The whole shop in one screen.': 'المعرض كله في شاشة واحدة.',
  'What the books look like, without taking a file.': 'الدفاتر شكلها إيه، من غير ما تنزّل ملف.',
  'The floor, the transfers and the count sheet.': 'المعرض، والتحويلات، وورقة الجرد.',
  'You run every branch.': 'إنت مسؤول عن كل الفروع.',
  'You read the numbers. You do not change them.': 'إنت بتقرأ الأرقام، مش بتغيّرها.',
  'You work one branch: your own.': 'إنت شغال في فرع واحد: فرعك.',
  'A tour login: every page open, nothing saved.': 'دخول جولة: كل صفحة مفتوحة، ومفيش حاجة بتتحفظ.',
  'Everything the shop does happens through this console, and you are the only person who sees all of it: the stock in every branch, the money, the staff accounts and the log of who changed what.':
    'كل اللي المعرض بيعمله بيعدي من اللوحة دي، وإنت الوحيد اللي شايف كل حاجة: المخزون في كل فرع، والفلوس، وحسابات الموظفين، وسجل مين غيّر إيه.',
  'Nothing in the console is closed to you, so the care is on your side: a sale that was recorded keeps its record, a removed car waits in the deleted list, and a branch closes instead of disappearing.':
    'مفيش حاجة في اللوحة مقفولة عليك، فالحرص عليك إنت: البيعة اللي اتسجلت بتفضل مسجلة، والعربية اللي اتشالت بتستنى في قائمة المحذوفة، والفرع بيتقفل بدل ما يختفي.',
  'This login is for looking: the reports, the money, the stock and its ageing, and what changed. It is the login to hand somebody who needs to see how the shop is doing without being able to move a price or record a sale.':
    'الدخول ده للنظر: التقارير، والفلوس، والمخزون وأعماره، واللي اتغيّر. ده الدخول اللي تسلّمه لحد عايز يشوف المعرض ماشي إزاي من غير ما يغيّر سعر أو يسجل بيعة.',
  'Every write is refused by the server itself, not only hidden from the page. If a button is missing it is because the action would fail.':
    'كل تعديل السيرفر نفسه بيرفضه، مش مخفي من الصفحة وبس. لو زرار ناقص، فده لأن العملية كانت هتفشل.',
  'The console shows you your branch and nothing else. That is deliberate: two branches side by side is how a price gets quoted twice, differently.':
    'اللوحة بتوريك فرعك إنت وبس. ده مقصود: فرعين جنب بعض هو أسرع طريق لسعرين مختلفين لنفس العربية.',
  'The stock of another branch, the staff accounts and the exports permission are not yours. Asking an admin is the right move, not a workaround.':
    'مخزون فرع تاني، وحسابات الموظفين، وصلاحية التصدير مش بتاعتك. إنك تسأل المدير هو الصح، مش إنك تدور على طريق ملتوي.',
  'This login is for showing the console to somebody: a customer, an interviewer, a new hire. It opens every page and the server refuses every write, so nothing on the demo data changes while somebody clicks around.':
    'الدخول ده لعرض اللوحة على حد: عميل، أو حد بيقابل، أو موظف جديد. بيفتح كل صفحة والسيرفر بيرفض أي تعديل، فمفيش حاجة في بيانات الديمو بتتغيّر وحد بيدوس.',
  'Nothing you press here will be saved, so do not use it to record a real sale.':
    'أي حاجة تدوسها هنا مش هتتحفظ، فما تستخدمهوش لتسجيل بيعة حقيقية.',
  Ended: 'انتهت',
});

PATTERNS.push([
  /^(\d+) in transit$/,
  (m) => {
    const n = Number(m[1]);
    if (n === 1) return 'عربية واحدة في الطريق';
    if (n === 2) return 'عربيتين في الطريق';
    if (n <= 10) return `${arNum(n)} عربيات في الطريق`;
    return `${arNum(n)} عربية في الطريق`;
  },
]);

// 191: a car moving between branches leaves a record.
Object.assign(EXACT, {
  'Recent moves': 'آخر التحويلات',
  'Nothing moved yet': 'مفيش تحويلات لسه',
  'Where each car came from, where it went, who moved it and when. Times are Cairo time.':
    'كل عربية جت منين، وراحت فين، ومين حوّلها، وامتى. الأوقات بتوقيت القاهرة.',
  'No car has been moved between branches yet.': 'مفيش عربية اتحولت بين الفروع لسه.',
  From: 'من',
  To: 'إلى',
  'The car': 'العربية',
});

// 190: a branch that closes instead of being deleted.
Object.assign(EXACT, {
  'Close this branch? Its cars, sales and staff stay on the books.': 'تقفل الفرع ده؟ عربياته ومبيعاته وموظفيه هيفضلوا في السجلات.',
  'Branch closed.': 'الفرع اتقفل.',
  'Branch closed. Its cars and sales stay on the books.': 'الفرع اتقفل. عربياته ومبيعاته فضلت في السجلات.',
  'Branch reopened.': 'الفرع اتفتح تاني.',
  'Close': 'اقفل',
  'Reopen': 'افتح تاني',
});

PATTERNS.push([/^(.+) \(closed\)$/, (m) => `${translateText(m[1])} (مقفول)`]);

/* 191: the badge over the moves list follows the number, like every other count. */
PATTERNS.push([
  /^(\d+) of the last moves$/,
  (m) => {
    const n = Number(m[1]);
    if (n === 1) return 'آخر تحويل واحد';
    if (n === 2) return 'آخر تحولين';
    if (n <= 10) return `آخر ${arNum(n)} تحويلات`;
    return `آخر ${arNum(n)} تحويل`;
  },
]);

// 189: the export log.
Object.assign(EXACT, {
  Exports: 'التصدير',
  'Export log': 'سجل التصدير',
  'Who took a copy, and when.': 'مين خد نسخة، وامتى.',
  'Every file that left the shop': 'كل ملف خرج من المعرض',
  'Reading a report leaves no trace, and taking it out as a file does: who, what, how many rows and when. Times are Cairo time.':
    'قراية التقرير مابتسيبش أثر، لكن تنزيله في ملف بيسيب: مين، وإيه، وكام سطر، وامتى. الأوقات بتوقيت القاهرة.',
  'No file has been taken out of this shop yet.': 'مفيش ملف خرج من المعرض لسه.',
  Format: 'الصيغة',
  /* The report names, so the export log reads in Arabic like everything else. */
  'Stock list': 'قائمة المخزون',
  'Profit per car': 'الربح لكل عربية',
  'Inventory turnover': 'دوران المخزون',
  'Dead stock': 'عربيات بائتة',
  'Customer requests': 'طلبات العملاء',
  Rows: 'السطور',
  What: 'إيه',
  Who: 'مين',
  When: 'الوقت',
});

// 188: exporting is its own permission.
Object.assign(EXACT, {
  'Exports are not open to this account': 'التصدير مش متاح للحساب ده',
  'You can read the reports, but taking one out as a file is a separate permission. An admin turns it on for a role on the settings page.':
    'تقدر تقرا التقارير، لكن تنزيلها في ملف صلاحية لوحدها. المدير بيشغّلها لدور معين من صفحة الإعدادات.',
});

// 187: the manager role.
Object.assign(EXACT, {
  Manager: 'مدير فرع',
  'Read the reports and the money, change nothing': 'يقرا التقارير والفلوس، ومبيغيرش حاجة',
  'Read the stock and its ageing': 'يشوف المخزون وأعماره',
  'Read a staff profile': 'يشوف ملف الموظف',
  'Change nothing at all': 'ومبيغيرش أي حاجة خالص',
});

// 186: the read-only demo account.
Object.assign(EXACT, {
  'Read-only tour': 'جولة للقراءة بس',
  'Read-only': 'قراءة بس',
  'What this demo does, and what it does not': 'النسخة دي بتعمل إيه وإيه اللي مش بتعمله',
  'What this demo does': 'النسخة دي بتعمل إيه',
  'What it does not do': 'وإيه اللي مش بتعمله',
  "Browse, filter and compare the whole stock, and book a test drive that lands on the branch's desk.":
    'تتصفح وتفلتر وتقارن كل المخزون، وتحجز تجربة قيادة بتوصل لمكتب الفرع.',
  'Buy a car from the customer area: a purchase request, deposit instructions, and a contract and invoice you can print or download as PDF.':
    'تشتري عربية من حساب العميل: طلب شراء، وتعليمات العربون، وعقد وفاتورة تطبعهم أو تنزلهم PDF.',
  'Work the console: cars, test drives, sales, workshop jobs, the count sheet and the stock of every branch.':
    'تشتغل على الكونسول: العربيات، تجارب القيادة، المبيعات، شغل الورشة، ورقة الجرد، ومخزون كل فرع.',
  'Read every report and take it out as Excel, CSV or a print view you can save as PDF.':
    'تقرا كل تقرير وتخرجه Excel أو CSV أو نسخة للطباعة تحفظها PDF.',
  'Sign in as five roles, each with its own limits, and the server refuses what a role may not do.':
    'تدخل بخمس أدوار، كل دور ليه حدوده، والسيرفر بيرفض اللي الدور مش مسموح له بيه.',
  'Take a real payment. A deposit is a request with instructions; nothing is charged anywhere.':
    'تاخد فلوس حقيقية. العربون طلب وتعليمات، ومفيش أي مبلغ بيتخصم.',
  'Send email or SMS. What the app writes stays in the app.':
    'تبعت إيميل أو رسالة. اللي التطبيق بيكتبه بيفضل جواه.',
  'Show a second currency. Every price is in Egyptian pounds.':
    'تعرض عملة تانية. كل الأسعار بالجنيه المصري.',
  'Work without a connection. There is a read-only copy that opens offline and takes nothing from the server.':
    'تشتغل من غير نت. فيه نسخة للقراءة بس بتفتح أوفلاين وما بتاخدش حاجة من السيرفر.',
  'Clean the data by itself. Putting the demo data back is a button on the admin page, and it is manual on purpose.':
    'تنضّف البيانات لوحدها. إرجاع بيانات العرض زرار في صفحة الأدمن، وهو يدوي عن قصد.',
  'Cars available': 'عربيات متاحة',
  'In the workshop': 'في الورشة',
  'Test drives waiting': 'تجارب قيادة مستنية',
  'Jobs open': 'أوامر شغل مفتوحة',
  'Requests waiting': 'طلبات مستنية',
  'Refreshes every minute. Nothing on this screen can be changed.':
    'بتتحدث كل دقيقة. مفيش حاجة على الشاشة دي تتغيّر.',
  'Every table, as the database has it': 'كل جدول زي ما الداتابيز فيه',
  'Read out of the database itself, so this page cannot describe a table the build does not have. Type in the box to find a table or a column; the name in the diagram is the name here.':
    'مقروء من الداتابيز نفسها، فالصفحة دي مش ممكن تصف جدول مش موجود في النسخة. اكتب في الخانة عشان تلاقي جدول أو عمود؛ الاسم في الرسم هو الاسم هنا.',
  'Find a table or a column': 'دور على جدول أو عمود',
  Column: 'العمود',
  Type: 'النوع',
  Null: 'فاضي؟',
  'Points at': 'بيشاور على',
  key: 'مفتاح',
  'Pick a colour': 'اختار لون',
  'Any colour': 'أي لون',
  'Link to this car': 'لينك العربية دي',
  'Copy the link': 'انسخ اللينك',
  'How to sign in': 'طريقة الدخول',
  'The login form': 'فورم الدخول',
  'The demo accounts on paper': 'حسابات العرض على ورق',
  'Every staff login the demo has, read from the database rather than typed here, so a renamed account shows up on this sheet. Print it before a presentation and hand it out.':
    'كل حساب في النسخة التجريبية، مقروء من الداتابيز مش مكتوب هنا، فلو حساب اتغيّر اسمه بيبان على الورقة دي. اطبعها قبل العرض ووزّعها.',
  'The passwords themselves are in': 'كلمات السر نفسها موجودة في',
  'and the login page signs you in with one press for every role except the manager.':
    'وصفحة الدخول بتسجّلك بضغطة واحدة لكل دور ما عدا المدير.',
  "You read the numbers, and you keep your branch's cars right.":
    'بتقرا الأرقام، وبتخلّي عربيات فرعك مظبوطة.',
  'The reports, the money, the stock and its ageing, and what changed are all yours to read. You also edit the cars in your branch and their photos. Everything else - a sale, a transfer, a cancellation - is refused by the server.':
    'التقارير والفلوس والمخزون وأعماره وسجل التغييرات كلها ليك للقراءة. وكمان بتعدّل عربيات فرعك وصورها. أي حاجة تانية - بيعة أو تحويل أو إلغاء - السيرفر بيرفضها.',
  "Your branch's stock: a price, a photo, a description.":
    'مخزون فرعك: سعر، صورة، وصف.',
  'The server refuses every write except the cars: an edit or a photo in your branch goes through, a sale or a transfer does not. If a button is missing it is because the action would fail.':
    'السيرفر بيرفض أي كتابة ما عدا العربيات: تعديل أو صورة في فرعك بتعدّي، بيعة أو تحويل لأ. لو زرار مش موجود فده لأن العملية هتفشل.',
  'You can read every page, edit the cars and their photos in your branch, record a sale and approve a discount. Everything else is refused by the server, and the buttons for it are disabled.':
    'تقدر تقرا كل الصفحات، وتعدّل العربيات وصورها في فرعك، وتسجّل بيعة وتوافق على خصم. أي حاجة تانية السيرفر بيرفضها والأزرار بتاعتها مقفولة.',
  'You can read every page and change nothing: the server refuses each write, and the buttons for them are disabled.':
    'تقدر تقرا كل صفحة وما تغيّر حاجة: السيرفر بيرفض أي تعديل، والزرار بتاعه متوقف.',
  'Every page is open and nothing can be changed: the forms are refused by the server, so the demo stays as the next visitor finds it.':
    'كل الصفحات مفتوحة ومفيش حاجة بتتغير: الفورمات بيترفضها السيرفر، فالنسخة التجريبية تفضل زي ما الزائر اللي بعدك يلاقيها.',
  'This is the read-only demo account: nothing here can be changed.':
    'دي نسخة العرض للقراءة بس: مفيش حاجة هنا بتتغير.',
  'The whole staff console, every page open, nothing changeable.': 'لوحة الموظفين كلها، كل صفحة مفتوحة، ومفيش حاجة بتتغير.',
  'Log in as Read-only tour': 'ادخل في جولة للقراءة بس',
});

// 185: who is on duty.
Object.assign(EXACT, {
  'On duty now': 'مين في الخدمة دلوقتي',
  'I am on duty': 'أنا في الخدمة',
  'End my shift': 'خلصت ورديتي',
  'Nobody is on duty right now. The button above puts your name here.':
    'مفيش حد في الخدمة دلوقتي. الزرار اللي فوق بيحط اسمك هنا.',
  'On duty now.': 'انت في الخدمة دلوقتي.',
  'Your shift is closed.': 'قفلت ورديتك.',
});

// "on duty since 1:05 pm" under a name on the dashboard.
PATTERNS.push([
  /^(\d+) on record$/,
  (m) => {
    const n = Number(m[1]);
    if (n === 0) return 'مفيش حاجة في السجل';
    if (n === 1) return 'سطر واحد في السجل';
    if (n === 2) return 'سطرين في السجل';
    if (n <= 10) return `${arNum(n)} سطور في السجل`;
    return `${arNum(n)} سطر في السجل`;
  },
]);

PATTERNS.push([
  /^on duty since (\d{1,2}):(\d{2}) (am|pm)$/,
  (m) => `في الخدمة من ${arNum(m[1])}:${arNum(m[2])} ${m[3] === 'am' ? 'ص' : 'م'}`,
]);

// 184: the handover list between shifts.
Object.assign(EXACT, {
  'Handover list': 'قائمة التسليم',
  'Nothing open': 'مفيش حاجة مفتوحة',
  'The note is what happened today. This is what still has to happen: an item stays here, shift after shift, until somebody ticks it off.':
    'الملاحظة هي اللي حصل النهاردة. دي اللي لسه لازم يحصل: البند يفضل هنا شيفت ورا شيفت لحد ما حد يعلّمه خلص.',
  'Add something the next shift has to do': 'ضيف حاجة الشيفت اللي بعده لازم يعملها',
  'Call the customer about the missing spare part': 'كلّم العميل بخصوص قطعة الغيار الناقصة',
  'Add to the list': 'ضيف للقائمة',
  'What': 'إيه',
  'Added by': 'ضافها',
  'Ticked off': 'علّمها خلصت',
  'Ticked off lately': 'اتعلّم عليها خلصت قريب',
  'The last few': 'آخر كام واحدة',
  'Ticked off by': 'علّمها',
  'Day': 'اليوم',
});

// The count above the handover list: Arabic agrees with the number, so 1 is
// "مفتوح", 2 to 10 are "مفتوحين" and 11 and up go back to "مفتوح".
PATTERNS.push([
  /^(\d+) still open$/,
  (m) => `فاضل ${arNum(m[1])} ${arCount(Number(m[1]), 'مفتوح', 'مفتوحين', 'مفتوحين', 'مفتوح')}`,
]);
PATTERNS.push([/^Added to the handover list\.$/, () => 'اتضافت لقائمة التسليم.']);
PATTERNS.push([/^Ticked off\.$/, () => 'اتعلّم عليها خلصت.']);

// How much of the sheet was ticked, on the count page and in the history.
PATTERNS.push([
  /^(\d+) of (\d+) seen$/,
  (m) => `${arNum(m[1])} من ${arNum(m[2])} اتشافت`,
]);
// The dashboard note: how long since the last count of a branch.
PATTERNS.push([
  /^(\d+) days since the last count$/,
  (m) => `آخر جرد كان قبل ${arCount(Number(m[1]), 'يوم', 'يومين', `${arNum(m[1])} أيام`, `${arNum(m[1])} يوم`)}`,
]);
// The badge on the dashboard note.
PATTERNS.push([
  /^(\d+) to count$/,
  (m) => `${arNum(m[1])} ${arCount(Number(m[1]), 'مستني جرد', 'مستنيين جرد', 'مستنيين جرد', 'مستني جرد')}`,
]);

// The badge on the difference list.
PATTERNS.push([/^(\d+) not seen$/, (m) => `${arNum(m[1])} مش موجودة`]);

// The count on the stock count sheet: Arabic agrees with the number.
PATTERNS.push([
  /^(\d+) cars on the sheet$/,
  (m) => `${arNum(m[1])} ${arCount(Number(m[1]), 'عربية على الورقة', 'عربيتين على الورقة', 'عربيات على الورقة', 'عربية على الورقة')}`,
]);

// The count beside "Discounts waiting for the owner" on the profile page.
PATTERNS.push([
  /^(\d+) waiting$/,
  (m) => `${arNum(m[1])} ${arCount(Number(m[1]), 'مستنية', 'مستنيين', 'مستنية', 'مستنية')}`,
]);

/* ---- The window sticker, and the code the printable sheet carries ---- */
Object.assign(EXACT, {
  'Window sticker': 'استيكر الفاترينة',
  'Print this sticker': 'اطبع الاستيكر',
  'Scan for the specs and price': 'امسح الكود تشوف المواصفات والسعر',
  'Scan for this car online': 'امسح الكود تشوف العربية أونلاين',
  VIN: 'الشاسيه',
});
// A mileage reads in Arabic units. "21,200 km" was the one line on the printed
// sheet that stayed half English: it is a quantity with a unit, not an id, and
// the rest of the app already says كم.
PATTERNS.push([/^([\d,]+) km$/, (m) => `${m[1]} كم`]);

/* ---- Values that reach a printed row: a body type, a paint name, a country ---- */
Object.assign(EXACT, {
  'SUV': 'إس يو في',
  Crossover: 'كروس أوفر',
  'Jet Black': 'أسود لامع',
  'Deep Ocean': 'أزرق محيطي',
  Vietnam: 'فيتنام',
  Indonesia: 'إندونيسيا',
  // The paint names the featured cars carry. A paint name is a value a customer
  // reads, not a brand: "Obsidian Black" in an Arabic row is the same half-English
  // line as "Jet Black" was.
  'Alpine White': 'أبيض ألباين',
  'Carrara White': 'أبيض كارارا',
  'Navarra Blue': 'أزرق نافارا',
  'Nero Noctis': 'أسود نيرو نوكتيس',
  'Obsidian Black': 'أسود أوبسيديان',
  'Rosso Corsa': 'أحمر روسو كورسا',
});

/* ---- 203: the job card a technician carries to the car ---- */
Object.assign(EXACT, {
  'Job card': 'أمر شغل',
  'Job number': 'رقم أمر الشغل',
  'Test drive calendar': 'تقويم تجارب القيادة',
  'Previous month': 'الشهر اللي فات',
  'This month': 'الشهر ده',
  'Next month': 'الشهر اللي جاي',
  'Forecast revenue': 'الإيراد المتوقع',
  /* The nav labels reuse words the dictionary already had ("Today", "Employees"),
     so only the ones it did not have are added here. Adding "Today" again would
     have quietly replaced the showroom's own word for it (النهاردة) with another
     one, and the day view's test caught exactly that. */
  'Jump to a report': 'انتقل إلى تقرير',
  /* 451: the digest page. */
  'Your digest': 'ملخصك',
  'Every car': 'كل السيارات',
  /* 456: the branch map. */
  'Where the branches are': 'فين الفروع',
  'No branch has a position on record yet.': 'مفيش فرع ليه موقع مسجل لحد الآن.',
  'Each pin is the latitude and longitude on the branch record, drawn on a plain outline of Egypt rather than a road map. Pins that land on top of one another are nudged a few pixels apart so every number can be read; the list above names the branch behind each one. Distances between pins are true to the coordinates; the roads, the city limits and the coastline are not.':
    'كل دبوس هو خط الطول والعرض المسجلين للفرع، مرسومين على شكل مبسط لمصر مش خريطة طرق. الدبابيس اللي بتقع فوق بعضها بتتزحزح شوية عشان كل رقم يبان، والقائمة اللي فوق بتقول كل رقم لأي فرع. المسافات بين الدبابيس مطابقة للإحداثيات، لكن الطرق وحدود المدن والساحل لأ.',
  /* The console's search button, which only appears when scripts are off. */
  Go: 'بحث',
  'The last digest': 'آخر ملخص',
  /* Car, Was and Now already had entries ("Back to my account" too), so only the
     words the dictionary did not have are added here. A second key silently
     replaces the first, and the whole-gate run is the only thing that notices. */
  Off: 'الخصم',
  'The search it matched': 'البحث اللي طابقه',
  'No digest yet': 'لا يوجد ملخص بعد',
  'The price drops your saved searches found.': 'انخفاضات الأسعار اللي لقيتها عمليات البحث المحفوظة عندك.',
  'When a car matching one of your saved searches drops in price, it appears here the same day.':
    'لما عربية تطابق أحد عمليات بحثك المحفوظة ينزل سعرها، تظهر هنا في نفس اليوم.',
  'Each row is a car that dropped in price while it matched one of your saved searches, recorded on the server when the price changed. A day with no drop is not listed, and nothing is emailed: this page is the digest.':
    'كل صف عربية نزل سعرها وهي مطابقة لواحد من عمليات بحثك المحفوظة، واتسجلت على الخادم وقت تغيير السعر. اليوم اللي مفيش فيه انخفاض مبيظهرش، ومفيش إيميل بيتبعت: الصفحة دي هي الملخص.',
  'This year': 'هذا العام',
  Averages: 'المتوسطات',
  /* 443: the confirmation ready to send from WhatsApp. */
  'Confirm on WhatsApp': 'تأكيد على واتساب',
  'Confirm on WhatsApp opens WhatsApp on your own phone with the message written for this customer: the car, the branch and the time, read from the booking. Nothing is sent from this app, and a customer with no number on file gets no button.':
    'زر التأكيد على واتساب يفتح واتساب على تليفونك والرسالة مكتوبة لهذا العميل: العربية والفرع والميعاد، مقروءة من الحجز. التطبيق لا يرسل شيئًا، والعميل اللي مفيش له رقم مسجل مبيظهرش له زر.',
  "Today's list": 'قائمة النهاردة',
  'Scan a job card': 'امسح أمر شغل',
  'The barcode on the card, straight to the job': 'الباركود اللي على الكارت، على طول لأمر الشغل',
  'Point the scanner at the barcode and it lands here by itself, or type the number from the card.': 'وجّه الماسح على الباركود وهو هيوصل هنا لوحده، أو اكتب الرقم اللي على الكارت.',
  'Open the job': 'افتح أمر الشغل',
  'Use the camera': 'استخدم الكاميرا',
  'Work to be done': 'الشغل المطلوب',
  Odometer: 'العداد',
  Technician: 'الفني',
  'Customer signature': 'توقيع العميل',
  'Print this job card': 'اطبع أمر الشغل',
  'Full periodic service': 'صيانة دورية كاملة',
});

/* ---- 204: the parts a job used ---- */
Object.assign(EXACT, {
  Part: 'قطعة',
  'Unit price': 'سعر الوحدة',
  'Unit price (EGP)': 'سعر الوحدة (ج.م)',
  Parts: 'القطع',
  'Parts total': 'إجمالي القطع',
  'Parts total (within the cost)': 'إجمالي القطع (داخل التكلفة)',
  'Brake pads, front axle': 'تيل فرامل، المحور الأمامي',
  'Brake discs, front pair': 'أقراص فرامل أمامية (جوز)',
  'Engine oil, 5W-30': 'زيت موتور 5W-30',
  'Oil filter': 'فلتر زيت',
  'Add part': 'أضف قطعة',
  Remove: 'شيل',
  'No parts on this job yet.': 'مفيش قطع على أمر الشغل ده لسه.',
  'No parts on this job.': 'مفيش قطع على أمر الشغل ده.',
  'Part added to the job card.': 'القطعة اتضافت على أمر الشغل.',
  'Part removed from the job card.': 'القطعة اتشالت من أمر الشغل.',
  'Job part added': 'قطعة اتضافت لأمر شغل',
  'Job part removed': 'قطعة اتشالت من أمر شغل',
});

module.exports = { LANGUAGES, MONTH_NAMES, translatePage, translateText };
