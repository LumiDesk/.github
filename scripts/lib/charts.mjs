// SVG chart renderers for the LumiDesk organization profile.
// Everything here is dependency-free so the GitHub Actions workflow does not
// need to install any packages before generating the assets.
//
// Layout constants are shared by every card so that inner padding and outer
// gutters stay consistent:
//   - every card uses the same 24px inner padding on all four sides
//   - the composed row uses the same 16px gutter as the README paragraph gaps

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', Arial, 'Noto Sans', sans-serif";

export const THEMES = ['light', 'dark'];

export const PALETTES = {
  light: {
    mode: 'light',
    bg: '#ffffff',
    border: '#e2e8f0',
    text: '#0f172a',
    secondary: '#475569',
    muted: '#64748b',
    grid: '#e8eef5',
    track: '#eef2f7',
    violet: '#6d5efc',
    cyan: '#0ea5b7',
    amber: '#f59e0b',
    gold: '#eab308',
    emerald: '#10b981',
    other: '#94a3b8',
    fallback: ['#6366f1', '#0ea5e9', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6'],
  },
  dark: {
    mode: 'dark',
    bg: '#0d1117',
    border: '#263244',
    text: '#e6edf7',
    secondary: '#aebccf',
    muted: '#7f8ea3',
    grid: '#1f2a3a',
    track: '#1b2637',
    violet: '#8b7bff',
    cyan: '#22d3ee',
    amber: '#fbbf24',
    gold: '#facc15',
    emerald: '#34d399',
    other: '#64748b',
    fallback: ['#818cf8', '#38bdf8', '#fbbf24', '#34d399', '#f472b6', '#a78bfa'],
  },
};

// GitHub linguist colours (a few have slight dark-mode tweaks for contrast).
const LANGUAGE_COLORS = {
  TypeScript: '#3178c6',
  Dart: '#00b4ab',
  JavaScript: ['#d9b900', '#f1e05a'],
  Kotlin: '#a97bff',
  Stylus: '#ff6347',
  Rust: '#dea584',
  Pug: ['#a86454', '#c08466'],
  Vue: '#41b883',
  Python: '#3572a5',
  CSS: '#663399',
  HTML: '#e34c26',
  Shell: '#89e051',
  PowerShell: ['#2563eb', '#60a5fa'],
  SCSS: '#c6538c',
};

const PAD = 24;
const TITLE_Y = 38; // 18px title, cap top sits on the 24px padding line
const SUBTITLE_Y = 60;
const HALF_WIDTH = 422;
const ROW_GAP = 16;
const ROW_HEIGHT = 360;

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtInt(value) {
  return new Intl.NumberFormat('en-US').format(Number(value) || 0);
}

function fmtPercent(ratio) {
  const pct = ratio * 100;
  if (pct > 0 && pct < 0.1) return '<0.1%';
  return `${pct.toFixed(1)}%`;
}

function frame(width, height, label, body) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}" font-family="${FONT}">`,
    `<title>${esc(label)}</title>`,
    body,
    '</svg>',
    '',
  ].join('\n');
}

function card(width, height, palette) {
  return `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="18" fill="${palette.bg}" stroke="${palette.border}"/>`;
}

function languageColor(name, palette, index) {
  const entry = LANGUAGE_COLORS[name];
  if (Array.isArray(entry)) return entry[palette.mode === 'dark' ? 1 : 0];
  if (entry) return entry;
  return palette.fallback[index % palette.fallback.length];
}

/**
 * Four key numbers rendered as compact cards.
 * stats: { active, archived, stars, languages }
 */
