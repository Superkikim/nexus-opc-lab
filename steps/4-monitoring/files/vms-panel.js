// Every virtual machine of the lab host, in detail: those ./nol deploy creates, then
// any other. Written by nexus-opc-lab.
//
// lab_vms (filter_plugins/lab_plan.py) puts CONFIG and panel-common.js above
// this script, and gives the queries it reads.
const root = context.element.querySelector('.vms');
for (const frame of context.panelData.series) {
  const field = frame.fields.find((f) => f.type !== 'time');
  if (!field || !frame.length) continue;
  if (!field.values.length) return;
  const times = frame.fields.find((f) => f.type === 'time')?.values;
  const points = Array.from(field.values, (v, i) => [Number(times?.[i]), Number(v)]);
  (data[frame.refId] ||= []).push({ l: field.labels || {}, v: points[points.length - 1][1], at: points[points.length - 1][0], points });
}
// The period of the dashboard. A series that stopped before its end has no
// present value: what it had stays in its curve.
const from = context.panelData.timeRange.from.valueOf();
const to = context.panelData.timeRange.to.valueOf();
const HISTORY = ['cpu', 'memory_total', 'memory_free', 'pve_cpu', 'pve_mem'];
const series = {};
for (const query of HISTORY) {
  series[query] = data[query] || [];
  data[query] = series[query].filter((s) => to - s.at < 60000);
}
const history = (query, match) => series[query].find((s) => Object.entries(match).every(([k, v]) => s.l[k] === v))?.points || [];
const sum = (values) => values.reduce((total, v) => total + (v || 0), 0);
const names = [...new Set([...all('pve_cpus'), ...all('pve_uptime')].map((s) => s.l.name))];
const ours = Object.keys(CONFIG.vms).filter((name) => names.includes(name));
const others = names.filter((name) => !(name in CONFIG.vms)).sort(natural);

// Its disks, each with its use, the kind of disk that holds it and how full it is.
const disksOf = (name) => vmDisks(name).map((disk) => ({
  ...disk, fill: diskFill(disk), medium: mediumOf(disk),
  // A VM made by hand names no use for its disks: its slot says which one.
  use: name in CONFIG.vms ? useOf(disk.role) : disk.slot,
}));

const level = (v) => (v >= 90 ? 'full' : v >= 80 ? 'high' : '');
const bar = (label, text, fill, kind = '') => `<div class="bar ${kind}">
  <span class="label">${label}</span><span class="text">${esc(text)}</span>
  <span class="share">${Number.isFinite(fill) ? `${round(fill)} %` : '–'}</span>
  <span class="track">${Number.isFinite(fill) ? `<i class="${level(fill)}" style="width:${Math.min(100, fill)}%"></i>` : ''}</span></div>`;

// The recent history of a share: always from 0 to 100 %, so that cards compare.
// Where nothing was measured, the curve stops.
const times = {};
function curve(label, text, points, write) {
  const x = (t) => (1000 * (t - from)) / (to - from);
  const y = (v) => 40 - (38 * Math.min(100, Math.max(0, v))) / 100;
  const step = Math.min(...points.slice(1).map((p, i) => p[0] - points[i][0]).filter((d) => d > 0), Infinity);
  const runs = [];
  for (const [i, p] of points.entries()) {
    if (!i || p[0] - points[i - 1][0] > 2.5 * step) runs.push([]);
    runs[runs.length - 1].push(`${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`);
  }
  const now = points.length && to - points[points.length - 1][0] < 60000 ? points[points.length - 1][1] : undefined;
  const key = `${Object.keys(times).length}`;
  times[key] = points.map((p) => [(p[0] - from) / (to - from), p[0], write(p[1])]);
  return `<div class="curve"><span class="label">${label}</span><span class="text">${esc(text)}</span>
    <span class="share">${now === undefined ? '–' : `${round(now)} %`}</span>
    <svg viewBox="0 0 1000 40" preserveAspectRatio="none" data-curve="${key}" class="${level(now)}">${runs.map((run) =>
      `<path class="area" d="M${run[0].split(',')[0]},40 L${run.join(' L')} L${run[run.length - 1].split(',')[0]},40 Z"/><path class="line" d="M${run.join(' L')}"/>`).join('')}</svg></div>`;
}

const link = (title, url) => `<a href="${esc(url)}" target="_blank" rel="noopener">↗ ${title}</a>`;
const logs = (vm) => `/explore?schemaVersion=1&panes=${encodeURIComponent(JSON.stringify({ logs: {
  datasource: 'loki', queries: [{ refId: 'A', datasource: { type: 'loki', uid: 'loki' }, expr: `{host="${vm}"}` }],
  range: { from: 'now-1h', to: 'now' } } }))}`;

const uptime = (s) => (s >= 172800 ? `${Math.floor(s / 86400)} days` : s >= 3600 ? `${Math.floor(s / 3600)} h` : `${Math.floor(s / 60)} min`);
const running = (vm) => one('pve_uptime', { name: vm }) > 0;

