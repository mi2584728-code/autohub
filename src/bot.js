'use strict';
/**
 * The showroom chat assistant.
 *
 * A rule-based Arabic/English assistant, not a language model: it looks for the
 * things customers actually ask about (a model and its price, an instalment,
 * a branch, a test drive, a trade-in) and answers from the database. Anything
 * it cannot place is handed to a person: the thread is marked "Waiting for
 * staff" and appears in the staff console.
 *
 * Rules over a model on purpose: the answers are the showroom's own numbers,
 * every answer can be explained to an examiner, and the shop needs no API key
 * or per-message cost.
 */

const INSTALLMENT_RATE = 0.12; // flat annual rate used by the demo calculator

const AR = {
  greeting: /^(السلام|سلام|مرحبا|مرحباً|أهلا|اهلا|هاي|هلا)/,
  price: /(سعر|بكام|كام|أسعار|اسعار|price|cost|how much)/i,
  installment: /(قسط|تقسيط|اقساط|أقساط|installment|monthly|finance)/i,
  available: /(متوفر|متاح|موجود|عندكم|available|in stock|stock)/i,
  branch: /(فرع|فروع|عنوان|مكان|branch|address|location|where)/i,
  testDrive: /(تجربة|تجربه|تست|test drive|drive)/i,
  service: /(صيانة|خدمة|قطع غيار|service|maintenance|parts)/i,
  tradeIn: /(استبدال|أستبدل|استبدل|قديمة|trade|trade-in|exchange)/i,
  thanks: /(شكرا|شكراً|thanks|thank you)/i,
  yes: /(نعم|أيوه|ايوه|تمام|ماشي|yes|ok|sure)/i,
};

function normalise(text) {
  return String(text || '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u064B-\u0652]/g, '')
    .trim();
}

function money(value) {
  return `${Math.round(Number(value) || 0).toLocaleString('en-US')} EGP`;
}

/** Find the model the customer is talking about, if any. */
function findCar(db, text) {
  const words = normalise(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 2);
  if (!words.length) return null;
  const models = db
    .prepare(
      `SELECT c.CarID, c.Brand, c.Model, c.Price, c.Year, b.Name AS BranchName,
              sp.BodyType, sp.Fuel, sp.Transmission, sp.Seats, sp.Power
       FROM Car c JOIN Branch b ON b.BranchID = c.BranchID
       LEFT JOIN CarSpec sp ON sp.CarID = c.CarID
       WHERE c.Status = 'Available'`,
    )
    .all();
  let best = null;
  let bestScore = 0;
  for (const car of models) {
    const haystack = normalise(`${car.Brand} ${car.Model}`);
    let score = 0;
    for (const word of words) {
      if (haystack.includes(word)) score += word.length;
    }
    // A whole model name typed in one go beats a single shared word.
    if (words.join(' ').length > 3 && haystack.includes(words.join(' '))) score += 6;
    if (score > bestScore) {
      bestScore = score;
      best = car;
    }
  }
  return bestScore >= 4 ? best : null;
}

/** A short, honest answer plus whether a person should take over. */
function answer(db, text) {
  const raw = String(text || '').slice(0, 500);
  const value = normalise(raw);
  const car = findCar(db, raw);
  const wants = {
    price: AR.price.test(value),
    installment: AR.installment.test(value),
    available: AR.available.test(value),
    branch: AR.branch.test(value),
    testDrive: AR.testDrive.test(value),
    service: AR.service.test(value),
    tradeIn: AR.tradeIn.test(value),
    thanks: AR.thanks.test(value),
  };

  if (wants.thanks && !car) {
    return { reply: 'العفو. لو احتجت أي حاجة تانية أنا هنا.', handoff: false };
  }

  if (car && (wants.installment || (wants.price && /\d/.test(value)))) {
    const down = Math.round(car.Price * 0.2);
    const months = 60;
    const financed = car.Price - down;
    const monthly = Math.round((financed * (1 + INSTALLMENT_RATE * 5)) / months);
    return {
      reply: `${car.Brand} ${car.Model} ${car.Year} بسعر ${money(car.Price)}. بمقدم 20% (${money(down)}) على 5 سنين، القسط التقريبي ${money(monthly)} في الشهر. الأرقام تقديرية ومحتاجة تأكيد من الموظف.`,
      handoff: false,
    };
  }

  if (car) {
    const specs = [car.BodyType, car.Fuel, car.Transmission, car.Seats ? `${car.Seats} seats` : '', car.Power ? `${car.Power} hp` : '']
      .filter(Boolean)
      .join(' · ');
    return {
      reply: `${car.Brand} ${car.Model} ${car.Year} متوفرة بسعر ${money(car.Price)} في فرع ${car.BranchName}. ${specs}. تحب أحجزلك تجربة قيادة؟`,
      handoff: false,
    };
  }

  if (wants.branch) {
    const branches = db
      .prepare(
        `SELECT b.Name, b.Location, b.Phone, d.OpensAt, d.ClosesAt
         FROM Branch b LEFT JOIN BranchDetail d ON d.BranchID = b.BranchID ORDER BY b.BranchID`,
      )
      .all();
    const lines = branches
      .slice(0, 5)
      .map((b) => `${b.Name}: ${b.Location} · ${b.OpensAt || '09:00'}–${b.ClosesAt || '21:00'} · ${b.Phone}`)
      .join('\n');
    return { reply: `فروعنا:\n${lines}\nكل فرع ليه صفحة بالخريطة ومواعيد العمل من صفحة الفروع.`, handoff: false };
  }

  if (wants.testDrive) {
    return {
      reply: 'تجربة القيادة بتحجز من صفحة العربية نفسها: اختار التاريخ والميعاد وهنأكدلك الحجز. لو محتاج مساعدة في اختيار العربية قولي الميزانية وأنا أقترح.',
      handoff: false,
    };
  }

  if (wants.service) {
    return {
      reply: 'الصيانة وقطع الغيار بتحجز من صفحة عربيتك في حسابك، أو من صفحة الخدمة. قولي الموديل وأنا أقولك أقرب فرع.',
      handoff: false,
    };
  }

  if (wants.tradeIn) {
    return {
      reply: 'عندنا تقييم استبدال: بتدخل ماركة وموديل عربيتك والعداد والحالة، ويطلعلك تقدير سعري فوري، وبعدها موظف يراجع العربية في الفرع.',
      handoff: false,
    };
  }

  if (wants.price || wants.available) {
    const count = db.prepare("SELECT COUNT(*) AS c FROM Car WHERE Status = 'Available'").get().c;
    return {
      reply: `عندنا ${count.toLocaleString('en-US')} عربية متوفرة دلوقتي. قولي الماركة أو الموديل (مثلاً تيجو 8 أو Corolla) وأنا أقولك السعر والفرع.`,
      handoff: false,
    };
  }

  // Nothing matched: a person takes over.
  return {
    reply: 'معلش، السؤال ده محتاج موظف. حوّلت المحادثة لفريق المعرض وهيترد عليك في أقرب وقت. لو تحب تسيب رقمك اكتبه هنا.',
    handoff: true,
  };
}

module.exports = { answer, findCar, INSTALLMENT_RATE };
