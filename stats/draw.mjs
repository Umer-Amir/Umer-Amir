// Draws the moving stats on the profile page from GitHub's own numbers. Runs every three hours, see .github/workflows/stats.yml.
import { readFileSync, writeFileSync } from "node:fs";
const USER = "Umer-Amir", ART = new URL("../art/", import.meta.url);
const PINK = "#ff1493", CYAN = "#12b3c7", GREY = "#848d97";

async function ask(query, variables) {
  const r = await fetch("https://api.github.com/graphql", { method: "POST", headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}` }, body: JSON.stringify({ query, variables }) });
  const j = await r.json();
  if (!r.ok || j.errors) throw new Error(JSON.stringify(j.errors ?? j));
  return j.data.user;
}
async function numbers() {
  const start = new Date((await ask("query($u:String!){user(login:$u){createdAt}}", { u: USER })).createdAt).getUTCFullYear();
  const days = new Map(), langs = {}; let total = 0;
  for (let y = start; y <= new Date().getUTCFullYear(); y++) {
    const c = (await ask(`query($u:String!,$a:DateTime!,$b:DateTime!){user(login:$u){contributionsCollection(from:$a,to:$b){
      contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}
      commitContributionsByRepository(maxRepositories:100){contributions{totalCount} repository{nameWithOwner primaryLanguage{name}}}}}}`,
      { u: USER, a: `${y}-01-01T00:00:00Z`, b: `${y}-12-31T23:59:59Z` })).contributionsCollection;
    total += c.contributionCalendar.totalContributions;
    for (const w of c.contributionCalendar.weeks) for (const d of w.contributionDays) days.set(d.date, d.contributionCount);
    for (const r of c.commitContributionsByRepository) { if (r.repository.nameWithOwner === `${USER}/${USER}`) continue;  // this page draws the chart, so it stays out of it
      const l = r.repository.primaryLanguage?.name; if (l) langs[l] = (langs[l] ?? 0) + r.contributions.totalCount; }
  }
  return { total, days, langs };
}
export function summary({ total, days, langs }, today = new Date().toISOString().slice(0, 10)) {
  const list = [...days].filter(([d]) => d <= today).sort(([a], [b]) => (a < b ? -1 : 1));
  let run = [], best = [];
  for (const [d, n] of list) {
    if (n) { run.push(d); if (run.length > best.length) best = [...run]; }
    else if (d !== today) run = [];               // today may still be empty without ending a streak
  }
  const weeks = [], last = list.slice(-364);
  for (let i = 0; i < last.length; i += 7) weeks.push(last.slice(i, i + 7).reduce((s, [, n]) => s + n, 0));
  const all = Object.values(langs).reduce((a, b) => a + b, 0);
  return { total, first: list.find(([, n]) => n)?.[0], run, best, weeks, langs: Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, c]) => [n, c / all]) };
}

const day = (d, year) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC", ...(year && { year: "numeric" }) });
const span = (r) => (r.length ? (r.length > 1 ? `${day(r[0])} to ${day(r.at(-1))}` : day(r[0])) : "");
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt()};`);
const font = `@font-face{font-family:D;src:url(data:font/woff2;base64,${readFileSync(new URL("digits.woff2", import.meta.url)).toString("base64")})}`;
const WIDE = {",": 0.219, "0": 0.461, "1": 0.248, "2": 0.404, "3": 0.373, "4": 0.394, "5": 0.387, "6": 0.411, "7": 0.365, "8": 0.437, "9": 0.414};
const MOVE = "@media (prefers-reduced-motion:no-preference)";
const svg = (w, h, title, css, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" font-family="-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif"><title>${esc(title)}</title><style>${css}</style>${body}</svg>`;

// Each digit rolls up into place, like a counter.
let clip = 0;
function roll(n, x, y, size, ink) {
  const s = n.toLocaleString("en-US"), w = [...s].reduce((a, c) => a + WIDE[c] * size, 0); let at = x - w / 2, o = "";
  const id = `c${clip++}`;
  [...s].forEach((c, i) => {
    const left = at; at += WIDE[c] * size;
    if (c === ",") { o += `<text x="${left.toFixed(1)}" y="${y}">,</text>`; return; }
    let col = "";                                  // the real digit sits at y, the ones before it wait below
    for (let k = 0; k <= 10; k++) { const g = (+c + k) % 10; col += `<text x="${(left + ((WIDE[c] - WIDE[g]) * size) / 2).toFixed(1)}" y="${(y + (10 - k) * size * 1.1).toFixed(1)}">${g}</text>`; }
    o += `<g class="r" style="--h:${(-10 * size * 1.1).toFixed(0)}px;animation-delay:${(i * 0.12).toFixed(2)}s">${col}</g>`;
  });
  return `<clipPath id="${id}"><rect x="${x - w}" y="${y - size * 0.8}" width="${2 * w}" height="${size * 1.02}"/></clipPath><g clip-path="url(#${id})" fill="${ink}" font-family="D,Georgia,serif" font-size="${size}">${o}</g>`;
}
function streak(s, ink) {
  const side = (x, n, label, sub) => `${roll(n, x, 84, 44, ink)}<g text-anchor="middle" fill="${GREY}"><text x="${x}" y="116" font-size="13">${label}</text><text x="${x}" y="136" font-size="11.5" opacity=".8">${esc(sub)}</text></g>`;
  const u = "M158 26V84a38 38 0 0 0 76 0V26";
  return svg(392, 176, `${s.total} contributions, a current streak of ${s.run.length} days and a longest streak of ${s.best.length} days`,
    font + `@keyframes r{from{transform:translateY(var(--h))}}@keyframes u{from{stroke-dashoffset:101}}@keyframes g{0%,100%{opacity:.16}50%{opacity:.42}}.g{opacity:.25}${MOVE}{.r{animation:r 2.2s cubic-bezier(.16,.8,.24,1) backwards}.u{stroke-dasharray:101;animation:u 2.2s cubic-bezier(.4,0,.2,1) backwards}.g{animation:g 4.5s ease-in-out 2.2s infinite}}`,
    `<defs><linearGradient id="p" gradientUnits="userSpaceOnUse" x1="0" y1="26" x2="0" y2="84"><stop offset="0" stop-color="${PINK}" stop-opacity="0"/><stop offset="1" stop-color="${PINK}"/></linearGradient><filter id="b" x="-60%" y="-40%" width="220%" height="200%"><feGaussianBlur stdDeviation="7"/></filter></defs>
<g fill="none" stroke="url(#p)" stroke-linecap="butt"><path class="g" d="${u}" stroke-width="9" filter="url(#b)"/><path class="u" pathLength="100" d="${u}" stroke-width="5"/></g>
${roll(s.run.length, 195, 88, 40, ink)}<g text-anchor="middle"><text x="196" y="146" font-size="13" fill="${ink}">Day streak</text><text x="196" y="166" font-size="11.5" fill="${GREY}" opacity=".8">${esc(span(s.run))}</text></g>
${side(68, s.total, "Contributions", s.first ? `since ${day(s.first, true)}` : "")}${side(324, s.best.length, "Longest streak", span(s.best))}`);
}
function languages(s, ink) {
  const max = s.langs[0]?.[1] ?? 1;
  const rows = s.langs.map(([n, p], i) => {
    const y = 34 + i * 29, w = Math.max(6, (p / max) * 170), d = `animation-delay:${(0.2 + i * 0.14).toFixed(2)}s`;
    return `<text x="24" y="${y + 4}" font-size="13" fill="${ink}">${esc(n)}</text><path d="M150 ${y}h170" stroke="${GREY}" stroke-opacity=".16" stroke-width="4" stroke-linecap="round"/><g class="w" style="${d}"><rect x="148" y="${y - 2}" width="${(w + 2).toFixed(1)}" height="4" rx="2" fill="url(#l)"/></g><text x="368" y="${y + 4}" text-anchor="end" font-size="12" fill="${GREY}">${Math.round(p * 100)}%</text>`;
  }).join("");
  return svg(392, 176, "My top languages by commit: " + s.langs.map(([n, p]) => `${n} ${Math.round(p * 100)}%`).join(", "),
    `@keyframes w{from{transform:scaleX(0)}}@keyframes s{0%{transform:translateX(-60px)}45%,100%{transform:translateX(240px)}}.w{transform-origin:148px 0}.s{opacity:0}${MOVE}{.w{animation:w 1.6s cubic-bezier(.2,.8,.2,1) backwards}.s{opacity:.55;animation:s 7s ease-in-out 2s infinite backwards}}`,
    `<defs><linearGradient id="l" gradientUnits="userSpaceOnUse" x1="148" y1="0" x2="320" y2="0"><stop offset="0" stop-color="${PINK}"/><stop offset="1" stop-color="${CYAN}"/></linearGradient><linearGradient id="h"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="k">${s.langs.map(([, p], i) => `<rect x="148" y="${32 + i * 29}" width="${(Math.max(6, (p / max) * 170) + 2).toFixed(1)}" height="4" rx="2"/>`).join("")}</clipPath></defs>${rows}<g clip-path="url(#k)"><rect class="s" x="148" y="0" width="50" height="176" fill="url(#h)"/></g>`);
}
// The last year, one bar a week, drawn like a sound wave.
function year(s) {
  const n = s.weeks.length, gap = 752 / n, top = Math.max(1, ...s.weeks);
  const bars = s.weeks.map((v, i) => { const h = 3 + Math.sqrt(v / top) * 66, x = 24 + gap * (i + 0.5);
    return `<g class="a" style="animation-delay:${(i * 0.025).toFixed(2)}s"><rect class="v" style="animation-delay:-${((i * 0.37) % 3).toFixed(2)}s;animation-duration:${(2.4 + ((i * 7) % 5) * 0.35).toFixed(2)}s" x="${(x - 2.5).toFixed(1)}" y="${(44 - h / 2).toFixed(1)}" width="5" height="${h.toFixed(1)}" rx="2.5" fill="url(#y)"/></g>`; }).join("");
  return svg(800, 88, "My last year on GitHub, one bar a week, drawn like a sound wave",
    `.a,.v{transform-origin:0 44px}@keyframes a{from{transform:scaleY(0);opacity:0}}@keyframes v{from{transform:scaleY(1)}to{transform:scaleY(.78)}}${MOVE}{.a{animation:a 1.1s cubic-bezier(.2,.9,.2,1) backwards}.v{animation:v 3s ease-in-out infinite alternate}}`,
    `<defs><linearGradient id="y" gradientUnits="userSpaceOnUse" x1="24" y1="0" x2="776" y2="0"><stop offset="0" stop-color="${CYAN}" stop-opacity=".25"/><stop offset=".35" stop-color="${CYAN}"/><stop offset="1" stop-color="${PINK}"/></linearGradient></defs>${bars}`);
}
export function draw(s, out = ART) {
  for (const [v, ink] of [["night", "#e6edf3"], ["day", "#1f2328"]]) {
    writeFileSync(new URL(`streak-${v}.svg`, out), streak(s, ink));
    writeFileSync(new URL(`languages-${v}.svg`, out), languages(s, ink));
  }
  writeFileSync(new URL("year.svg", out), year(s));
}
if (process.argv[1] === new URL(import.meta.url).pathname) draw(summary(await numbers()));
