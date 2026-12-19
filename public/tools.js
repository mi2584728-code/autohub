/* أدوات المعرض — عشر حاسبات على المتصفح. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var N = function (id) { return Number(($(id) || {}).value) || 0; };
  var money = function (n) { return Math.round(n).toLocaleString('en-US') + ' ج.م'; };

  function installment() {
    var price = N('f-price'), down = N('f-down'), years = Math.max(1, N('f-years')), rate = N('f-rate');
    var loan = Math.max(0, price - down), months = years * 12, r = rate / 100 / 12;
    var monthly = r > 0 ? (loan * r) / (1 - Math.pow(1 + r, -months)) : loan / months;
    var total = monthly * months;
    $('f-out').innerHTML = '<div class="big">' + money(monthly) + ' / شهر</div><div>الممول: <b>' + money(loan) + '</b></div><div>إجمالي السداد: <b>' + money(total) + '</b></div><div>الفايدة: <b>' + money(total - loan) + '</b></div>';
    return { monthly: monthly, loan: loan, months: months, total: total };
  }

  function downPayment() {
    var price = N('d-price'), target = Math.max(1, N('d-month')), years = Math.max(1, N('d-years')), rate = N('d-rate');
    var months = years * 12, r = rate / 100 / 12;
    var loan = r > 0 ? (target * (1 - Math.pow(1 + r, -months))) / r : target * months;
    var down = Math.max(0, price - loan);
    $('d-out').innerHTML = '<div class="big">' + money(down) + '</div><div>يعني مقدم ' + Math.round((down / price) * 100) + '% من السعر.</div>';
  }

  function tradein() {
    var buy = N('t-buy'), year = N('t-year'), km = N('t-km'), cond = Math.max(1, Math.min(10, N('t-cond')));
    var age = Math.max(0, new Date().getFullYear() - year);
    var dep = Math.min(0.65, age * 0.11);
    var kmPenalty = Math.min(0.2, (km / 100000) * 0.05);
    var value = buy * (1 - dep) * (1 - kmPenalty) * (0.8 + cond * 0.02);
    $('t-out').innerHTML = '<div class="big">' + money(value) + '</div><div>العمر ' + age + ' سنة · استهلاك ' + Math.round(dep * 100) + '% · خصم كم ' + Math.round(kmPenalty * 100) + '%</div>';
  }

  function insurance() {
    var value = N('i-value'), pct = N('i-pct');
    $('i-out').innerHTML = '<div class="big">' + money(value * (pct / 100)) + ' / سنة</div><div>' + money((value * (pct / 100)) / 12) + ' شهريًا</div>';
  }

  function fuel() {
    var liters = (N('g-km') / 100) * N('g-l100');
    $('g-out').innerHTML = '<div class="big">' + money(liters * N('g-price')) + ' / شهر</div><div>الاستهلاك ' + liters.toFixed(1) + ' لتر</div>';
  }

  function compare() {
    var fuelA = (1200 / 100) * N('c-af') * 13.5;
    var fuelB = (1200 / 100) * N('c-bf') * 13.5;
    $('c-out').innerHTML = '<div>الأولى: ' + money(N('c-a')) + ' + بنزين ' + money(fuelA) + '</div><div>التانية: ' + money(N('c-b')) + ' + بنزين ' + money(fuelB) + '</div><div><b>فرق البنزين: ' + money(Math.abs(fuelA - fuelB)) + '</b></div>';
  }

  function commission() {
    $('m-out').innerHTML = '<div class="big">' + money(N('m-price') * (N('m-pct') / 100)) + '</div>';
  }

  function contract() {
    var name = $('k-name').value || '—', model = $('k-model').value || '—';
    var price = N('k-price'), down = N('k-down');
    var html = '<h2 style="font-family:Tahoma">عقد بيع سيارة</h2><p style="font-family:Tahoma;font-size:14px;line-height:2">أقر أنا/ ' + name + ' بشراء السيارة ' + model + ' من معرض AutoHub بسعر ' + money(price) + '، ودفعت مقدم ' + money(down) + ' والباقي ' + money(price - down) + ' حسب جدول السداد.</p><p style="font-family:Tahoma;font-size:12px;color:#555">التوقيع: ____________ — ' + new Date().toLocaleDateString('ar-EG') + '</p>';
    var win = window.open('', '_blank');
    if (!win) return;
    win.document.write('<html dir="rtl"><body>' + html + '<script>setTimeout(function(){window.print();},250);<\/script></body></html>');
    win.document.close();
  }

  function csv() {
    var data = installment();
    var rows = [['البند', 'القيمة'], ['سعر العربية', N('f-price')], ['المقدم', N('f-down')], ['القسط الشهري', Math.round(data.monthly)], ['إجمالي السداد', Math.round(data.total)]];
    var text = '\ufeff' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c) + '"'; }).join(','); }).join('\r\n');
    var url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = 'autohub-quote.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    $('e-out').innerHTML = '<p class="h">اتنزل ملف عرض السعر.</p>';
  }

  function schedule() {
    var data = installment();
    var left = data.loan, r = N('f-rate') / 100 / 12, rows = [];
    for (var i = 1; i <= Math.min(12, data.months); i += 1) {
      var interest = left * r;
      left = Math.max(0, left - (data.monthly - interest));
      rows.push('<div>شهر ' + i + ': قسط ' + money(data.monthly) + ' — فايدة ' + money(interest) + ' — متبقي ' + money(left) + '</div>');
    }
    $('s-out').innerHTML = rows.join('') + '<p class="h">أول ١٢ شهر.</p>';
  }

  ['f-price', 'f-down', 'f-years', 'f-rate'].forEach(function (id) { $(id).oninput = function () { installment(); schedule(); }; });
  ['d-price', 'd-month', 'd-years', 'd-rate'].forEach(function (id) { $(id).oninput = downPayment; });
  ['t-buy', 't-year', 't-km', 't-cond'].forEach(function (id) { $(id).oninput = tradein; });
  ['i-value', 'i-pct'].forEach(function (id) { $(id).oninput = insurance; });
  ['g-km', 'g-l100', 'g-price'].forEach(function (id) { $(id).oninput = fuel; });
  ['c-a', 'c-b', 'c-af', 'c-bf'].forEach(function (id) { $(id).oninput = compare; });
  ['m-price', 'm-pct'].forEach(function (id) { $(id).oninput = commission; });
  $('k-print').onclick = contract;
  $('e-csv').onclick = csv;

  installment(); downPayment(); tradein(); insurance(); fuel(); compare(); commission(); schedule();
})();
