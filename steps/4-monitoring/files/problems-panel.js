// The active problems of the lab, each with what it means, where to look and what to
// do. Written by nexus-opc-lab.
//
// lab_problems (filter_plugins/lab_plan.py) puts CONFIG and panel-common.js above
// this script, and gives the queries it reads.
const root = context.element.querySelector('.problems');
if (!readData()) return;

// What only differs by its place is one card: its text is there once. What is broken
// comes first, then the oldest: it is often the cause of the others.
function cards() {
  const groups = new Map();
  for (const problem of problems(root)) {
    const { summary, check, action, since } = problem.told || {};
    const key = JSON.stringify([problem.name, problem.warning, summary, check, action]);
    const group = groups.get(key) || { ...problem, summary, check, action, since, places: [] };
    group.places.push(problem);
    group.since = Math.min(group.since, since);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.warning - b.warning || (a.since || 0) - (b.since || 0));
}

const line = (label, text) => (text ? `<dt>${label}</dt><dd>${esc(text)}</dd>` : '');
const card = (group) => `<article class="${group.warning ? 'warning' : 'broken'}">
  <header><i class="dot"></i><b>${esc(group.name)}</b><span>${group.since ? `for ${lasted((Date.now() - group.since) / 1000)}` : ''}</span></header>
  <p class="places">${group.places.map((p) => `<a href="${esc(p.url)}" target="_blank" rel="noopener">↗ ${esc(p.where)}</a>`).join('')}</p>
  ${group.summary ? `<p>${esc(group.summary)}</p>` : ''}
  <dl>${line('Look', group.check)}${line('Do', group.action)}</dl></article>`;

function draw() {
  const found = cards();
  const places = found.flatMap((group) => group.places);
  const broken = places.filter((p) => !p.warning).length;
  const watched = one('watched');
  const count = (number, what) => (number ? `<span><b>${number}</b> ${what}</span>` : '');
  const summary = places.length ? count(broken, 'broken') + count(places.length - broken, 'to look at, while all still works')
    : watched === undefined ? '<span>Prometheus does not answer: nobody knows whether something is wrong.</span>'
      : `<span><i class="dot"></i> Nothing wrong. ${watched} rules are watched.</span>`;
  const html = `<style>${CONFIG.styles}</style>
    <div class="summary"><a href="${dashboardUrl(CONFIG.dashboards.lab)}">← Lab</a>${summary}<a href="${RULES_URL}">All the rules</a></div>
    ${places.length && root.untold ? `<p class="untold">What they mean could not be read: ${esc(root.untold)}. ./nol status shows it too.</p>` : ''}
    <div class="grid">${found.map(card).join('')}</div>`;
  root.className = `problems ${context.grafana.theme.isDark ? 'dark' : 'light'}`;
  if (root.drawn !== html) { root.drawn = html; root.innerHTML = html; }
}
draw();
explain(root, draw);

fitter(root).watch();