export function renderStatsSvg(stats, labels, palette) {
  const width = 860;
  const height = 128;
  const gap = 16;
  const cardWidth = (width - gap * 3) / 4;
  const cards = [
    { value: stats.active, label: labels.activeProjects, accent: palette.violet },
    { value: stats.archived, label: labels.archivedProjects, accent: palette.amber },
    { value: stats.stars, label: labels.totalStars, accent: palette.gold },
    { value: stats.languages, label: labels.primaryLanguages, accent: palette.emerald },
  ];

  const body = cards
    .map((item, index) => {
      const x = index * (cardWidth + gap);
      return [
        `<rect x="${x + 0.5}" y="0.5" width="${cardWidth - 1}" height="${height - 1}" rx="16" fill="${palette.bg}" stroke="${palette.border}"/>`,
        `<rect x="${x + PAD}" y="${PAD}" width="26" height="4" rx="2" fill="${item.accent}"/>`,
        `<text x="${x + PAD}" y="54" font-size="13" font-weight="500" fill="${palette.muted}">${esc(item.label)}</text>`,
        `<text x="${x + PAD}" y="104" font-size="36" font-weight="700" letter-spacing="-0.8" fill="${palette.text}">${esc(fmtInt(item.value))}</text>`,
      ].join('\n');
    })
    .join('\n');

  const aria = cards.map((item) => `${item.label}: ${fmtInt(item.value)}`).join(' · ');
  return frame(width, height, aria, body);
}

function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const exponent = Math.floor(Math.log10(raw));
  const base = 10 ** exponent;
  const fraction = raw / base;
  const candidates = [1, 2, 2.5, 5, 10];
  let best = candidates[0];
  for (const candidate of candidates) {
    if (Math.abs(candidate - fraction) < Math.abs(best - fraction)) best = candidate;
  }
  return best * base;
}

function dateToUtc(date) {
  return Date.parse(`${date}T00:00:00Z`);
}

function pickDateTicks(history, maxTicks = 8) {
  const first = history[0].date;
  const last = history[history.length - 1].date;
  if (first === last) return [first];

  const start = new Date(`${first}T00:00:00Z`);
  const end = new Date(`${last}T00:00:00Z`);
  const endMonthStart = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  const candidates = [];
  let cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  while (cursor < endMonthStart) {
    candidates.push(cursor.toISOString().slice(0, 10));
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1));
  }

  const maxCandidates = Math.max(0, maxTicks - 2);
  let chosen = candidates;
  if (candidates.length > maxCandidates) {
    chosen = [];
    for (let i = 0; i < maxCandidates; i += 1) {
      const index = Math.round((i * (candidates.length - 1)) / Math.max(1, maxCandidates - 1));
      if (!chosen.includes(candidates[index])) chosen.push(candidates[index]);
    }
  }

  return [first, ...chosen, last];
}

/**
 * Total stars over time, reconstructed from git history and kept up to date
 * through data/star-history.json.
 */
