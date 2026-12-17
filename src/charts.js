'use strict';
/**
 * Charts without any dependency: small inline SVG drawings.
 *
 * Two shapes are enough for the dashboard: bars for "how much per category"
 * and a donut for "what share of the total". Both take rows of
 * { label, value } and return markup, so the numbers stay plain server-side
 * data and the page needs no chart library or client script.
 */

const PALETTE = ['#1f5eff', '#6b3fc4', '#0e8f4f', '#e08b12', '#c62828', '#0f8fa8'];

function escape(value) {
  return String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function short(label, max = 14) {
  const text = String(label);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * The value above a bar is the number itself, grouped - never an abbreviation.
 * «13k» put a Latin letter in the middle of an Arabic chart, and «١٣ ألف» needs
 * the number-agreement rule Arabic counts follow (٢ ألفان, ٣ آلاف, ١٣ ألف), which
 * a drawing that has to fit above a bar cannot get right for every value. The
 * digit mapping turns 13,000 into ١٣,٠٠٠ when the page is Arabic.
 */
function fullNumber(value) {
  return Number(value).toLocaleString('en-US');
}

/** Vertical bars with the value above each bar and the label under it. */
function barChart(rows, { format = (value) => String(value), height = 206 } = {}) {
  if (!rows.length) return '<p class="muted small">No data yet.</p>';
  const width = 520;
  /* 504: the value label divides by the scale the card applies, so on a phone it
     is drawn at about 24 units. The top band has to be tall enough to hold it,
     and the label is kept inside the drawing rather than above the bar top. */
  /* The month under a bar carries its own descender and the Arabic-Indic zero
     sits low, so the axis needs room of its own: the label used to sit flush on
     the card's lower edge and its bottom was clipped by the rounded border. */
  const pad = { top: 34, right: 6, bottom: 52, left: 6 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...rows.map((row) => row.value));
  const gap = rows.length > 4 ? 10 : 16;
  const barWidth = Math.max(10, (innerW - gap * (rows.length - 1)) / rows.length);

  const bars = rows
    .map((row, index) => {
      const barHeight = row.value > 0 ? Math.max(3, (row.value / max) * innerH) : 0;
      const x = pad.left + index * (barWidth + gap);
      const y = pad.top + innerH - barHeight;
      const opacity = 0.5 + 0.5 * (row.value / max);
      return `<g>
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="5" fill="var(--accent)" opacity="${opacity.toFixed(2)}"></rect>
        <text class="chart-value" x="${(x + barWidth / 2).toFixed(1)}" y="${Math.max(y - 7, pad.top - 8).toFixed(1)}" text-anchor="middle">${escape(format(row.value))}</text>
        <text class="chart-label" x="${(x + barWidth / 2).toFixed(1)}" y="${height - 26}" text-anchor="middle">${escape(short(row.label))}</text>
      </g>`;
    })
    .join('');

  /* 504: a phone cannot hold six value labels across 293 pixels - at a size a
     person can read they collide with each other. So the drawing is the wide
     one, and a phone gets the same rows as horizontal bars, where every label
     has a line of its own and is ordinary page text that never scales. Both are
     drawn from the same rows, and the stylesheet decides which one shows. */
  return `<div class="chart chart-wide"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Bar chart">
    <line class="chart-axis" x1="${pad.left}" y1="${pad.top + innerH}" x2="${width - pad.right}" y2="${pad.top + innerH}"></line>
    ${bars}
  </svg></div><div class="chart-narrow">${hBarChart(rows, { format })}</div>`;
}

/**
 * Horizontal bars, for a chart whose labels are names rather than dates.
 *
 * A vertical bar gives each label one narrow column, so a branch name had to be
 * cut to fourteen characters before the page was translated - and a cut name no
 * longer matches the dictionary, so "Auto Hub Alexandria" came out as "Auto Hub
 * Alex…" in English on an Arabic dashboard. Here the name has its own column, the
 * whole name fits, and the bar says the share. The label is a plain text node, so
 * the translator sees the name it knows.
 */
function hBarChart(rows, { format = (value) => String(value) } = {}) {
  if (!rows.length) return '<p class="muted small">No data yet.</p>';
  const max = Math.max(1, ...rows.map((row) => row.value));
  const items = rows
    .map((row) => {
      const share = row.value > 0 ? Math.max(2, Math.round((row.value / max) * 100)) : 0;
      return `<li class="hbar-row">
        <span class="hbar-label">${escape(row.label)}</span>
        <span class="hbar-track"><span class="hbar-fill" style="width:${share}%"></span></span>
        <span class="hbar-value">${escape(format(row.value))}</span>
      </li>`;
    })
    .join('');
  return `<ul class="hbar">${items}</ul>`;
}

/**
 * 447: two series side by side, one pair of bars per month.
 *
 * The reports page could draw one set of bars and a table of branches; comparing
 * two branches meant reading two rows and subtracting in your head. Here both
 * branches share one scale, so the taller bar is the branch that took more, and
 * each bar still prints its own number so nothing depends on the colour.
 *
 * rows:   [{ label: 'Aug 2026', values: [1200000, 800000] }]
 * series: [{ name: 'Auto Hub Cairo', color: PALETTE[0] }, ...] - same order as values.
 */
function groupedBarChart(rows, { series = [], format = (value) => String(value), height = 206 } = {}) {
  if (!rows.length || !series.length) return '<p class="muted small">No data yet.</p>';
  const width = 520;
  const pad = { top: 34, right: 6, bottom: 52, left: 6 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const all = rows.flatMap((row) => row.values.map((value) => Number(value) || 0));
  const max = Math.max(1, ...all);
  const gap = rows.length > 4 ? 12 : 18;
  const groupWidth = (innerW - gap * (rows.length - 1)) / rows.length;
  const barWidth = Math.max(6, (groupWidth - 4 * (series.length - 1)) / series.length);

  const bars = rows
    .map((row, index) => {
      const groupX = pad.left + index * (groupWidth + gap);
      const drawn = series
        .map((line, lineIndex) => {
          const value = Number(row.values[lineIndex]) || 0;
          const barHeight = value > 0 ? Math.max(3, (value / max) * innerH) : 0;
          const x = groupX + lineIndex * (barWidth + 4);
          const y = pad.top + innerH - barHeight;
          return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="4" fill="${line.color}"></rect>
            <text class="chart-value" x="${(x + barWidth / 2).toFixed(1)}" y="${Math.max(y - 7, pad.top - 8).toFixed(1)}" text-anchor="middle">${escape(format(value))}</text>`;
        })
        .join('');
      return `<g>${drawn}
        <text class="chart-label" x="${(groupX + groupWidth / 2).toFixed(1)}" y="${height - 26}" text-anchor="middle">${escape(short(row.label))}</text>
      </g>`;
    })
    .join('');

  /* A phone cannot hold two numbers per month across 293 pixels, so the wide
     drawing is paired with the same figures as ordinary text: the month on its
     own line, then one line per branch. The branch name and the number are
     separate elements on purpose - a name glued to its figure ("Auto Hub Cairo:
     0") is a sentence no dictionary has an entry for, and it came out in English
     in the middle of an Arabic page. */
  const narrow = rows
    .map(
      (row) =>
        `<li class="chart-list-row"><p class="chart-list-month">${escape(row.label)}</p>${series
          .map(
            (line, lineIndex) =>
              `<p class="chart-list-line"><span class="chart-key-dot" style="background:${line.color}"></span>${escape(
                line.name,
              )} <strong>${escape(format(Number(row.values[lineIndex]) || 0))}</strong></p>`,
          )
          .join('')}</li>`,
    )
    .join('');

  const key = `<ul class="chart-key">${series
    .map((line) => `<li><span class="chart-key-dot" style="background:${line.color}"></span>${escape(line.name)}</li>`)
    .join('')}</ul>`;

  return `${key}<div class="chart chart-wide"><svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Two series bar chart">
    <line class="chart-axis" x1="${pad.left}" y1="${pad.top + innerH}" x2="${width - pad.right}" y2="${pad.top + innerH}"></line>
    ${bars}
  </svg></div><div class="chart-narrow"><ul class="chart-list">${narrow}</ul></div>`;
}

/** Donut with a legend, for shares of a total. */
function donutChart(rows, { size = 190 } = {}) {
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (!rows.length || total === 0) return '<p class="muted small">No data yet.</p>';

  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const slices = rows
    .map((row, index) => {
      const length = (row.value / total) * circumference;
      const slice = `<circle cx="100" cy="100" r="${radius}" fill="none"
        stroke="${PALETTE[index % PALETTE.length]}" stroke-width="26"
        stroke-dasharray="${length.toFixed(2)} ${(circumference - length).toFixed(2)}"
        stroke-dashoffset="${(-offset).toFixed(2)}"></circle>`;
      offset += length;
      return slice;
    })
    .join('');

  const legend = rows
    .map(
      (row, index) => `<li><span class="legend-dot" style="background:${PALETTE[index % PALETTE.length]}"></span>
        <span class="legend-label">${escape(row.label)}</span>
        <span class="legend-value">${row.value}</span></li>`,
    )
    .join('');

  return `<div class="donut">
    <svg viewBox="0 0 200 200" width="${size}" height="${size}" role="img" aria-label="Donut chart">
      <g transform="rotate(-90 100 100)">${slices}</g>
      <text class="donut-total" x="100" y="96" text-anchor="middle">${total}</text>
      <text class="donut-caption" x="100" y="118" text-anchor="middle">total</text>
    </svg>
    <ul class="legend">${legend}</ul>
  </div>`;
}

/**
 * One frame for every chart on the site: the same card, the same heading, the
 * same quiet note under it. A chart added later uses this instead of copying
 * the markup, which is how the analytics page had drifted into its own style.
 */
function chartCard(title, chart, { note = '' } = {}) {
  return `<figure class="card chart-card">
    <figcaption class="card-head"><h2>${escape(title)}</h2></figcaption>
    ${chart}
    ${note ? `<p class="muted small chart-note">${escape(note)}</p>` : ''}
  </figure>`;
}

module.exports = { barChart, groupedBarChart, hBarChart, donutChart, chartCard, fullNumber, PALETTE };
