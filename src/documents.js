'use strict';
const time = require('./time');
const i18n = require('./i18n');
/**
 * Sales contract and invoice.
 *
 * Both documents are generated from the Sale row plus the car, the customer,
 * the employee and the branch, so they can never disagree with the records.
 */
const ui = require('./ui');
const { h, money, fmtDateTime } = ui;

const { PdfDoc } = require('./pdf');
const pdfArabic = require('./pdf-arabic');

/**
 * The Arabic face, loaded once per process. If the font file is missing the
 * documents still build; the Arabic lines fall back to Helvetica, which is the
 * old behaviour, rather than failing the download.
 */
let arabicFont;
function arabicFace() {
  if (arabicFont === undefined) {
    try {
      arabicFont = pdfArabic.loadFont();
    } catch (err) {
      arabicFont = null;
    }
  }
  return arabicFont;
}

function loadSale(db, saleId) {
  return db
    .prepare(
      `SELECT s.*, c.Brand, c.Model, c.Year, c.Color, c.Price AS ListPrice,
              b.Name AS BranchName, b.Location AS BranchLocation, b.Phone AS BranchPhone,
              cu.Name AS CustomerName, cu.Email AS CustomerEmail, cu.Phone AS CustomerPhone,
              e.Name AS EmployeeName, sa.Email AS EmployeeEmail,
              t.Brand AS TradeBrand, t.Model AS TradeModel, t.ModelYear AS TradeYear,
              t.Plate AS TradePlate, t.Value AS TradeValue
       FROM LiveSale s
       JOIN Car c ON c.CarID = s.CarID
       JOIN Branch b ON b.BranchID = c.BranchID
       JOIN Customer cu ON cu.CustomerID = s.CustomerID
       JOIN Employee e ON e.EmployeeID = s.EmployeeID
       LEFT JOIN StaffAccount sa ON sa.EmployeeID = e.EmployeeID
       LEFT JOIN SaleTradeIn t ON t.SaleID = s.SaleID
       WHERE s.SaleID = ?`,
    )
    .get(saleId);
}

function canView(ctx, sale) {
  if (!ctx.user) return false;
  if (ctx.user.role === 'admin' || ctx.user.role === 'employee' || ctx.user.role === 'manager') return true;
  return ctx.user.role === 'customer' && sale.CustomerID === ctx.user.id;
}

/**
 * Reference for a purchase request: AH-REQ-2026-0012, the same shape as the
 * invoice (AH-INV-) and the contract (AH-C-). It comes from the request's own
 * number in the database, so it is unique and never reused, and it is worked
 * out when the request is shown rather than stored.
 */
function requestNumber(request) {
  const year = String((request && request.RequestedAt) || '').slice(0, 4) || String(new Date().getFullYear());
  return `AH-REQ-${year}-${String(request.PurchaseRequestID).padStart(4, '0')}`;
}

function documentNumber(prefix, sale) {
  const year = String(sale.SaleDate).slice(0, 4);
  return `AH-${prefix}-${year}-${String(sale.SaleID).padStart(4, '0')}`;
}

function docShell(ctx, title, body, pdfHref = '') {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} &middot; Auto Hub</title>
<link rel="stylesheet" href="/assets/styles.css">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
</head>
<body class="doc-body">
<div class="doc-toolbar">
  <a class="btn btn-ghost btn-sm" href="javascript:history.back()">Back</a>
  ${pdfHref ? `<a class="btn btn-primary btn-sm" href="${h(pdfHref)}">Download PDF</a>` : ''}