export function renderStarHistorySvg(history, labels, palette) {
  const width = 860;
  const height = 340;
  const left = 58;
  const right = width - PAD; // 836
  const top = 96;
  const bottom = 288;

  const points = history.length
    ? history
    : [{ date: new Date().toISOString().slice(0, 10), stars: 0 }];
  const latest = points[points.length - 1].stars;
  const firstMonth = points[0].date.slice(0, 7);
  const sameMonth = points[0].date.slice(0, 7) === points[points.length - 1].date.slice(0, 7);

  const maxStars = Math.max(...points.map((point) => point.stars), 1);
  const step = niceStep(maxStars / 4);
  const yMax = Math.ceil(maxStars / step) * step;
  const ticks = [];
  for (let value = 0; value <= yMax + 1e-9; value += step) ticks.push(Math.round(value));

  const firstTime = dateToUtc(points[0].date);
  const lastTime = dateToUtc(points[points.length - 1].date);
  const span = Math.max(1, lastTime - firstTime);
  const xOf = (date) => left + ((dateToUtc(date) - firstTime) / span) * (right - left);
  const yOf = (value) => bottom - (value / yMax) * (bottom - top);

  const grid = ticks
    .map((tick) => {
      const y = yOf(tick).toFixed(1);
      return [
        `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" stroke="${palette.grid}" stroke-width="1"/>`,
        `<text x="${left - 12}" y="${(yOf(tick) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="${palette.muted}">${esc(fmtInt(tick))}</text>`,
      ].join('\n');
    })
    .join('\n');

  const linePoints = points.map((point) => `${xOf(point.date).toFixed(1)},${yOf(point.stars).toFixed(1)}`);
  const linePath = `M${linePoints.join('L')}`;
  const areaPath = `M${xOf(points[0].date).toFixed(1)},${bottom}L${linePoints.join('L')}L${xOf(points[points.length - 1].date).toFixed(1)},${bottom}Z`;

  const dateTicks = pickDateTicks(points);
  const xLabels = dateTicks
    .map((date, index) => {
      const anchor = index === 0 ? 'start' : index === dateTicks.length - 1 ? 'end' : 'middle';
      const text = sameMonth ? date : date.slice(0, 7);
      return `<text x="${xOf(date).toFixed(1)}" y="${bottom + 25}" text-anchor="${anchor}" font-size="11" fill="${palette.muted}">${esc(text)}</text>`;
    })
    .join('\n');

  const lastPoint = points[points.length - 1];
  const lastX = xOf(lastPoint.date).toFixed(1);
  const lastY = yOf(lastPoint.stars).toFixed(1);

  const body = [
    `<defs>`,
    `<linearGradient id="sh-line" x1="0" y1="0" x2="1" y2="0">`,
    `<stop offset="0" stop-color="${palette.violet}"/>`,
    `<stop offset="1" stop-color="${palette.cyan}"/>`,
    `</linearGradient>`,
    `<linearGradient id="sh-area" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0" stop-color="${palette.violet}" stop-opacity="0.32"/>`,
    `<stop offset="0.65" stop-color="${palette.cyan}" stop-opacity="0.08"/>`,
    `<stop offset="1" stop-color="${palette.cyan}" stop-opacity="0"/>`,
    `</linearGradient>`,
    `</defs>`,
    card(width, height, palette),
    `<text x="${PAD}" y="${TITLE_Y}" font-size="18" font-weight="700" fill="${palette.text}">${esc(labels.starHistoryTitle)}</text>`,
    `<text x="${PAD}" y="${SUBTITLE_Y}" font-size="13" fill="${palette.muted}">${esc(labels.starHistorySubtitle)}</text>`,
    `<text x="${right}" y="45" text-anchor="end" font-size="30" font-weight="700" letter-spacing="-0.8" fill="${palette.text}">${esc(fmtInt(latest))}</text>`,
    `<text x="${right}" y="61" text-anchor="end" font-size="12" fill="${palette.muted}">${esc(labels.historyCaption(firstMonth))}</text>`,
    grid,
    `<path d="${areaPath}" fill="url(#sh-area)"/>`,
    `<path d="${linePath}" fill="none" stroke="url(#sh-line)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<circle cx="${xOf(points[0].date).toFixed(1)}" cy="${yOf(points[0].stars).toFixed(1)}" r="3" fill="${palette.violet}" fill-opacity="0.75"/>`,
    `<circle cx="${lastX}" cy="${lastY}" r="9" fill="${palette.cyan}" fill-opacity="0.16"/>`,
    `<circle cx="${lastX}" cy="${lastY}" r="4.2" fill="${palette.cyan}" stroke="${palette.bg}" stroke-width="2"/>`,
    xLabels,
    `<line x1="${left}" y1="${bottom}" x2="${right}" y2="${bottom}" stroke="${palette.border}" stroke-width="1"/>`,
  ].join('\n');

  return frame(
    width,
    height,
    `${labels.starHistoryTitle} — ${labels.starHistorySubtitle}: ${fmtInt(latest)}`,
    body,
  );
}

