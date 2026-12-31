// What the pages of the lab share: the plan (lab-panel.js), the virtual machines
// (vms-panel.js) and the problems (problems-panel.js). lab_plan.py puts it above
// each, after CONFIG.

// The result of each query: a list of { l: labels, v: value }. Each page fills it.
const data = {};

// Fills it with the last value of each series. False: there is nothing to draw yet.
function readData() {
  for (const frame of context.panelData.series) {
    const field = frame.fields.find((f) => f.type !== 'time');
    if (!field || !frame.length) continue;
    // At each refresh, Grafana first runs the script with the values taken out, then
    // with the new ones: the page stays as it is in between.
    if (!field.values.length) return false;
    const value = field.values[field.values.length - 1];
    (data[frame.refId] ||= []).push({ l: field.labels || {}, v: Number(value) });
  }
  return true;
}

const all = (query, match = {}) =>
  (data[query] || []).filter((s) => Object.entries(match).every(([key, value]) => s.l[key] === value));
const one = (query, match) => all(query, match)[0]?.v;
// The metrics of the collector, lab-inventory.
const lab = (name, match = {}) => all('inventory', { __name__: `lab_${name}`, ...match });

const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true });
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const percent = (used, total) => (total > 0 && used !== undefined ? (100 * used) / total : undefined);
// A share that is not nothing never shows as 0.
const round = (value) => (value === undefined ? '?' : value > 0 && value < 1 ? '<1' : Math.round(value));

// Sizes as their makers give them for disks (powers of 1000), and as the system
// shows them for memory and volumes (powers of 1024).
function size(bytes, base = 1024) {
  if (!Number.isFinite(bytes)) return '?';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let unit = 0;
  while (bytes >= base && unit < units.length - 1) {
    bytes /= base;
    unit += 1;
  }
  return `${bytes < 10 && unit > 1 ? bytes.toFixed(1) : Math.round(bytes)} ${units[unit]}`;
}

const lasted = (s) => (s >= 172800 ? `${Math.floor(s / 86400)} days` : s >= 3600 ? `${Math.floor(s / 3600)} h` : `${Math.floor(s / 60)} min`);

// --- Where to look -----------------------------------------------------------

// The name of its layer, also given to what it takes and to its problems.
const HYPERVISOR = 'Proxmox VE';
const labHostName = () => all('up', { role: 'lab_host' })[0]?.l.instance || 'lab-host';

const dashboardUrl = (uid, query = '') => `/d/${uid}${query}`;
const metricsUrl = (name, job = 'server') =>
  dashboardUrl(CONFIG.dashboards.server, `?var-job=${job}&var-nodename=${name}&var-node=${name}`);
const RULES_URL = '/alerting/list';
function logsUrl(expr) {
  const pane = {
    datasource: 'loki',
    queries: [{ refId: 'A', datasource: { type: 'loki', uid: 'loki' }, expr }],
    range: { from: 'now-1h', to: 'now' },
  };
  return `/explore?schemaVersion=1&panes=${encodeURIComponent(JSON.stringify({ logs: pane }))}`;
}

// --- The problems ------------------------------------------------------------

// Where to look at one, from the labels of its alert.
function problemUrl({ where, hostname, instance, dashboard: uid }) {
  if (uid) return dashboardUrl(uid);
  if (where === 'Ceph') return dashboardUrl(CONFIG.dashboards.ceph_cluster);
  if (where === HYPERVISOR) return CONFIG.pages.proxmox;
  if (hostname) return logsUrl(`{host="${hostname}"}`);
  if (instance === labHostName() || instance in CONFIG.vms) return metricsUrl(instance);
  return RULES_URL;
}

// The same alert has the same labels in a query and in Prometheus' list, but for
// those that only the query adds.
const alertKey = (labels) => JSON.stringify(Object.entries(labels)
  .filter(([name]) => name !== '__name__' && name !== 'alertstate').sort(([a], [b]) => (a < b ? -1 : 1)));

// The active alerts, each name and place once: what is broken first, then the
// warnings. "told" has the texts of its rules.yml, once explain() has read them.
function problems(root) {
  const found = new Map();
  for (const { l } of all('alerts')) {
    const key = `${l.alertname} · ${l.where}`;
    if (!found.has(key)) {
      found.set(key, { key, name: l.alertname, where: l.where, warning: l.severity === 'warning',
        url: problemUrl(l), told: root.told?.get(alertKey(l)) });
    }
  }
  return [...found.values()].sort((a, b) => a.warning - b.warning || natural(a.key, b.key));
}

// A query only gives the labels of the alerts. Their texts come from Prometheus' own
// list, through Grafana, which lets every role read it. "draw" then runs. What was
// read stays with the page: the next run of the script has it at once.
async function explain(root, draw) {
  if (!all('alerts').length) return;
  const run = (root.explaining = {});
  try {
    const answer = await fetch(`/api/prometheus/${CONFIG.prometheus}/api/v1/alerts`);
    if (!answer.ok) throw new Error(`Grafana answers ${answer.status}`);
    root.told = new Map((await answer.json()).data.alerts.map((alert) => [alertKey(alert.labels),
      { ...alert.annotations, since: Date.parse(alert.activeAt) }]));
    root.untold = '';
  } catch (error) {
    root.untold = error.message;
  }
  // The script has run again since: that run draws.
  if (root.isConnected && root.explaining === run) draw();
}