</div>
${body}
</body>
</html>`;
  return ctx.html(html);
}

/**
 * The five terms on the sales contract, in the language the document is shown
 * in. They carry the agreed price, the payment method and the branch, so they
 * cannot go through the page-wide dictionary: they are built here instead.
 */
function contractTerms(sale) {
  const arabic = sale && sale.lang === 'ar';
  const arabicPrice = `${Number(sale.Amount || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })} ج.م`;
  const price = arabic ? arabicPrice : money(sale.Amount);
  const method = arabic ? i18n.translateText(h(sale.PaymentMethod)) : h(sale.PaymentMethod);
  const branch = arabic ? i18n.translateText(h(sale.BranchName)) : h(sale.BranchName);
  if (arabic) {
    return [
      `يبيع البائع السيارة الموصوفة أعلاه إلى المشتري، ويشتريها المشتري، بالسعر المتفق عليه ${price}.`,
      `يتم السداد عن طريق ${method}. تنتقل ملكية السيارة إلى المشتري بعد استلام كامل المبلغ.`,
      'يقر البائع بأن السيارة خالية من أي مطالبة أو حق حجز أو قسط غير مسدد.',
      `تُسلَّم السيارة في ${branch} مع أوراق الترخيص والمفاتيح.`,
      'أي زيارة صيانة بعد التسليم تُسجَّل في سجل صيانة السيارة في نظام أوتو هب.',
    ];
  }
  return [
    `The seller sells the vehicle described above to the buyer, and the buyer buys it, for the agreed price of ${price}.`,
    `Payment is made by ${method}. Ownership of the vehicle passes to the buyer once the full amount is received.`,
    'The seller confirms that the vehicle is free of any claim, lien or unpaid instalment.',
    `The vehicle is handed over at ${branch} with its registration documents and keys.`,
    "Any service visit after the handover is recorded in the vehicle's service history in the Auto Hub system.",
  ];
}

function contract(ctx) {
  const sale = loadSale(ctx.db, Number(ctx.params.id));
  if (!sale) return ctx.notFound();
  if (!canView(ctx, sale)) return ctx.forbidden();
  sale.lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';

  const body = `
  <article class="doc">
    <header class="doc-head">
      <div>
        <p class="doc-brand">Auto Hub</p>
        <p class="muted small"><span>${h(sale.BranchName)}</span> &middot; <bdi class="doc-address">${h(sale.BranchLocation)}</bdi> &middot; <bdi class="doc-phone">${h(sale.BranchPhone)}</bdi></p>
      </div>
      <div class="doc-meta">
        <p class="doc-title">Sales contract</p>
        <p class="muted small">Contract no. ${h(documentNumber('C', sale))}</p>
        <p class="muted small">Date ${h(fmtDateTime(sale.SaleDate))}</p>
      </div>
    </header>

    <section class="doc-section">
      <h2>Parties</h2>
      <div class="doc-two">
        <div>
          <p class="doc-label">Seller</p>
          <p><strong>${h(sale.BranchName)}</strong></p>
          <p class="muted small">${h(sale.BranchLocation)}</p>
          <p class="muted small"><span>Sales employee:</span> ${h(sale.EmployeeName)} (${h(sale.EmployeeEmail)})</p>
        </div>
        <div>
          <p class="doc-label">Buyer</p>
          <p><strong>${h(sale.CustomerName)}</strong></p>
          <p class="muted small">${h(sale.CustomerEmail)}</p>
          <p class="muted small"><bdi class="doc-phone">${h(sale.CustomerPhone)}</bdi></p>
        </div>
      </div>
    </section>

    <section class="doc-section">
      <h2>Vehicle</h2>
      <table class="doc-table">
        <tbody>
          <tr><th>Stock number</th><td>AH-${String(sale.CarID).padStart(4, '0')}</td></tr>
          <tr><th>Make and model</th><td>${h(sale.Brand)} ${h(sale.Model)}</td></tr>
          <tr><th>Model year</th><td>${h(sale.Year)}</td></tr>
          <tr><th>Colour</th><td>${h(sale.Color)}</td></tr>
          <tr><th>List price</th><td>${money(sale.ListPrice)}</td></tr>
          <tr><th>Agreed price</th><td><strong>${money(sale.Amount)}</strong></td></tr>
          <tr><th>Payment method</th><td>${h(sale.PaymentMethod)}</td></tr>
        </tbody>
      </table>
    </section>

    <section class="doc-section">
      <h2>Terms</h2>
      <ol class="doc-terms">
        ${contractTerms(sale)
          .map((term) => `<li>${term}</li>`)
          .join('\n        ')}
      </ol>
    </section>

    <section class="doc-signatures">
      <div>
        <p class="doc-label">Seller</p>
        <p class="sign-line"></p>
        <p class="muted small">${h(sale.EmployeeName)} - ${sale.lang === 'ar' ? i18n.translateText('Auto Hub') : 'Auto Hub'}</p>
      </div>
      <div>
        <p class="doc-label">Buyer</p>
        <p class="sign-line"></p>
        <p class="muted small">${h(sale.CustomerName)}</p>
      </div>
    </section>
  </article>`;
  return docShell(ctx, 'Sales contract', body, `${ctx.path}.pdf`);
}

function invoice(ctx) {
  const sale = loadSale(ctx.db, Number(ctx.params.id));
  if (!sale) return ctx.notFound();
  if (!canView(ctx, sale)) return ctx.forbidden();

  const discount = Number(sale.ListPrice) - Number(sale.Amount);
  const body = `
  <article class="doc">
    <header class="doc-head">
      <div>
        <p class="doc-brand">Auto Hub</p>
        <p class="muted small"><span>${h(sale.BranchName)}</span> &middot; <bdi class="doc-address">${h(sale.BranchLocation)}</bdi> &middot; <bdi class="doc-phone">${h(sale.BranchPhone)}</bdi></p>
      </div>
      <div class="doc-meta">
        <p class="doc-title">Invoice</p>
        <p class="muted small">Invoice no. ${h(documentNumber('INV', sale))}</p>
        <p class="muted small">Date ${h(fmtDateTime(sale.SaleDate))}</p>
        <p class="doc-paid">PAID</p>
      </div>
    </header>

    <section class="doc-section">
      <div class="doc-two">
        <div>
          <p class="doc-label">Billed to</p>
          <p><strong>${h(sale.CustomerName)}</strong></p>
          <p class="muted small">${h(sale.CustomerEmail)}</p>
          <p class="muted small"><bdi class="doc-phone">${h(sale.CustomerPhone)}</bdi></p>
        </div>
        <div>
          <p class="doc-label">Issued by</p>
          <p><strong>${h(sale.EmployeeName)}</strong></p>
          <p class="muted small">${h(sale.BranchName)}</p>
          <p class="muted small">Contract no. ${h(documentNumber('C', sale))}</p>
        </div>
      </div>
    </section>

    <section class="doc-section">
      <table class="doc-table doc-items">
        <thead>
          <tr><th>Description</th><th class="num">Amount</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>
              ${h(sale.Brand)} ${h(sale.Model)} ${h(sale.Year)} &middot; ${h(sale.Color)}<br>
              <span class="muted small">Stock number <bdi>AH-${String(sale.CarID).padStart(4, '0')}</bdi></span>
            </td>
            <td class="num">${money(sale.ListPrice)}</td>
          </tr>
          ${discount > 0 ? `<tr><td>Discount</td><td class="num">- ${money(discount)}</td></tr>` : ''}
        </tbody>
        <tfoot>
          <tr><td>Total due</td><td class="num"><strong>${money(sale.Amount)}</strong></td></tr>
          <tr><td>Payment method</td><td class="num">${h(sale.PaymentMethod)}</td></tr>
        </tfoot>
      </table>
    </section>

    ${
      sale.TradeBrand
        ? `<section class="doc-section">
      <p class="doc-label">Trade-in taken</p>
      <p>${h(sale.TradeBrand)} ${h(sale.TradeModel)} ${h(String(sale.TradeYear))}${sale.TradePlate ? ` &middot; ${h(sale.TradePlate)}` : ''}</p>
      <p class="muted small">${money(sale.TradeValue)}</p>
    </section>`
        : ''
    }

    <section class="doc-stamp">
      <div class="stamp-box">
        <p class="doc-label">Branch stamp</p>
        <p class="stamp-branch">${h(sale.BranchName)}</p>
      </div>
      <div class="stamp-box">
        <p class="doc-label">Received by</p>
        <p class="sign-line"></p>
        <p class="muted small">${h(sale.CustomerName)}</p>
      </div>
    </section>

    <p class="muted small">Thank you for choosing Auto Hub. Keep this invoice with your contract.</p>
    <p><a class="btn btn-ghost btn-sm" href="${h(ctx.path.replace(/\/invoice$/, '/tax-invoice'))}">Tax invoice (فاتورة ضريبية)</a></p>
  </article>`;
  return docShell(ctx, 'Invoice', body, `${ctx.path}.pdf`);
}

/* ---------------------------------------------------------------------------
 * 154: the receipt the customer takes home
 *
 * Shorter than the invoice and the contract: one page that says what was paid,
 * for which car, by which method and on what date, with a number of its own so
 * it can be found again in the books.
 * ------------------------------------------------------------------------- */

function saleReceipt(ctx) {
  const sale = loadSale(ctx.db, Number(ctx.params.id));
  if (!sale) return ctx.notFound();
  if (!canView(ctx, sale)) return ctx.forbidden();

  const body = `
  <article class="doc">
    <header class="doc-head">
      <div>
        <p class="doc-brand">Auto Hub</p>
        <p class="muted small"><span>${h(sale.BranchName)}</span> &middot; <bdi class="doc-address">${h(sale.BranchLocation)}</bdi> &middot; <bdi class="doc-phone">${h(sale.BranchPhone)}</bdi></p>
      </div>
      <div class="doc-meta">
        <p class="doc-title">Receipt</p>
        <p class="muted small"><span>Receipt no.</span> <bdi>${h(documentNumber('R', sale))}</bdi></p>
        <p class="muted small"><span>Date</span> <bdi>${h(fmtDateTime(sale.SaleDate))}</bdi></p>
        <p class="doc-paid">PAID IN FULL</p>
      </div>
    </header>

    <section class="doc-section">
      <div class="doc-two">
        <div>
          <p class="doc-label">Received from</p>
          <p><strong>${h(sale.CustomerName)}</strong></p>
          <p class="muted small">${h(sale.CustomerEmail)}</p>
          <p class="muted small"><bdi class="doc-phone">${h(sale.CustomerPhone)}</bdi></p>
        </div>
        <div>
          <p class="doc-label">Received by</p>
          <p><strong>${h(sale.EmployeeName)}</strong></p>
          <p class="muted small">${h(sale.BranchName)}</p>
        </div>
      </div>
    </section>

    <section class="doc-section">
      <table class="doc-table doc-items">
        <thead><tr><th>Description</th><th class="num">Amount</th></tr></thead>
        <tbody>
          <tr>
            <td>${h(sale.Brand)} ${h(sale.Model)} ${sale.Year} &middot; ${h(sale.Color)}<br>
              <span class="muted small">Stock number <bdi>AH-${String(sale.CarID).padStart(4, '0')}</bdi></span></td>
            <td class="num">${money(sale.Amount)}</td>
          </tr>
          ${sale.TradeBrand ? `<tr><td>Trade-in taken: ${h(sale.TradeBrand)} ${h(sale.TradeModel)} ${h(String(sale.TradeYear))}${sale.TradePlate ? ` &middot; ${h(sale.TradePlate)}` : ''}</td><td class="num">- ${money(sale.TradeValue)}</td></tr>` : ''}
        </tbody>
        <tfoot>
          <tr><td>Total received</td><td class="num"><strong>${money(sale.Amount)}</strong></td></tr>
          <tr><td>Payment method</td><td class="num">${h(sale.PaymentMethod)}</td></tr>
        </tfoot>
      </table>
    </section>

    <p class="muted small">Thank you for choosing Auto Hub. This receipt confirms the payment above; keep it with your invoice and your contract.</p>
    <p><a class="btn btn-ghost btn-sm" href="${h(ctx.path.replace(/\/receipt$/, '/invoice'))}">Invoice</a></p>
  </article>`;
  return docShell(ctx, 'Receipt', body, `${ctx.path}.pdf`);
}

/* ---------------------------------------------------------------------------
 * PDF versions of the two documents
 * ------------------------------------------------------------------------- */

function pdfHeader(doc, sale, title, number) {
  doc.text('Auto Hub', 48, 62, { size: 22, bold: true });
  doc.text(sale.BranchName, 48, 82, { size: 10 });
  doc.text(sale.BranchLocation, 48, 96, { size: 10 });
  doc.text(sale.BranchPhone, 48, 110, { size: 10 });
  doc.right(title.toUpperCase(), 547, 62, { size: 18, bold: true });
  doc.right(`No. ${number}`, 547, 84, { size: 10 });
  doc.right(`Date ${time.isoDate(sale.SaleDate)}`, 547, 98, { size: 10 });
  doc.line(48, 128, 547, 128, 1.2);
}

function pdfParties(doc, sale, y) {
  doc.text('Billed to', 48, y, { size: 11, bold: true });
  doc.text(sale.CustomerName, 48, y + 16);
  doc.text(sale.CustomerEmail || '', 48, y + 30, { size: 10 });
  doc.text(sale.CustomerPhone || '', 48, y + 44, { size: 10 });
  doc.text('Sold by', 330, y, { size: 11, bold: true });
  doc.text(sale.EmployeeName, 330, y + 16);
  doc.text(sale.EmployeeEmail || '', 330, y + 30, { size: 10 });
  doc.text(sale.BranchName, 330, y + 44, { size: 10 });
}

function pdfLineItem(doc, sale, y) {
  const egp = (value) => `EGP ${Number(value).toLocaleString('en-US')}`;
  doc.rect(48, y - 12, 499, 22);
  const cols = doc.resolveRow([{ value: 'Amount', right: 539 }]);
  doc.text('Description', 56, y, { size: 10, bold: true });
  doc.row(cols, y, { size: 10, bold: true });
  y += 28;
  doc.text(`${sale.Brand} ${sale.Model} ${sale.Year} - ${sale.Color}`, 56, y);
  doc.right(egp(sale.ListPrice), 539, y);
  y += 15;
  doc.text(`Stock number AH-${String(sale.CarID).padStart(4, '0')}`, 56, y, { size: 9 });
  y += 20;
  const discount = Number(sale.ListPrice) - Number(sale.Amount);
  if (discount > 0) {
    doc.text('Discount', 56, y);
    doc.right(`- ${egp(discount)}`, 539, y);
    y += 16;
  }
  doc.line(48, y + 2, 547, y + 2);
  y += 20;
  doc.text('Total due', 56, y, { size: 12, bold: true });
  doc.right(egp(sale.Amount), 539, y, { size: 12, bold: true });
  y += 18;
  doc.text(`Payment method: ${sale.PaymentMethod}`, 56, y, { size: 10 });
  return y;
}

function buildInvoicePdf(sale) {
  const doc = new PdfDoc(arabicFace());
  pdfHeader(doc, sale, 'Invoice', documentNumber('I', sale));
  pdfParties(doc, sale, 160);
  let y = pdfLineItem(doc, sale, 236);
  y += 40;
  doc.text('Thank you for choosing Auto Hub. Keep this invoice with your contract.', 48, y, { size: 10 });
  // The paper copy is stamped at the branch, so the printable one leaves room.
  const stampY = y + 26;
  doc.rect(48, stampY, 220, 84);
  doc.text('Branch stamp', 58, stampY + 18, { size: 9 });
  doc.text(sale.BranchName, 58, stampY + 44, { size: 11, bold: true });
  doc.rect(327, stampY, 220, 84);
  doc.text('Received by', 337, stampY + 18, { size: 9 });
  doc.line(337, stampY + 54, 537, stampY + 54);
  doc.text(sale.CustomerName, 337, stampY + 74, { size: 10 });
  doc.text('Auto Hub - car showroom management system', 48, 800, { size: 8 });
  return doc.build();
}


/* ---------------------------------------------------------------------------
 * The invoice in Arabic.
 *
 * An Egyptian customer should not be handed an English invoice. The layout is
 * mirrored: every label sits against the right edge, the amounts against the
 * left, and the table runs right to left like the page itself.
 * ------------------------------------------------------------------------- */

function arHeader(doc, sale, title, number) {
  doc.right('أوتو هب', 547, 62, { size: 22, bold: true });
  doc.right(ar(sale.BranchName), 547, 82, { size: 10 });
  doc.right(ar(sale.BranchLocation), 547, 96, { size: 10 });
  doc.right(sale.BranchPhone, 547, 110, { size: 10 });
  doc.text(title, 48, 62, { size: 18, bold: true });
  doc.text(`رقم ${number}`, 48, 84, { size: 10 });
  doc.text(`التاريخ ${time.isoDate(sale.SaleDate)}`, 48, 98, { size: 10 });
  doc.line(48, 128, 547, 128, 1.2);
}

function arParties(doc, sale, y, { buyer = 'فاتورة إلى', seller = 'البيع بواسطة' } = {}) {
  doc.right(buyer, 547, y, { size: 11, bold: true });
  doc.right(ar(sale.CustomerName), 547, y + 16);
  doc.right(sale.CustomerEmail || '', 547, y + 30, { size: 10 });
  doc.right(sale.CustomerPhone || '', 547, y + 44, { size: 10 });
  doc.text(seller, 48, y, { size: 11, bold: true });
  doc.text(ar(sale.EmployeeName), 48, y + 16);
  doc.text(sale.EmployeeEmail || '', 48, y + 30, { size: 10 });
  doc.text(ar(sale.BranchName), 48, y + 44, { size: 10 });
}

/** Data that already reads Arabic on the page reads Arabic on the paper too. */
function ar(value) {
  return i18n.translateText(String(value || ''));
}

function arMoney(value) {
  return `ج.م ${Number(value).toLocaleString('en-US')}`;
}

function arLineItem(doc, sale, y) {
  doc.rect(48, y - 12, 499, 22);
  doc.right('الوصف', 539, y, { size: 10, bold: true });
  doc.text('المبلغ', 56, y, { size: 10, bold: true });
  y += 28;
  doc.right(`${sale.Brand} ${sale.Model} ${sale.Year}`, 539, y);
  doc.text(arMoney(sale.ListPrice), 56, y);
  y += 15;
  doc.right(`رقم المخزون AH-${String(sale.CarID).padStart(4, '0')}`, 539, y, { size: 9 });
  y += 20;
  const discount = Number(sale.ListPrice) - Number(sale.Amount);
  if (discount > 0) {
    doc.right('خصم', 539, y);
    doc.text(`- ${arMoney(discount)}`, 56, y);
    y += 16;
  }
  doc.line(48, y + 2, 547, y + 2);
  y += 20;
  doc.right('الإجمالي المستحق', 539, y, { size: 12, bold: true });
  doc.text(arMoney(sale.Amount), 56, y, { size: 12, bold: true });
  y += 18;
  doc.right(`طريقة الدفع: ${ar(sale.PaymentMethod)}`, 539, y, { size: 10 });
  return y;
}

function buildInvoicePdfArabic(sale) {
  const doc = new PdfDoc(arabicFace());
  arHeader(doc, sale, 'فاتورة', documentNumber('I', sale));
  arParties(doc, sale, 160);
  let y = arLineItem(doc, sale, 236);
  y += 40;
  doc.right('شكرًا لاختيارك أوتو هب. احتفظ بالفاتورة دي مع العقد.', 547, y, { size: 10 });
  const stampY = y + 26;
  doc.rect(48, stampY, 220, 84);
  doc.right('ختم الفرع', 258, stampY + 18, { size: 9 });
  doc.right(ar(sale.BranchName), 258, stampY + 44, { size: 11, bold: true });
  doc.rect(327, stampY, 220, 84);
  doc.right('استلم بواسطة', 537, stampY + 18, { size: 9 });
  doc.line(337, stampY + 54, 537, stampY + 54);
  doc.right(ar(sale.CustomerName), 537, stampY + 74, { size: 10 });
  doc.right('أوتو هب - نظام إدارة معارض السيارات', 547, 800, { size: 8 });
  return doc.build();
}

function buildReceiptPdf(sale) {
  const doc = new PdfDoc(arabicFace());
  pdfHeader(doc, sale, 'Receipt', documentNumber('R', sale));
  pdfParties(doc, sale, 160);
  let y = pdfLineItem(doc, sale, 236);
  y += 30;
  doc.text('Paid in full', 48, y, { size: 12, bold: true });
  doc.text('Thank you for choosing Auto Hub. This receipt confirms the payment above.', 48, y + 26, { size: 10 });
  doc.text('Auto Hub - car showroom management system', 48, 800, { size: 8 });
  return doc.build();
}

function buildReceiptPdfArabic(sale) {
  const doc = new PdfDoc(arabicFace());
  arHeader(doc, sale, 'إيصال', documentNumber('R', sale));
  arParties(doc, sale, 160, { buyer: 'مستلم من', seller: 'مستلم بواسطة' });
  let y = arLineItem(doc, sale, 236);
  y += 30;
  doc.right('مدفوع بالكامل', 547, y, { size: 12, bold: true });
  doc.right('شكرًا لاختيارك أوتو هب. الإيصال ده بيأكد الدفع اللي فوق.', 547, y + 26, { size: 10 });
  doc.right('أوتو هب - نظام إدارة معارض السيارات', 547, 800, { size: 8 });
  return doc.build();
}

function buildContractPdf(sale) {
  const doc = new PdfDoc(arabicFace());
  pdfHeader(doc, sale, 'Sales contract', documentNumber('C', sale));
  pdfParties(doc, sale, 160);
  let y = pdfLineItem(doc, sale, 236) + 34;
  doc.text('Terms', 48, y, { size: 11, bold: true });
  y += 18;
  const terms = [
    '1. The seller transfers ownership of the car described above to the buyer on the date of this contract.',
    '2. The buyer confirms the car was inspected and accepted, including its colour, year and stock number.',
    '3. The price and payment method above are final. Any remaining balance is due as agreed with the branch.',
    '4. The car warranty and service schedule are those of the manufacturer, honoured by any Auto Hub branch.',
    '5. This contract is governed by the laws of the Arab Republic of Egypt.',
  ];
  for (const term of terms) {
    doc.text(term, 48, y, { size: 9.5 });
    y += 22;
  }
  y += 22;
  doc.line(48, y, 240, y);
  doc.line(320, y, 512, y);
  doc.text('Seller', 48, y + 14, { size: 10, bold: true });
  doc.text('Buyer', 320, y + 14, { size: 10, bold: true });
  doc.text(sale.EmployeeName, 48, y + 28, { size: 9 });
  doc.text(sale.CustomerName, 320, y + 28, { size: 9 });
  return doc.build();
}

/**
 * 144: the contract as paper, in the reader's language.
 *
 * The page read Arabic and the PDF did not: a customer who printed the contract
 * from an Arabic session got five English terms and Latin signature lines. This
 * is the same document as buildContractPdf, laid out right to left with the
 * Arabic terms the page already shows, and a box for the branch stamp.
 */
function buildContractPdfArabic(sale) {
  const doc = new PdfDoc(arabicFace());
  arHeader(doc, sale, 'عقد بيع', documentNumber('C', sale));
  arParties(doc, sale, 160, { buyer: 'المشتري', seller: 'البائع' });
  let y = arLineItem(doc, sale, 236) + 30;

  doc.right('الشروط', 547, y, { size: 11, bold: true });
  y += 18;
  const terms = [
    '١. يبيع البائع السيارة الموصوفة أعلاه إلى المشتري، ويشتريها المشتري، بالسعر المتفق عليه.',
    '٢. يقر المشتري أنه عاين السيارة وقبلها، بما في ذلك اللون وسنة الموديل ورقم المخزون.',
    '٣. السعر وطريقة السداد أعلاه نهائيان، وأي مبلغ متبقٍّ يستحق كما يتفق عليه مع الفرع.',
    '٤. ضمان السيارة وجدول صيانتها هما ضمان وجدول المصنع، ويُحترمان في أي فرع من أوتو هب.',
    '٥. يخضع هذا العقد لأحكام قوانين جمهورية مصر العربية.',
  ];
  for (const term of terms) {
    doc.right(term, 547, y, { size: 9.5 });
    y += 22;
  }

  y += 24;
  doc.line(48, y, 240, y);
  doc.line(320, y, 512, y);
  doc.text('البائع', 48, y + 14, { size: 10, bold: true });
  doc.right('المشتري', 512, y + 14, { size: 10, bold: true });
  doc.text(ar(sale.EmployeeName), 48, y + 30, { size: 9 });
  doc.right(ar(sale.CustomerName), 512, y + 30, { size: 9 });

  const stampY = y + 50;
  doc.rect(48, stampY, 220, 84);
  doc.right('ختم الفرع', 258, stampY + 18, { size: 9 });
  doc.right(ar(sale.BranchName), 258, stampY + 44, { size: 11, bold: true });
  doc.right('أوتو هب - نظام إدارة معارض السيارات', 547, 800, { size: 8 });
  return doc.build();
}

function sendPdf(ctx, sale, kind) {
  const arabic = ctx.session && ctx.session.lang === 'ar';
  const builders = {
    contract: [buildContractPdf, buildContractPdfArabic, 'C', 'contract'],
    invoice: [buildInvoicePdf, buildInvoicePdfArabic, 'I', 'invoice'],
    receipt: [buildReceiptPdf, buildReceiptPdfArabic, 'R', 'receipt'],
  };
  const [english, arabicPdf, prefix, name] = builders[kind] || builders.invoice;
  const body = arabic ? arabicPdf(sale) : english(sale);
  const fileName = `${name}-${documentNumber(prefix, sale)}.pdf`;
  return {
    kind: 'binary',
    status: 200,
    body,
    contentType: 'application/pdf',
    headers: { 'Content-Disposition': `attachment; filename="${fileName}"` },
  };
}

function contractPdf(ctx) {
  const sale = loadSale(ctx.db, Number(ctx.params.id));
  if (!sale) return ctx.notFound();
  if (!canView(ctx, sale)) return ctx.forbidden();
  return sendPdf(ctx, sale, 'contract');
}

function invoicePdf(ctx) {
  const sale = loadSale(ctx.db, Number(ctx.params.id));
  if (!sale) return ctx.notFound();
  if (!canView(ctx, sale)) return ctx.forbidden();
  return sendPdf(ctx, sale, 'invoice');
}

/* ---------------------------------------------------------------------------
 * Egyptian tax invoice (فاتورة ضريبية)
 * ------------------------------------------------------------------------- */

const VAT_RATE = 0.14;

function saleReceiptPdf(ctx) {
  const sale = loadSale(ctx.db, Number(ctx.params.id));
  if (!sale) return ctx.notFound();
  if (!canView(ctx, sale)) return ctx.forbidden();
  return sendPdf(ctx, sale, 'receipt');
}

function taxNumbers(sale) {
  const total = Number(sale.Amount);
  const subtotal = Math.round((total / (1 + VAT_RATE)) * 100) / 100;
  return { total, subtotal, vat: Math.round((total - subtotal) * 100) / 100 };
}

function taxInfoFor(db, carId) {
  return (
    db
      .prepare('SELECT t.* FROM BranchTaxInfo t JOIN Car c ON c.BranchID = t.BranchID WHERE c.CarID = ?')
      .get(carId) || { TaxRegistrationNumber: '-', CommercialRegister: '-' }
  );
}

function taxInvoice(ctx) {
  const sale = loadSale(ctx.db, Number(ctx.params.id));
  if (!sale) return ctx.notFound();
  if (!canView(ctx, sale)) return ctx.forbidden();
  const tax = taxInfoFor(ctx.db, sale.CarID);
  const { total, subtotal, vat } = taxNumbers(sale);
  const number = documentNumber('T', sale);

  const body = `
  <article class="doc">
    <header class="doc-head">
      <div>
        <p class="doc-brand">Auto Hub</p>
        <p class="muted small"><span>${h(sale.BranchName)}</span> &middot; <bdi class="doc-address">${h(sale.BranchLocation)}</bdi> &middot; <bdi class="doc-phone">${h(sale.BranchPhone)}</bdi></p>
        <p class="muted small">Tax registration no. ${h(tax.TaxRegistrationNumber)} &middot; Commercial register ${h(tax.CommercialRegister)}</p>
      </div>
      <div class="doc-meta">
        <p class="doc-title">Tax invoice</p>
        <p class="muted small" dir="rtl">فاتورة ضريبية</p>
        <p class="muted small">Invoice no. ${h(number)}</p>
        <p class="muted small">Date ${h(fmtDateTime(sale.SaleDate))}</p>
      </div>
    </header>

    <section class="doc-section">
      <h2>Buyer</h2>
      <p>${h(sale.CustomerName)}<br><span class="muted small">${h(sale.CustomerEmail || '')} &middot; ${h(sale.CustomerPhone || '')}</span></p>
    </section>

    <section class="doc-section">
      <table class="doc-table">
        <thead>
          <tr><th>Description</th><th class="num">Qty</th><th class="num">Unit price (excl. VAT)</th><th class="num">Amount</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>${h(sale.Brand)} ${h(sale.Model)} ${h(sale.Year)} &middot; ${h(sale.Color)}<br>
              <span class="muted small">Stock number <bdi>AH-${String(sale.CarID).padStart(4, '0')}</bdi></span></td>
            <td class="num">1</td>
            <td class="num">${money(subtotal)}</td>
            <td class="num">${money(subtotal)}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr><td colspan="3">Subtotal (excl. VAT)</td><td class="num">${money(subtotal)}</td></tr>
          <tr><td colspan="3">VAT 14%</td><td class="num">${money(vat)}</td></tr>
          <tr><td colspan="3"><strong>Total including VAT</strong></td><td class="num"><strong>${money(total)}</strong></td></tr>
        </tfoot>
      </table>
    </section>

    <p class="muted small">Issued under the Egyptian Value Added Tax Law no. 67 of 2016. Payment method: ${h(sale.PaymentMethod)}.</p>
    <p class="muted small" dir="rtl">صادرة وفقًا لقانون الضريبة على القيمة المضافة رقم ٦٧ لسنة ٢٠١٦.</p>
    <p><a class="btn btn-ghost btn-sm" href="${h(ctx.path.replace(/\/tax-invoice$/, '/invoice'))}">Back to the invoice</a></p>
  </article>`;
  return docShell(ctx, 'Tax invoice', body, `${ctx.path}.pdf`);
}

function buildTaxInvoicePdf(sale, tax) {
  /* The page this PDF belongs to is bilingual on purpose - an Egyptian tax
     invoice carries both languages - but the PDF was English only, so the
     Arabic session downloaded a document with no Arabic on it at all while the
     invoice, the receipt and the contract beside it were Arabic. It carries the
     same two Arabic lines the page carries: the document's name and the law it
     is issued under. */
  const arabic = sale && sale.lang === 'ar';
  const doc = new PdfDoc(arabicFace());
  // Amounts are printed without the currency inside the table so the columns
  // cannot collide; the header says the currency once.
  const egp = (value) => Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const { total, subtotal, vat } = taxNumbers(sale);
  doc.text('Auto Hub', 48, 62, { size: 22, bold: true });
  doc.text(sale.BranchName, 48, 82, { size: 10 });
  doc.text(sale.BranchLocation, 48, 96, { size: 10 });
  doc.text(sale.BranchPhone, 48, 110, { size: 10 });
  doc.text(`Tax registration no. ${tax.TaxRegistrationNumber}`, 48, 124, { size: 9 });
  doc.text(`Commercial register ${tax.CommercialRegister}`, 48, 137, { size: 9 });
  doc.right('TAX INVOICE', 547, 62, { size: 18, bold: true });
  if (arabic) doc.right('فاتورة ضريبية', 547, 80, { size: 11 });
  doc.right(`No. ${documentNumber('T', sale)}`, 547, arabic ? 98 : 84, { size: 10 });
  doc.right(`Date ${time.isoDate(sale.SaleDate)}`, 547, arabic ? 112 : 98, { size: 10 });
  doc.line(48, 150, 547, 150, 1.2);

  doc.text('Buyer', 48, 176, { size: 11, bold: true });
  doc.text(sale.CustomerName, 48, 192);
  doc.text(sale.CustomerEmail || '', 48, 206, { size: 10 });
  doc.text(sale.CustomerPhone || '', 48, 220, { size: 10 });

  let y = 258;
  doc.rect(48, y - 12, 499, 22);
  const cols = doc.resolveRow([
    { value: 'Qty', right: 360 },
    { value: 'Unit price (EGP)', right: 480 },
    { value: 'Amount (EGP)', right: 547 },
  ]);
  doc.text('Description', 56, y, { size: 10, bold: true });
  doc.row(cols, y, { size: 10, bold: true });
  y += 28;
  doc.text(`${sale.Brand} ${sale.Model} ${sale.Year} - ${sale.Color}`, 56, y);
  doc.right('1', cols[0].right, y, { size: 9 });
  doc.right(egp(subtotal), cols[1].right, y, { size: 9 });
  doc.right(egp(subtotal), cols[2].right, y, { size: 9 });
  y += 15;
  doc.text(`Stock number AH-${String(sale.CarID).padStart(4, '0')}`, 56, y, { size: 9 });
  y += 26;
  doc.line(48, y, 547, y);
  y += 18;
  doc.text('Subtotal (excl. VAT)', 300, y, { size: 10 });
  doc.right(egp(subtotal), 547, y, { size: 10 });
  y += 16;
  doc.text('VAT 14%', 300, y, { size: 10 });
  doc.right(egp(vat), 547, y, { size: 10 });
  y += 18;
  doc.text('Total including VAT (EGP)', 300, y, { size: 11, bold: true });
  doc.right(egp(total), 547, y, { size: 11, bold: true });
  y += 34;
  doc.text('Issued under the Egyptian Value Added Tax Law no. 67 of 2016.', 48, y, { size: 9 });
  if (arabic) doc.text('صادرة وفقًا لقانون الضريبة على القيمة المضافة رقم ٦٧ لسنة ٢٠١٦.', 48, y + 13, { size: 9 });
  doc.text(`Payment method: ${sale.PaymentMethod}`, 48, arabic ? y + 30 : y + 14, { size: 9 });
  return doc.build();
}

function taxInvoicePdf(ctx) {
  const sale = loadSale(ctx.db, Number(ctx.params.id));
  if (!sale) return ctx.notFound();
  if (!canView(ctx, sale)) return ctx.forbidden();
  // The document's language comes from the session, the way the contract page
  // does it; loadSale does not know who is reading.
  sale.lang = ctx.session && ctx.session.lang === 'ar' ? 'ar' : 'en';
  const tax = taxInfoFor(ctx.db, sale.CarID);
  return {
    kind: 'binary',
    status: 200,
    body: buildTaxInvoicePdf(sale, tax),
    contentType: 'application/pdf',
    headers: { 'Content-Disposition': `attachment; filename="tax-invoice-${documentNumber('T', sale)}.pdf"` },
  };
}

/* ---------------------------------------------------------------------------
 * Printable service history of one car
 * ------------------------------------------------------------------------- */

function serviceRecords(db, carId) {
  return db
    .prepare(
      `SELECT m.*, COALESCE(st.Status, 'Scheduled') AS ServiceStatus, cu.Name AS CustomerName
       FROM Maintenance m
       LEFT JOIN ServiceStatus st ON st.MaintenanceID = m.MaintenanceID
       JOIN Customer cu ON cu.CustomerID = m.CustomerID
       WHERE m.CarID = ? ORDER BY m.ServiceDate DESC`,
    )
    .all(carId);
}

function historyPdf(ctx) {
  const db = ctx.db;
  const car = db
    .prepare(
      'SELECT c.*, b.Name AS BranchName, b.Location AS BranchLocation FROM Car c JOIN Branch b ON b.BranchID = c.BranchID WHERE c.CarID = ?',
    )
    .get(Number(ctx.params.id));
  if (!car) return ctx.notFound();

  const user = ctx.user;
  const isStaff = user && (user.role === 'admin' || user.role === 'employee' || user.role === 'manager');
  const sale = db.prepare('SELECT * FROM LiveSale WHERE CarID = ?').get(car.CarID);
  const isOwner = user && user.role === 'customer' && sale && sale.CustomerID === user.id;
  if (!isStaff && !isOwner) return ctx.forbidden();

  const records = serviceRecords(db, car.CarID);
  const owner = sale ? db.prepare('SELECT Name FROM Customer WHERE CustomerID = ?').get(sale.CustomerID) : null;
  const arabicPage = ctx.session && ctx.session.lang === 'ar';
  if (arabicPage) {
    /* The page this PDF is printed from is Arabic, and every other document a
       customer can download has an Arabic version; this one was English only,
       so an Arabic visitor pressed an Arabic button and got an English sheet.
       The layout is mirrored the way the Arabic invoice's is: the showroom on
       the right, the document's name and its numbers on the left. */
    const ar = (value) => i18n.translateText(String(value == null ? '' : value));
    const money = (value) => `${Number(value).toLocaleString('en-US')} ج.م`;
    const arDoc = new PdfDoc(arabicFace());
    arDoc.right('أوتو هب', 547, 62, { size: 22, bold: true });
    arDoc.right(ar(car.BranchName), 547, 82, { size: 10 });
    arDoc.right(ar(car.BranchLocation || ''), 547, 96, { size: 10 });
    arDoc.text(ar('Service history'), 48, 62, { size: 16, bold: true });
    arDoc.text(`${ar('Stock number')} AH-${String(car.CarID).padStart(4, '0')}`, 48, 84, { size: 10 });
    arDoc.text(`${ar('Printed on')} ${time.today()}`, 48, 98, { size: 10 });
    arDoc.line(48, 118, 547, 118, 1.2);

    arDoc.right(`${car.Brand} ${car.Model} ${car.Year} - ${ar(car.Color)}`, 547, 144, { size: 13, bold: true });
    if (owner) {
      const label = `${ar('Owner')}:`;
      arDoc.right(label, 547, 162, { size: 10 });
      arDoc.right(owner.Name, 547 - arDoc.widthOf(label, { size: 10 }) - 6, 162, { size: 10 });
    }

    let ay = 198;
    arDoc.rect(48, ay - 12, 499, 22);
    arDoc.right(ar('Date'), 539, ay, { size: 10, bold: true });
    arDoc.right(ar('Work done'), 380, ay, { size: 10, bold: true });
    arDoc.right(ar('Status'), 175, ay, { size: 10, bold: true });
    arDoc.right(ar('Cost'), 90, ay, { size: 10, bold: true });
    ay += 26;

    if (!records.length) {
      arDoc.right(ar('No service records yet.'), 539, ay, { size: 10 });
      ay += 18;
    }
    let arTotal = 0;
    for (const record of records.slice(0, 22)) {
      arDoc.right(time.wallDay(record.ServiceDate), 539, ay, { size: 9 });
      arDoc.right(arDoc.fit(String(record.Description), 190, { size: 9 }), 380, ay, { size: 9 });
      arDoc.right(ar(record.ServiceStatus), 175, ay, { size: 9 });
      arDoc.right(money(record.Cost), 90, ay, { size: 9 });
      if (record.ServiceStatus === 'Completed') arTotal += Number(record.Cost);
      ay += 17;
    }
    ay += 10;
    arDoc.line(48, ay, 547, ay);
    ay += 18;
    arDoc.right(`${ar('Total cost of completed work')}: ${money(arTotal)}`, 547, ay, { size: 11, bold: true });

    return {
      kind: 'binary',
      status: 200,
      body: arDoc.build(),
      contentType: 'application/pdf',
      headers: { 'Content-Disposition': `attachment; filename="service-history-AH-${String(car.CarID).padStart(4, '0')}-ar.pdf"` },
    };
  }

  const doc = new PdfDoc(arabicFace());
  const egp = (value) => `EGP ${Number(value).toLocaleString('en-US')}`;

  doc.text('Auto Hub', 48, 62, { size: 22, bold: true });
  doc.text(car.BranchName, 48, 82, { size: 10 });
  doc.text(car.BranchLocation || '', 48, 96, { size: 10 });
  doc.right('SERVICE HISTORY', 547, 62, { size: 16, bold: true });
  doc.right(`Stock number AH-${String(car.CarID).padStart(4, '0')}`, 547, 84, { size: 10 });
  doc.right(`Printed ${time.today()}`, 547, 98, { size: 10 });
  doc.line(48, 118, 547, 118, 1.2);

  doc.text(`${car.Brand} ${car.Model} ${car.Year} - ${car.Color}`, 48, 144, { size: 13, bold: true });
  if (sale) {
    if (owner) {
      /* The label and the name are two runs, not one string: mixed in a
         single line, the bidi pass put "Owner" on the right of the Arabic
         name, so the sheet read "أحمد سمير:Owner". */
      doc.text('Owner:', 48, 162, { size: 10 });
      doc.text(owner.Name, 48 + doc.widthOf('Owner:', { size: 10 }) + 6, 162, { size: 10 });
    }
  }

  let y = 198;
  doc.rect(48, y - 12, 499, 22);
  const histCols = doc.resolveRow([{ value: 'Cost', right: 539 }]);
  doc.text('Date', 56, y, { size: 10, bold: true });
  doc.text('Work done', 150, y, { size: 10, bold: true });
  doc.text('Status', 420, y, { size: 10, bold: true });
  doc.row(histCols, y, { size: 10, bold: true });
  y += 26;

  if (!records.length) {
    doc.text('No service records yet.', 56, y, { size: 10 });
    y += 18;
  }
  let total = 0;
  for (const record of records.slice(0, 22)) {
    const description = String(record.Description);
    doc.text(time.wallDay(record.ServiceDate), 56, y, { size: 9 });
    doc.text(doc.fit(description, 250, { size: 9 }), 150, y, { size: 9 });
    doc.text(doc.fit(record.ServiceStatus, 100, { size: 9 }), 420, y, { size: 9 });
    doc.right(egp(record.Cost), histCols[0].right, y, { size: 9 });
    if (record.ServiceStatus === 'Completed') total += Number(record.Cost);
    y += 17;
  }

  y += 10;
  doc.line(48, y, 547, y);
  y += 18;
  doc.text(`Total cost of completed work: EGP ${Number(total).toLocaleString('en-US')}`, 48, y, { size: 11, bold: true });

  return {
    kind: 'binary',
    status: 200,
    body: doc.build(),
    contentType: 'application/pdf',
    headers: { 'Content-Disposition': `attachment; filename="service-history-AH-${String(car.CarID).padStart(4, '0')}.pdf"` },
  };
}

/* ---------------------------------------------------------------------------
 * Receipt for a part payment (idea 22)
 *
 * A customer who transfers a deposit gets a document for the money: how much,
 * by which method, against which car, and what is left to pay afterwards.
 * ------------------------------------------------------------------------- */

function loadPayment(db, id) {
  return db
    .prepare(
      `SELECT p.*, cu.Name AS CustomerName, cu.Email AS CustomerEmail, cu.Phone AS CustomerPhone,
              c.CarID, c.Brand, c.Model, c.Year, c.Color, c.Price AS CarPrice,
              b.Name AS BranchName, b.Location AS BranchLocation, b.Phone AS BranchPhone
       FROM Payment p
       JOIN Customer cu ON cu.CustomerID = p.CustomerID
       LEFT JOIN PurchaseRequest r ON r.PurchaseRequestID = p.PurchaseRequestID
       LEFT JOIN Car c ON c.CarID = r.CarID
       LEFT JOIN Branch b ON b.BranchID = c.BranchID
       WHERE p.PaymentID = ?`,
    )
    .get(id);
}

/** A customer sees only their own payments; staff see every one. */
function canSeePayment(ctx, payment) {
  if (!ctx.user) return false;
  if (ctx.user.role === 'customer') return Number(payment.CustomerID) === Number(ctx.user.id);
  return true;
}

function receiptNumber(payment) {
  const year = String(payment.CreatedAt || '').slice(0, 4) || String(new Date().getFullYear());
  return `RC-${year}-${String(payment.PaymentID).padStart(4, '0')}`;
}

/** Everything paid towards the same car by the same customer. */
function paymentTotals(db, payment) {
  const sumFor = (status) =>
    Number(
      db
        .prepare(
          `SELECT COALESCE(SUM(p.Amount), 0) AS total FROM Payment p
           WHERE p.CustomerID = ? AND p.Status = ?
             AND (p.PurchaseRequestID IS NOT NULL AND p.PurchaseRequestID = ?)`,
        )
        .get(payment.CustomerID, status, payment.PurchaseRequestID).total,
    );
  // One rule, on the page and in the arithmetic: the balance counts money the
  // branch has confirmed. A transfer still being checked is shown on its own
  // line, so no two lines can disagree.
  const paid = sumFor('Confirmed');
  const pending = sumFor('Awaiting review');
  const price = Number(payment.CarPrice || 0);
  return { paid, pending, price, balance: Math.max(0, price - paid) };
}

/** The receipt reads in Arabic; only identifiers stay Latin. */
const RECEIPT_WORDS = {
  title: 'إيصال',
  number: 'رقم الإيصال',
  date: 'التاريخ',
  from: 'استلمنا من',
  against: 'عن',
  description: 'البيان',
  amount: 'المبلغ',
  paid: 'مدفوع ومؤكد حتى الآن',
  pending: 'قيد المراجعة',
  price: 'ثمن السيارة',
  balance: 'المتبقي',
  method: 'طريقة الدفع',
  reference: 'المرجع',
  status: 'الحالة',
  stamp: 'ختم الفرع',
  received: 'استلم',
  thanks: 'شكراً لتعاملكم مع أوتو هب. هذا الإيصال يخص دفعة مقدمة من إجمالي ثمن السيارة.',
  confirmed: 'مؤكد',
  awaiting: 'قيد المراجعة',
  rejected: 'مرفوض',
};

function statusWord(status) {
  if (status === 'Confirmed') return RECEIPT_WORDS.confirmed;
  if (status === 'Rejected') return RECEIPT_WORDS.rejected;
  return RECEIPT_WORDS.awaiting;
}

function egp(value) {
  return `${Number(value).toLocaleString('en-US')} ج.م`;
}

function paymentReceipt(ctx) {
  const payment = loadPayment(ctx.db, Number(ctx.params.id));
  if (!payment) return ctx.notFound();
  if (!canSeePayment(ctx, payment)) return ctx.forbidden();
  const totals = paymentTotals(ctx.db, payment);
  const car = payment.CarID ? `${h(payment.Brand)} ${h(payment.Model)} ${h(payment.Year)}` : 'سيارة من المعرض';

  const body = `
  <article class="doc" dir="rtl">
    <header class="doc-head">
      <div>
        <p class="doc-brand">أوتو هب</p>
        <p class="muted small">${h(payment.BranchName || 'أوتو هب')} &middot; <bdi class="doc-address">${h(payment.BranchLocation || '')}</bdi></p>
      </div>
      <div class="doc-meta">
        <p class="doc-title">${RECEIPT_WORDS.title}</p>
        <p class="muted small">${RECEIPT_WORDS.number} <bdi>${h(receiptNumber(payment))}</bdi></p>
        <p class="muted small">${RECEIPT_WORDS.date} <bdi>${h(fmtDateTime(payment.CreatedAt))}</bdi></p>
        <p class="doc-paid">${h(statusWord(payment.Status))}</p>
      </div>
    </header>

    <section class="doc-section">
      <div class="doc-two">
        <div>
          <p class="doc-label">${RECEIPT_WORDS.from}</p>
          <p><strong>${h(payment.CustomerName)}</strong></p>
          <p class="muted small">${h(payment.CustomerEmail)}</p>
          <p class="muted small"><bdi class="doc-phone">${h(payment.CustomerPhone)}</bdi></p>
        </div>
        <div>
          <p class="doc-label">${RECEIPT_WORDS.against}</p>
          <p><strong>${car}</strong></p>
          <p class="muted small">AH-${payment.CarID ? String(payment.CarID).padStart(4, '0') : '—'}</p>
          <p class="muted small">${h(payment.Method)} &middot; ${RECEIPT_WORDS.reference} <bdi>${h(payment.Reference || '—')}</bdi></p>
        </div>
      </div>
    </section>

    <section class="doc-section">
      <table class="doc-table doc-items">
        <thead><tr><th>${RECEIPT_WORDS.description}</th><th class="num">${RECEIPT_WORDS.amount}</th></tr></thead>
        <tbody>
          <tr><td>دفعة مقدمة من ثمن السيارة</td><td class="num">${egp(payment.Amount)}</td></tr>
        </tbody>
        <tfoot>
          <tr><td>${RECEIPT_WORDS.paid}</td><td class="num"><strong>${egp(totals.paid)}</strong></td></tr>
          <tr><td>${RECEIPT_WORDS.pending}</td><td class="num">${egp(totals.pending)}</td></tr>
          <tr><td>${RECEIPT_WORDS.balance}</td><td class="num">${egp(totals.balance)}</td></tr>
        </tfoot>
      </table>
    </section>

    <p class="muted small">${RECEIPT_WORDS.thanks}</p>
    <p><a class="btn btn-ghost btn-sm" href="/account">رجوع إلى حسابي</a></p>
  </article>`;
  return docShell(ctx, RECEIPT_WORDS.title, body, `${ctx.path}/receipt.pdf`);
}

/**
 * The same receipt, for a visitor reading the site in English.
 *
 * The Arabic receipt is drawn right to left and its words are Arabic, so an
 * English session downloaded an Arabic document. This is the same sheet
 * mirrored: the showroom on the left, the document's name on the right, every
 * label against its own margin. It is a separate builder rather than a switch
 * inside the Arabic one, so the sheet that already prints correctly cannot be
 * disturbed by it.
 */
function buildPaymentReceiptPdfEnglish(payment, totals) {
  const doc = new PdfDoc(arabicFace());
  const RIGHT = 547;
  const LEFT = 48;
  // The shared egp() writes the Arabic currency mark; on the English sheet the
  // amount reads EGP, the way the other English documents write it.
  const egp = (value) => `EGP ${Number(value).toLocaleString('en-US')}`;
  const statusWord = (status) =>
    status === 'Confirmed' ? 'Confirmed' : status === 'Rejected' ? 'Rejected' : 'Under review';

  const labelValue = (label, value, y, { size = 10, valueSize = 9, gap = 8 } = {}) => {
    doc.text(label, LEFT, y, { size });
    doc.right(value, RIGHT, y, { size: valueSize });
    return gap;
  };

  doc.text('Auto Hub', LEFT, 62, { size: 22, bold: true });
  doc.text(payment.BranchName || 'Auto Hub', LEFT, 84, { size: 10 });
  doc.text(payment.BranchLocation || '', LEFT, 98, { size: 10 });
  doc.text(payment.BranchPhone || '', LEFT, 112, { size: 10 });

  doc.right('PAYMENT RECEIPT', RIGHT, 62, { size: 18, bold: true });
  doc.right(`Receipt no. ${receiptNumber(payment)}`, RIGHT, 86, { size: 10 });
  doc.right(`Date ${time.isoDate(payment.CreatedAt)}`, RIGHT, 100, { size: 10 });
  doc.line(48, 128, 547, 128, 1.2);

  doc.text('Received from', LEFT, 158, { size: 11, bold: true });
  doc.text(payment.CustomerName, LEFT, 176, { size: 11 });
  doc.text(payment.CustomerEmail || '', LEFT, 192, { size: 9 });
  doc.text(payment.CustomerPhone || '', LEFT, 206, { size: 9 });

  doc.right('Against', RIGHT, 158, { size: 11, bold: true });
  doc.right(`${payment.Brand || ''} ${payment.Model || ''} ${payment.Year || ''}`.trim(), RIGHT, 176, { size: 11 });
  doc.right(`AH-${String(payment.CarID || '').padStart(4, '0')}`, RIGHT, 192, { size: 9 });
  doc.right(payment.Method, RIGHT, 206, { size: 9 });
  doc.right(payment.Reference || '-', RIGHT, 220, { size: 9 });

  doc.rect(48, 232, 499, 22);
  doc.text('Description', 56, 247, { size: 10, bold: true });
  doc.right('Amount', 539, 247, { size: 10, bold: true });
  doc.text('Deposit against the price of the car', 56, 278, { size: 10 });
  doc.right(egp(payment.Amount), 539, 278, { size: 10 });
  doc.line(48, 294, 547, 294);

  let y = 318;
  for (const [label, value] of [
    ['Car price', totals.price],
    ['Paid and confirmed so far', totals.paid],
    ['Under review', totals.pending],
  ]) {
    doc.text(label, 56, y, { size: 10 });
    doc.right(egp(value), 539, y, { size: 10 });
    y += 20;
  }
  y += 8;
  doc.text('Remaining', 56, y, { size: 12, bold: true });
  doc.right(egp(totals.balance), 539, y, { size: 12, bold: true });

  y += 32;
  labelValue('Status', statusWord(payment.Status), y, { valueSize: 10 });
  y += 18;
  labelValue('Payment method', payment.Method, y, { valueSize: 10 });
  y += 18;
  labelValue('Reference', payment.Reference || '-', y, { valueSize: 10 });

  const stampY = y + 36;
  doc.rect(327, stampY, 220, 84);
  doc.text('Branch stamp', 337, stampY + 18, { size: 9 });
  doc.text(payment.BranchName || 'Auto Hub', 337, stampY + 46, { size: 11, bold: true });
  doc.rect(48, stampY, 220, 84);
  doc.text('Received', 58, stampY + 18, { size: 9 });
  doc.line(58, stampY + 54, 258, stampY + 54);
  doc.text(payment.CustomerName, 58, stampY + 72, { size: 10 });

  doc.text('Thank you for choosing Auto Hub. This receipt covers a deposit against the total price of the car.', 48, stampY + 122, { size: 9 });
  doc.text('Auto Hub - car showroom management system', 48, 800, { size: 9 });
  return doc.build();
}

function paymentReceiptPdf(ctx) {
  const payment = loadPayment(ctx.db, Number(ctx.params.id));
  if (!payment) return ctx.notFound();
  if (!canSeePayment(ctx, payment)) return ctx.forbidden();
  const totals = paymentTotals(ctx.db, payment);
  const english = ctx.session && ctx.session.lang === 'en';
  if (english) {
    return {
      kind: 'binary',
      status: 200,
      body: buildPaymentReceiptPdfEnglish(payment, totals),
      contentType: 'application/pdf',
      headers: { 'Content-Disposition': `attachment; filename="receipt-${receiptNumber(payment)}.pdf"` },
    };
  }
  const W = RECEIPT_WORDS;
  const RIGHT = 547;
  const LEFT = 48;

  const doc = new PdfDoc(arabicFace());

  /**
   * An Arabic label with a Latin value to its left. Drawing them as two runs
   * instead of one mixed string keeps the reference and the method readable
   * without relying on bidi inside a single line.
   */
  const labelValue = (label, value, y, { size = 10, valueSize = 9, gap = 8 } = {}) => {
    doc.right(label, 539, y, { size });
    const labelWidth = doc.widthOf(label, { size });
    // The value is right-aligned too, so an Arabic value grows to the left
    // instead of running into its label.
    doc.right(value, 539 - labelWidth - gap, y, { size: valueSize });
  };

  // The page reads right to left: the showroom is on the right, the document
  // name on the left, and every label sits against its own margin.
  doc.right('أوتو هب', RIGHT, 62, { size: 22, bold: true });
  doc.right(payment.BranchName || 'أوتو هب', RIGHT, 84, { size: 10 });
  doc.right(payment.BranchLocation || '', RIGHT, 98, { size: 10 });
  doc.right(payment.BranchPhone || '', RIGHT, 112, { size: 10 });

  doc.text(W.title, LEFT, 62, { size: 18, bold: true });
  doc.text(`${W.number} ${receiptNumber(payment)}`, LEFT, 86, { size: 10 });
  doc.text(`${W.date} ${time.isoDate(payment.CreatedAt)}`, LEFT, 100, { size: 10 });
  doc.line(48, 128, 547, 128, 1.2);

  doc.right(W.from, RIGHT, 158, { size: 11, bold: true });
  doc.right(payment.CustomerName, RIGHT, 176, { size: 11 });
  doc.right(payment.CustomerEmail || '', RIGHT, 192, { size: 9 });
  doc.right(payment.CustomerPhone || '', RIGHT, 206, { size: 9 });

  doc.text(W.against, LEFT, 158, { size: 11, bold: true });
  doc.text(`${payment.Brand || ''} ${payment.Model || ''} ${payment.Year || ''}`.trim(), LEFT, 176, { size: 11 });
  doc.text(`AH-${String(payment.CarID || '').padStart(4, '0')}`, LEFT, 192, { size: 9 });
  doc.text(`${payment.Method}`, LEFT, 206, { size: 9 });
  doc.text(`${payment.Reference || '—'}`, LEFT, 220, { size: 9 });

  doc.rect(48, 232, 499, 22);
  doc.right(W.description, 539, 247, { size: 10, bold: true });
  doc.text(W.amount, 56, 247, { size: 10, bold: true });
  doc.right('دفعة مقدمة من ثمن السيارة', 539, 278, { size: 10 });
  doc.text(egp(payment.Amount), 56, 278, { size: 10 });
  doc.line(48, 294, 547, 294);

  let y = 318;
  doc.right(W.price, 539, y, { size: 10 });
  doc.text(egp(totals.price), 56, y, { size: 10 });
  y += 20;
  doc.right(W.paid, 539, y, { size: 10 });
  doc.text(egp(totals.paid), 56, y, { size: 10 });
  y += 20;
  doc.right(W.pending, 539, y, { size: 10 });
  doc.text(egp(totals.pending), 56, y, { size: 10 });
  y += 28;
  doc.right(W.balance, 539, y, { size: 12, bold: true });
  doc.text(egp(totals.balance), 56, y, { size: 12, bold: true });

  y += 32;
  labelValue(W.status, statusWord(payment.Status), y, { valueSize: 10 });
  y += 18;
  labelValue(W.method, payment.Method, y, { valueSize: 10 });
  y += 18;
  labelValue(W.reference, payment.Reference || '—', y, { valueSize: 10 });

  const stampY = y + 36;
  doc.rect(327, stampY, 220, 84);
  doc.right(W.stamp, 539, stampY + 18, { size: 9 });
  doc.right(payment.BranchName || 'أوتو هب', 539, stampY + 46, { size: 11, bold: true });
  doc.rect(48, stampY, 220, 84);
  doc.text(W.received, 58, stampY + 18, { size: 9 });
  doc.line(58, stampY + 54, 258, stampY + 54);
  doc.text(payment.CustomerName, 58, stampY + 72, { size: 10 });

  doc.text(W.thanks, 48, stampY + 122, { size: 9 });
  doc.text('أوتو هب - نظام إدارة معارض السيارات', 48, 800, { size: 9 });

  const name = `receipt-${receiptNumber(payment)}.pdf`;
  return {
    kind: 'binary',
    status: 200,
    body: doc.build(),
    contentType: 'application/pdf',
    headers: { 'Content-Disposition': `attachment; filename="${name}"` },
  };
}

module.exports = { requestNumber, contract, invoice, contractPdf, invoicePdf, saleReceipt, saleReceiptPdf, taxInvoice, taxInvoicePdf, historyPdf, loadSale, paymentReceipt, paymentReceiptPdf, loadPayment, canSeePayment };