function buildLanguagesBody(data, labels, palette, width) {
  const languages = [...data.languages].sort((a, b) => b.bytes - a.bytes);
  const totalBytes = languages.reduce((sum, item) => sum + item.bytes, 0);
  const centerX = PAD + 68 + 12; // left edge of the donut ring sits on the 24px padding
  const centerY = 225;
  const radius = 68;
  const strokeWidth = 24;
  const right = width - PAD;

  let slices = [];
  if (totalBytes > 0) {
    const top = languages.slice(0, 8);
    const rest = languages.slice(8);
    slices = top.map((item, index) => ({
      name: item.name,
      bytes: item.bytes,
      color: languageColor(item.name, palette, index),
    }));
    if (rest.length) {
      slices.push({
        name: `${labels.other} (${rest.length})`,
        bytes: rest.reduce((sum, item) => sum + item.bytes, 0),
        color: palette.other,
      });
    }
  }

  const aria = slices.length
    ? slices.map((slice) => `${slice.name} ${fmtPercent(slice.bytes / totalBytes)}`).join(' · ')
    : labels.noLanguageData;

  let body = [
    card(width, ROW_HEIGHT, palette),
    `<text x="${PAD}" y="${TITLE_Y}" font-size="18" font-weight="700" fill="${palette.text}">${esc(labels.languageMixTitle)}</text>`,
    `<text x="${PAD}" y="${SUBTITLE_Y}" font-size="12.5" fill="${palette.muted}">${esc(labels.languageMixSubtitle)}</text>`,
    `<circle cx="${centerX}" cy="${centerY}" r="${radius}" fill="none" stroke="${palette.track}" stroke-width="${strokeWidth}"/>`,
  ].join('\n');

  if (slices.length) {
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    const segments = slices
      .map((slice) => {
        const length = (slice.bytes / totalBytes) * circumference;
        const segment = `<circle cx="${centerX}" cy="${centerY}" r="${radius}" fill="none" stroke="${slice.color}" stroke-width="${strokeWidth}" stroke-dasharray="${length.toFixed(2)} ${(circumference - length).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${centerX} ${centerY})"/>`;
        offset += length;
        return segment;
      })
      .join('\n');

    const rowHeight = 27;
    const legendTop = centerY - ((slices.length - 1) * rowHeight) / 2;
    const legend = slices
      .map((slice, index) => {
        const y = legendTop + index * rowHeight;
        return [
          `<circle cx="210" cy="${(y - 4.5).toFixed(1)}" r="5" fill="${slice.color}"/>`,
          `<text x="224" y="${y.toFixed(1)}" font-size="13" font-weight="500" fill="${palette.text}">${esc(slice.name)}</text>`,
          `<text x="${right}" y="${y.toFixed(1)}" text-anchor="end" font-size="12" fill="${palette.muted}">${esc(fmtPercent(slice.bytes / totalBytes))}</text>`,
        ].join('\n');
      })
      .join('\n');

    body += [
      '',
      segments,
      legend,
      `<text x="${centerX}" y="${centerY + 2}" text-anchor="middle" font-size="30" font-weight="700" letter-spacing="-0.8" fill="${palette.text}">${esc(fmtInt(data.repoCount))}</text>`,
      `<text x="${centerX}" y="${centerY + 23}" text-anchor="middle" font-size="12" fill="${palette.muted}">${esc(labels.repos)}</text>`,
    ].join('\n');
  } else {
    body += `\n<text x="${centerX}" y="${centerY + 5}" text-anchor="middle" font-size="13" fill="${palette.muted}">${esc(labels.noLanguageData)}</text>`;
  }

  return { body, aria };
}

/**
 * Donut chart of aggregated code bytes per language.
 * data: { languages: [{ name, bytes }], repoCount }
 */
export function renderLanguagesSvg(data, labels, palette, width = HALF_WIDTH) {
  const { body, aria } = buildLanguagesBody(data, labels, palette, width);
  return frame(width, ROW_HEIGHT, `${labels.languageMixTitle} — ${aria}`, body);
}