// --- The disks of a virtual machine ------------------------------------------

const LOOKS = { nvme: 'NVMe', ssd: 'SSD', hdd: 'HDD' };
// What the lab's own machines use a disk for, by the role Proxmox VE is told.
const useOf = (role) => ({ system: 'System', journal: 'Journal', ssd: 'OSD', hdd: 'OSD' }[role] || role);

// In the order of their slots: whole disks of the lab host, and volumes.
function vmDisks(vm) {
  return [
    ...lab('disk_vm', { vm }).map((s) => ({
      ...s.l, path: `/dev/${s.l.disk}`, bytes: lab('disk_bytes', { disk: s.l.disk })[0]?.v, base: 1000,
    })),
    ...lab('vm_disk_bytes', { vm }).map((s) => ({ ...s.l, path: `/dev/${s.l.group}/${s.l.volume}`, bytes: s.v, base: 1024 })),
  ].sort((a, b) => natural(a.slot, b.slot));
}

// The kind of a disk of the lab host: an NVMe SSD is told apart from the others.
const lookOf = (name) => (name.startsWith('nvme') ? 'nvme' : lab('disk_bytes', { disk: name })[0]?.l.kind);

// The kind of the lab host's disk behind a disk of a virtual machine: the disk
// itself, or the one that holds its volume, directly or under a mirror.
function mediumOf(disk) {
  if (!disk.volume) return lookOf(disk.disk);
  const group = lab('mirror_bytes', { group: disk.group })[0]?.l.mirror || disk.group;
  const part = lab('part_bytes', { group })[0]?.l;
  return part && lookOf(part.disk);
}

// What Ceph has written on a journal: the databases of the daemons that keep
// their data on a slower disk.
function journalUsed(vm) {
  const found = all('osd_meta', { hostname: vm }).map((s) => s.l.ceph_daemon)
    .filter((daemon) => one('osd_db_slow', { ceph_daemon: daemon }) > 0);
  if (!found.length) return undefined;
  return found.reduce((total, daemon) => total + (one('osd_db_used', { ceph_daemon: daemon }) || 0), 0);
}

// How full a disk is: a thin volume by what was written on it, a journal by the
// databases on it, a disk of Ceph by what its daemons hold.
function diskFill(disk) {
  const thin = disk.volume && lab('vm_disk_used_bytes', { group: disk.group, volume: disk.volume })[0]?.v;
  if (thin !== undefined) return percent(thin, disk.bytes);
  if (disk.role === 'journal') return percent(journalUsed(disk.vm), disk.bytes);
  const daemons = all('osd_meta', { hostname: disk.vm, device_class: disk.role }).map((s) => s.l.ceph_daemon);
  if (!daemons.length) return undefined;
  const total = (query) => daemons.reduce((t, daemon) => t + (one(query, { ceph_daemon: daemon }) || 0), 0);
  return percent(total('osd_used'), total('osd_total'));
}

// --- The height --------------------------------------------------------------

// Grafana gives a panel a fixed height, with a scroll bar of its own when its
// content is taller. The panel takes the height of its content instead, so only
// the page scrolls. Only for a panel alone on its dashboard: nothing below it
// moves. "over" gives what may reach below the content, an open menu.
function fitter(root, over = () => null) {
  const item = root.closest('.react-grid-item');
  const grid = item?.parentElement;
  const fit = () => {
    if (!item || !root.isConnected || !root.offsetHeight) return;
    if (grid.querySelectorAll(':scope > .react-grid-item').length !== 1) return;
    // What scrolls inside the panel, and the space under the content in there.
    let view = root.parentElement, under = 0;
    while (view !== item && !/auto|scroll/.test(getComputedStyle(view).overflowY)) {
      const style = getComputedStyle(view);
      under += parseFloat(style.paddingBottom) + parseFloat(style.marginBottom);
      view = view.parentElement;
    }
    if (view === item) return;
    under += parseFloat(getComputedStyle(view).paddingBottom);
    const above = over();
    const bottom = Math.max(root.getBoundingClientRect().bottom,
      above && !above.hidden ? above.getBoundingClientRect().bottom : 0);
    const content = bottom - view.getBoundingClientRect().top + view.scrollTop + under;
    const height = Math.ceil(item.offsetHeight - view.clientHeight + content);
    if (Math.abs(item.offsetHeight - height) <= 1) return;
    item.style.height = `${height}px`;
    grid.style.height = `${height}px`;
  };
  // Again when the content changes size, or when Grafana puts its own height
  // back. One watcher for the panel, whatever the number of times the script runs.
  fit.watch = () => {
    if (!item) return;
    item.labWatch?.disconnect();
    item.labWatch = new ResizeObserver(() => requestAnimationFrame(fit));
    item.labWatch.observe(root);
    item.labWatch.observe(item);
  };
  return fit;
}