function memoryCurve(vm, total) {
  if (!(vm in CONFIG.vms)) return history('pve_mem', { name: vm }).map(([t, v]) => [t, percent(v, total)]);
  const free = new Map(history('memory_free', { instance: vm }));
  return history('memory_total', { instance: vm }).filter(([t]) => free.has(t)).map(([t, v]) => [t, percent(v - free.get(t), v)]);
}

function card(vm) {
  const mine = vm in CONFIG.vms;
  const up = running(vm);
  const alert = all('alerts').find((s) => s.l.where === vm || (s.l.where || '').startsWith(`${vm},`));
  // A VM of the lab that does not send is down; another one that is off is only off.
  const state = mine ? (one('up', { instance: vm }) !== 1 ? 'down' : alert ? 'warning' : 'ok') : up ? 'ok' : 'off';
  const why = state === 'down' ? (up ? 'Its agent does not send anything' : 'Stopped')
    : state === 'warning' ? alert.l.alertname : state === 'off' ? 'Stopped' : '';
  // The guest's own measure, when it has an agent; without, what Proxmox VE sees.
  const cpu = mine ? history('cpu', { instance: vm }) : history('pve_cpu', { name: vm }).map(([t, v]) => [t, 100 * v]);
  // The guest knows what it really uses; without an agent, what Proxmox VE sees.
  const inside = one('memory_total', { instance: vm });
  const total = inside ?? one('pve_memory', { name: vm });
  const used = inside !== undefined ? inside - one('memory_free', { instance: vm }) : up ? one('pve_mem', { name: vm }) : undefined;
  const id = one('pve_cpus', { name: vm }) === undefined ? undefined : all('pve_cpus', { name: vm })[0].l.vmid;
  return `<article class="vm ${state}"><header><i class="dot"></i><b>${esc(vm)}</b><span>${up ? `up ${uptime(one('pve_uptime', { name: vm }))}` : ''}</span></header>
    ${why ? `<p class="why">${esc(why)}</p>` : ''}
    ${curve('CPU', `${one('pve_cpus', { name: vm }) ?? '?'} vCPU`, cpu, (v) => `CPU ${round(v)} %`)}
    ${curve('RAM', used === undefined ? size(total) : `${size(used)} of ${size(total)}`, memoryCurve(vm, total),
      (v) => `RAM ${size((v * total) / 100)} · ${round(v)} %`)}
    <div class="disks">${disksOf(vm).map((d) => bar(esc(d.use),
      `${LOOKS[d.medium] || '?'} · ${d.volume ? 'vdisk' : 'raw'} · ${size(d.bytes, d.base)}`, d.fill, d.medium || '')).join('')}</div>
    <footer>${link('Proxmox VE', `${CONFIG.pages.proxmox}/#v1:0:=qemu%2F${id}`)}${mine
      ? link('Metrics', `/d/${CONFIG.dashboards.server}?var-job=server&var-nodename=${vm}&var-node=${vm}`) + link('Logs', logs(vm)) : ''}</footer></article>`;
}

const section = (title, list) => (list.length ? `<h3>${title}</h3><div class="grid">${list.map(card).join('')}</div>` : '');
const labHost = all('up', { role: 'lab_host' })[0]?.l.instance || 'lab-host';
const host = one('memory_total', { instance: labHost });
const cpus = sum(names.filter(running).map((name) => one('pve_cpus', { name })));
const memory = sum(names.filter(running).map((name) => one('pve_memory', { name })));
const html = `<style>${CONFIG.styles}</style>
  <div class="summary"><a href="/d/${CONFIG.dashboards.lab}">← Lab</a>
    <span><b>${names.filter(running).length}</b> of ${names.length} VMs running</span>
    <span><b>${cpus}</b> vCPU given, on ${one('cores') ?? '?'} threads</span>
    <span><b>${size(memory)}</b> of memory given, on ${size(host)}</span></div>
  ${section('Created by ./nol deploy', ours)}${section('Other VMs', others)}`;
root.className = `vms ${context.grafana.theme.isDark ? 'dark' : 'light'}`;
if (root.drawn !== html) { root.drawn = html; root.innerHTML = `${html}<div class="tip" hidden></div>`; }
// Under the pointer: the time and the value at that place of a curve.
root.onmousemove = (event) => {
  const tip = root.querySelector('.tip');
  const svg = event.target.closest('[data-curve]');
  const points = svg && times[svg.dataset.curve];
  tip.hidden = !points?.length;
  if (tip.hidden) return;
  const place = svg.getBoundingClientRect();
  const at = (event.clientX - place.left) / place.width;
  const [, t, text] = points.reduce((a, b) => (Math.abs(b[0] - at) < Math.abs(a[0] - at) ? b : a));
  tip.textContent = `${new Date(t).toLocaleTimeString()} · ${text}`;
  const box = root.getBoundingClientRect();
  tip.style.left = `${Math.max(0, Math.min(event.clientX - box.left - tip.offsetWidth / 2, box.width - tip.offsetWidth))}px`;
  tip.style.top = `${place.top - box.top - tip.offsetHeight - 4}px`;
};
root.onmouseleave = () => { root.querySelector('.tip').hidden = true; };

fitter(root).watch();