function buildRepositoriesBody(data, labels, palette, width) {
  const top = data.repositories.filter((repo) => repo.stargazers_count > 0).slice(0, 6);
  const maxStars = top.length ? top[0].stargazers_count : 1;
  const trackX = PAD;
  const trackWidth = width - PAD * 2;
  const trackRight = width - PAD;
  const trackHeight = 10;
  const footerY = ROW_HEIGHT - PAD - 3; // baseline with the descender on the 24px padding line

  const aria = top.length
    ? top.map((repo) => `${repo.name}: ${repo.stargazers_count}`).join(' · ')
    : labels.noStars;

  let body = [
    '<defs>',
    `<linearGradient id="rp-bar" x1="0" y1="0" x2="1" y2="0">`,
    `<stop offset="0" stop-color="${palette.violet}"/>`,
    `<stop offset="1" stop-color="${palette.cyan}"/>`,
    `</linearGradient>`,
    '</defs>',
    card(width, ROW_HEIGHT, palette),
    `<text x="${PAD}" y="${TITLE_Y}" font-size="18" font-weight="700" fill="${palette.text}">${esc(labels.mostStarredTitle)}</text>`,
    `<text x="${PAD}" y="${SUBTITLE_Y}" font-size="12.5" fill="${palette.muted}">${esc(labels.mostStarredSubtitle)}</text>`,
  ].join('\n');

  if (top.length) {
    const firstY = 98;
    const lastY = 287;
    const spacing = top.length > 1 ? Math.min(46, (lastY - firstY) / (top.length - 1)) : 46;
    const rows = top
      .map((repo, index) => {
        const nameY = firstY + index * spacing;
        const barY = nameY + 9;
        const barWidth = Math.max(6, Math.round((repo.stargazers_count / maxStars) * trackWidth));
        const name = repo.name.length > 30 ? `${repo.name.slice(0, 29)}…` : repo.name;
        return [
          `<text x="${trackX}" y="${nameY.toFixed(1)}" font-size="13" font-weight="600" fill="${palette.text}">${esc(name)}</text>`,
          `<text x="${trackRight}" y="${nameY.toFixed(1)}" text-anchor="end" font-size="13" font-weight="600" fill="${palette.secondary}">${esc(fmtInt(repo.stargazers_count))}</text>`,
          `<rect x="${trackX}" y="${barY.toFixed(1)}" width="${trackWidth}" height="${trackHeight}" rx="${trackHeight / 2}" fill="${palette.track}"/>`,
          `<rect x="${trackX}" y="${barY.toFixed(1)}" width="${barWidth}" height="${trackHeight}" rx="${trackHeight / 2}" fill="url(#rp-bar)"/>`,
        ].join('\n');
      })
      .join('\n');
    body += `\n${rows}`;
  } else {
    body += `\n<text x="${width / 2}" y="198" text-anchor="middle" font-size="13" fill="${palette.muted}">${esc(labels.noStars)}</text>`;
  }

  body += `\n<text x="${PAD}" y="${footerY}" font-size="12" fill="${palette.muted}">${esc(labels.repositoriesFooter(data.starredCount, data.totalRepos, top.length))}</text>`;

  return { body, aria };
}

/**
 * Horizontal bars for the most-starred repositories.
 * data: { repositories, totalRepos, starredCount }
 */
export function renderRepositoriesSvg(data, labels, palette, width = HALF_WIDTH) {
  const { body, aria } = buildRepositoriesBody(data, labels, palette, width);
  return frame(width, ROW_HEIGHT, `${labels.mostStarredTitle} — ${aria}`, body);
}

/**
 * The two half-width cards composed into one 860px row. The 16px gap between
 * the cards matches the vertical paragraph gap used in the README.
 * data: { languages, repoCount, repositories, totalRepos, starredCount }
 */
export function renderChartsRowSvg(data, labels, palette) {
  const width = HALF_WIDTH * 2 + ROW_GAP;
  const languages = buildLanguagesBody(data, labels, palette, HALF_WIDTH);
  const repositories = buildRepositoriesBody(data, labels, palette, HALF_WIDTH);
  const body = [
    '<g transform="translate(0 0)">',
    languages.body,
    '</g>',
    `<g transform="translate(${HALF_WIDTH + ROW_GAP} 0)">`,
    repositories.body,
    '</g>',
  ].join('\n');
  return frame(
    width,
    ROW_HEIGHT,
    `${labels.languageMixTitle} — ${languages.aria} · ${labels.mostStarredTitle} — ${repositories.aria}`,
    body,
  );
}
