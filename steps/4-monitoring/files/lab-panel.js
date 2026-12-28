// The plan of the lab, drawn by Grafana's Business Text panel. Written by
// nexus-opc-lab.
//
// lab_plan (filter_plugins/lab_plan.py) puts CONFIG above this script,
// and gives the queries it reads. The panel runs it each time the data change,
// with "context". What changes within seconds comes another way, from Grafana Live:
// see "What changes fast".

const OK = 0, WARNING = 1, DOWN = 2, UNUSED = 3;
const root = context.element.querySelector('.lab');
// The name of its layer, also given to what it takes and to its problems.
const HYPERVISOR = 'Proxmox VE';

// --- The data ----------------------------------------------------------------

// The result of each query: a list of { l: labels, v: value }.
const data = {};
for (const frame of context.panelData.series) {
  const field = frame.fields.find((f) => f.type !== 'time');
  if (!field || !frame.length) continue;
  // At each refresh, Grafana first runs this script with the values taken out, then
  // with the new ones: the plan stays as it is in between.
  if (!field.values.length) return;
  const value = field.values[field.values.length - 1];
  (data[frame.refId] ||= []).push({ l: field.labels || {}, v: Number(value) });
}

const all = (query, match = {}) =>
  (data[query] || []).filter((s) => Object.entries(match).every(([key, value]) => s.l[key] === value));
const one = (query, match) => all(query, match)[0]?.v;
const sum = (samples) => samples.reduce((total, s) => total + s.v, 0);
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

const perSecond = (bytes) => `${size(bytes, 1000)}/s`;

// --- What changes fast -------------------------------------------------------

// Telegraf, on each server, sends its processors, its memory, and the counters of
// the lab host's disks and network cards, every second or so. Grafana Live passes
// them on to this page. They only move what "followed" names: nothing is drawn
// again. Without them, what Prometheus gives stays.

// Kept from one run of this script to the next.
const live = (window.labLive ||= { samples: {}, schemas: {}, subscriptions: [] });
const now = () => Date.now() / 1000;

// Too old, a live value says nothing of the present.
const fresh = (sample) => (sample && now() - sample.at < 5 * CONFIG.live.seconds ? sample : undefined);
const sampleOf = (measure, host, part = '') => fresh(live.samples[`${measure} ${host} ${part}`]);

const liveProcessor = (host, cpu = 'cpu-total') => sampleOf('cpu', host, cpu)?.usage_active;

function liveMemory(host) {
  const sample = sampleOf('mem', host);
  return sample && { used: sample.total - sample.available, percent: percent(sample.total - sample.available, sample.total) };
}

// How fast counters of the lab host grow, together, between their last two values.
function liveRate(measure, part, counters) {
  const sample = sampleOf(measure, labHost, part);
  const before = sample?.before;
  if (!before || sample.time <= before.time) return undefined;
  // A counter starts again from 0 with the lab host.
  return Math.max(0, sum(counters.map((c) => ({ v: sample[c] - before[c] }))) / (sample.time - before.time));
}

// The rows of a message: each has the time, its labels ("cpu=cpu0, host=ceph1") and
// its values. The names of the columns only come when they change.
function receive(measure, message) {
  if (message?.schema) live.schemas[measure] = message.schema.fields.map((f) => f.name);
  const names = live.schemas[measure];
  const columns = message?.data?.values;
  if (!names || !columns?.length) return;
  for (let row = 0; row < columns[0].length; row += 1) {
    const sample = { at: now() };
    names.forEach((name, i) => { sample[name] = columns[i][row]; });
    const labels = Object.fromEntries(String(sample.labels || '').split(', ').map((l) => l.split('=')));
    sample.time /= 1000;
    const key = `${measure} ${labels.host} ${labels.cpu || labels.name || labels.interface || ''}`;
    const { before, ...last } = live.samples[key] || {};
    sample.before = last;
    live.samples[key] = sample;
  }
  // Several messages come at once, one for each server.
  live.due ||= setTimeout(() => {
    live.due = undefined;
    live.draw();
  }, 100);
}

async function listen() {
  live.started = true;
  // Grafana's own library, which the plugin does not pass on.
  const { getGrafanaLiveSrv } = await window.System.import('@grafana/runtime');
  for (const path of ['cpu', 'mem', 'diskio', 'net']) {
    live.subscriptions.push(getGrafanaLiveSrv()
      .getStream({ scope: 'stream', namespace: CONFIG.live.stream, path })
      .subscribe((event) => receive(path, event.message)));
  }
}

function silence() {
  live.subscriptions.forEach((subscription) => subscription.unsubscribe());
  window.labLive = undefined;
}

// A layer of a later step is not installed yet: it is neither down nor a problem.
// Once it is, it is down if it does not answer.
const installed = (layer) => one('layers', { layer }) !== undefined;
const NOT_YET = 'not installed yet';

const labHost = all('up', { role: 'lab_host' })[0]?.l.instance || 'lab-host';

function serverState(name) {
  if (one('up', { instance: name }) !== 1) return DOWN;
  const about = all('alerts').some((s) => s.l.where === name || (s.l.where || '').startsWith(`${name},`));
  return about ? WARNING : OK;
}

// --- The links ---------------------------------------------------------------

const link = (title, url) => ({ title, url });
const dashboard = (title, uid, query = '') => link(title, `/d/${uid}${query}`);
const logs = (title, expr) => {
  const pane = {
    datasource: 'loki',
    queries: [{ refId: 'A', datasource: { type: 'loki', uid: 'loki' }, expr }],
    range: { from: 'now-1h', to: 'now' },
  };
  return link(title, `/explore?schemaVersion=1&panes=${encodeURIComponent(JSON.stringify({ logs: pane }))}`);
};
const metrics = (name, title = 'Its metrics') =>
  dashboard(title, CONFIG.dashboards.server, `?var-job=server&var-nodename=${name}&var-node=${name}`);
const inProxmox = (vm) =>
  link('Manage in Proxmox VE', `${CONFIG.pages.proxmox}/#v1:0:=qemu%2F${CONFIG.vms[vm].id}`);

const menus = {
  proxmox: [link('Manage in Proxmox VE', CONFIG.pages.proxmox), metrics(labHost), logs('Its logs', `{host="${labHost}"}`)],
  ceph: [
    link('Manage in Ceph', CONFIG.pages.ceph),
    dashboard('The cluster', CONFIG.dashboards.ceph_cluster),
    dashboard('Its disks', CONFIG.dashboards.ceph_disks),
    dashboard('Its pools', CONFIG.dashboards.ceph_pools),
  ],
  openstack: [
    link('Manage in OpenStack', CONFIG.pages.openstack),
    dashboard('The cloud', CONFIG.dashboards.openstack),
    dashboard('Its database and queue', CONFIG.dashboards.openstack_services),
    logs('Its logs', '{source="openstack"}'),
  ],
  labHost: [metrics(labHost, 'The lab host’s metrics'), logs('The lab host’s logs', `{host="${labHost}"}`)],
  logs: [logs('All the logs', '{host=~".+"}')],
  errors: [logs('The errors', '{host=~".+", source!="kubernetes"} | detected_level=~"error|critical|fatal"')],
  kubernetes: [
    link('Manage in Headlamp', CONFIG.pages.kubernetes),
    dashboard('The cluster', CONFIG.dashboards.kubernetes_cluster),
    dashboard('Its applications', CONFIG.dashboards.kubernetes_workloads),
    logs('Its applications’ logs', '{source="kubernetes"}'),
  ],
  prometheus: [
    dashboard('The monitoring itself', CONFIG.dashboards.monitoring),
    dashboard('All the servers', CONFIG.dashboards.server),
  ],
  loki: [dashboard('The monitoring itself', CONFIG.dashboards.monitoring), logs('All the logs', '{host=~".+"}')],
  grafana: [dashboard('The monitoring itself', CONFIG.dashboards.monitoring)],
  keycloak: [
    link('Manage in Keycloak', CONFIG.pages.keycloak),
    dashboard('Its logins and health', CONFIG.dashboards.keycloak),
  ],
  endpoints: [dashboard('Pages, APIs and certificates', CONFIG.dashboards.endpoints)],
};

// Where to look at a problem, from the labels of its alert.
function problemUrl({ where, hostname, instance, dashboard: uid }) {
  if (uid) return dashboard('', uid).url;
  if (where === 'Ceph') return dashboard('', CONFIG.dashboards.ceph_cluster).url;
  if (where === HYPERVISOR) return CONFIG.pages.proxmox;
  if (hostname) return logs('', `{host="${hostname}"}`).url;
  if (instance === labHost || instance in CONFIG.vms) return metrics(instance).url;
  return '/alerting/list';
}

// Nothing to open for a layer before its step.
const soon = [{ title: 'Not installed yet: its step comes later. It then shows here by itself.' }];
for (const name of ['ceph', 'openstack', 'kubernetes']) {
  if (!installed(name)) menus[name] = soon;
}

const active = all('alerts').map((s) => link(`${s.l.alertname} · ${s.l.where}`, problemUrl(s.l)));
menus.problems = [
  ...(active.length ? active : [{ title: `Nothing wrong. ${one('watched') ?? 0} rules are watched.` }]),
  link('All the rules', '/alerting/list'),
];

// --- The pieces --------------------------------------------------------------

const dot = (state) => (state === undefined ? '' : `<i class="dot s${state}"></i>`);

// What follows a live value: "read" gives the value, or nothing if it is not there,
// and "text" writes it. Without "text", it is the level of a liquid, in percent.
// "tip" also writes what shows under the pointer.
const followed = {};
function follow({ key, read, text, tip }) {
  followed[key] = { read, text, tip };
  return ` data-live="${esc(key)}"`;
}

// The attributes of an element that opens a menu of links when clicked.
function clickable(key, links) {
  if (!links) return '';
  menus[key] = links;
  return ` data-menu="${esc(key)}" tabindex="0"`;
}

// The liquid in a tank: orange when it is almost full, then red.
const levelClass = (value) => `liquid${value >= 90 ? ' full' : value >= 80 ? ' high' : ''}`;
const levelHeight = (value) => `${Math.min(100, Math.max(0, value)).toFixed(1)}%`;

// With "live", its level then follows a live value: see "What changes fast".
function liquid(value, live) {
  if (value === undefined && !live) return '';
  return `<span class="${levelClass(value)}" style="height:${levelHeight(value ?? 0)}"${live ? follow(live) : ''}></span>`;
}

// A text that does the same.
const figure = (text, live) => `<span${follow(live)}>${esc(text)}</span>`;

function chip(title, value, state, key, links) {
  return `<div class="box chip"${clickable(key, links)}><div class="title">${dot(state)}${esc(title)}</div>
    <div class="value">${esc(value)}</div></div>`;
}

function tank(title, { sub = '', big = '', foot = '', fill, state, key, links, kind = '', live, liveBig }) {
  return `<div class="box tank ${kind}"${clickable(key, links)}>${liquid(fill, live)}
    <div class="title">${dot(state)}${esc(title)}</div><div class="sub">${esc(sub)}</div>
    <div class="big">${liveBig ? figure(big, liveBig) : esc(big)}</div><div class="sub">${esc(foot)}</div></div>`;
}

// A layer that is not installed yet, with what it will hold.
function soonLayer(key, titles) {
  const body = titles.map((title) => chip(title, NOT_YET, UNUSED, `${key} ${title}`, soon)).join('');
  return { state: UNUSED, sub: NOT_YET, body, kind: 'soon' };
}

function layer(name, color, { sub = '', state, links, body, kind = '' }) {
  return `<section class="layer ${kind}" style="--c:${color}">
    <header${clickable(name, links)}><div class="title">${dot(state)}${esc(name)}</div>
    <div class="sub">${esc(sub)}</div></header><div class="body">${body}</div></section>`;
}

// --- The disks ---------------------------------------------------------------

const mirrorsMissing = sum(all('mirror_missing'));

const disks = lab('disk_bytes').map((s) => {
  const given = lab('disk_vm', { disk: s.l.disk })[0]?.l;
  const parts = lab('part_bytes', { disk: s.l.disk }).sort((a, b) => a.l.order - b.l.order);
  // What it looks like in the bay: an NVMe SSD is told apart from the others.
  const look = s.l.disk.startsWith('nvme') ? 'nvme' : s.l.kind;
  return { name: s.l.disk, kind: s.l.kind, look, model: s.l.model, bytes: s.v, vm: given?.vm, parts };
}).sort((a, b) => natural(a.name, b.name));
const LOOKS = { nvme: 'NVMe', ssd: 'SSD', hdd: 'HDD' };

// Ceph's daemons on a virtual machine's disks of one kind: used, total, state.
function osds(vm, kind) {
  const found = all('osd_meta', { hostname: vm, device_class: kind }).map((s) => s.l.ceph_daemon);
  if (!found.length) return undefined;
  const total = (query) => sum(found.map((daemon) => ({ v: one(query, { ceph_daemon: daemon }) || 0 })));
  return {
    used: total('osd_used'),
    total: total('osd_total'),
    state: found.every((daemon) => one('osd_up', { ceph_daemon: daemon }) === 1) ? OK : DOWN,
  };
}

// Their state. Once installed, Ceph knows every disk it has: if it does not say,
// that is a problem, but the disk itself may be fine.
const osdState = (vm, kind) => osds(vm, kind)?.state ?? (installed('ceph') ? WARNING : UNUSED);

// The link to them, once Ceph is installed.
const cephDisks = () => (installed('ceph') ? [dashboard('Its disks in Ceph', CONFIG.dashboards.ceph_disks)] : []);

// The space used in a partition, as far as the metrics tell.
function partUsed(disk, part) {
  if (part.l.use === 'filesystem') return lab('part_used_bytes', { part: part.l.part })[0]?.v || 0;
  if (part.l.use === 'mirror') {
    const group = lab('mirror_bytes', { mirror: part.l.group })[0]?.l.group;
    return sum(lab('volume_used_bytes', { group }));
  }
  // Volumes given to virtual machines: Ceph's journals take all of theirs, and
  // its SSD disks what Ceph has written.
  return lab('vm_disk_bytes', { group: part.l.group }).reduce(
    (total, v) => total + (v.l.exported_role === 'journal' ? v.v : osds(v.l.vm, disk.kind)?.used || 0), 0);
}

// A disk's state: down when a Ceph daemon on it is, a problem when its mirror
// misses a member.
function diskState(disk) {
  if (disk.vm) return osdState(disk.vm, disk.kind);
  if (!disk.parts.length) return UNUSED;
  const states = disk.parts.filter((p) => p.l.use === 'group').flatMap((part) => lab('vm_disk_bytes', { group: part.l.group })
    .filter((v) => v.l.exported_role !== 'journal').map((v) => osdState(v.l.vm, disk.kind)));
  if (states.includes(DOWN)) return DOWN;
  const degraded = disk.parts.some((p) => p.l.use === 'mirror') && mirrorsMissing > 0;
  return degraded || states.includes(WARNING) ? WARNING : OK;
}

// When a disk will be full, at its pace of the last minutes, if it is soon: the
// first of what is on it, a daemon of Ceph or a volume of the lab host.
function fullIn(disk) {
  const osdsOf = (vm) => all('osd_meta', { hostname: vm, device_class: disk.kind }).map(({ l: { ceph_daemon } }) => ({
    free: one('osd_total', { ceph_daemon }) - one('osd_used', { ceph_daemon }), growth: one('osd_growth', { ceph_daemon }),
  }));
  const volumesOf = (group) => lab('volume_bytes', { group }).map((v) => ({
    free: v.v - lab('volume_used_bytes', { group, volume: v.l.volume })[0]?.v,
    growth: one('volume_growth', { group, volume: v.l.volume }),
  }));
  const held = disk.vm ? osdsOf(disk.vm) : disk.parts.flatMap(({ l: { use, group } }) => {
    if (use === 'mirror') return volumesOf(lab('mirror_bytes', { mirror: group })[0]?.l.group);
    return lab('vm_disk_bytes', { group, exported_role: disk.kind }).flatMap((v) => osdsOf(v.l.vm));
  });
  const seconds = Math.min(...held.filter((h) => h.growth > 0 && h.free >= 0).map((h) => h.free / h.growth));
  if (!(seconds < CONFIG.full_soon)) return '';
  const minutes = Math.ceil(seconds / 60);
  return `full in ${minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`}`;
}

function diskTile(disk) {
  let fill;
  if (disk.vm) {
    const ceph = osds(disk.vm, disk.kind);
    fill = percent(ceph?.used, ceph?.total);
  } else if (disk.parts.length) {
    fill = percent(sum(disk.parts.map((part) => ({ v: partUsed(disk, part) }))), disk.bytes);
  }
  const empty = !disk.vm ? 'not used' : installed('ceph') ? '?' : 'not used yet';
  // An NVMe drive's sensor has the name of its controller, without the namespace.
  const temperature = all('temperature').find((s) => disk.name.startsWith(`${s.l.chip.replace('nvme_', '')}n`))?.v;
  const rate = one('disk_rate', { device: disk.name });
  const full = fullIn(disk);
  const links = disk.vm ? [inProxmox(disk.vm), ...cephDisks(), ...menus.labHost] : menus.labHost;
  const tip = temperature ? ` data-tip="${Math.round(temperature)} °C"` : '';
  return `<div class="slot ${disk.look}"><div class="box drive"${clickable(disk.name, links)}${tip}>${liquid(fill)}
    <div class="title">${dot(diskState(disk))}${esc(disk.name)}</div>
    <div class="sub">${esc(size(disk.bytes, 1000))}</div>
    <div class="big">${esc(fill === undefined ? empty : `${round(fill)} %`)}</div>
    <div class="sub foot">${full ? `<span class="soon-full">${esc(full)}</span>` : ''}
      ${figure(rate === undefined ? '' : perSecond(rate), {
        key: `rate ${disk.name}`, read: () => liveRate('diskio', disk.name, ['read_bytes', 'write_bytes']), text: perSecond,
      })}</div></div>
    <span class="look">${LOOKS[disk.look]}</span></div>`;
}

// Side by side, up to twelve in a row: the fewer they are, the wider.
const BAY = 12;
function diskBay() {
  return `<div class="bay" style="--columns:${Math.min(BAY, disks.length)}">${disks.map(diskTile).join('')}</div>`;
}

// --- The layers --------------------------------------------------------------

function segment(title, bytes, used) {
  // Small partitions stay readable: the widths grow with the square root.
  return `<div class="segment" style="flex-grow:${Math.round(Math.sqrt(bytes / 1e9) * 10) || 1}">
    ${liquid(percent(used, bytes))}<span>${esc(title)}</span></div>`;
}

// One framed line for each disk and each mirror: its state, its path, its parts.
function storageRow(path, state, segments, note = '') {
  return `<div class="disk-row"${clickable(`layout ${path}`, menus.labHost)}>
    <b>${dot(state)}${esc(`${path} ${note}`)}</b>${segments.join('')}</div>`;
}

// The storage as Debian holds it. What a layer above takes is only named: the
// layer itself shows what it does with it.
// A partition goes by its name alone: its line gives the path of its disk.
function partSegment(part) {
  const path = part.l.part;
  const bytes = size(part.v);
  if (part.l.use === 'filesystem') {
    const used = lab('part_used_bytes', { part: part.l.part })[0]?.v;
    return segment(`${path} · ${part.l.mount || part.l.fstype} ${bytes}`, part.v, used);
  }
  if (part.l.use === 'mirror') return segment(`${path} ${bytes} · member of ${part.l.group}`, part.v);
  if (part.l.use === 'group' && lab('vm_disk_bytes', { group: part.l.group }).length) {
    return segment(`${path} ${bytes} → ${HYPERVISOR}`, part.v);
  }
  return segment(`${path} ${bytes} · ${part.l.group || part.l.fstype || 'empty'}`, part.v);
}

function mirrorRow(mirror) {
  const volumes = lab('volume_bytes', { group: mirror.l.group });
  const segments = volumes.map((v) => {
    if (v.l.kind === 'pool') return segment(`→ ${HYPERVISOR} ${size(v.v)}`, v.v);
    const used = lab('volume_used_bytes', { group: v.l.group, volume: v.l.volume })[0]?.v;
    const share = used === undefined ? '' : ` · ${round(percent(used, v.v))} %`;
    const mount = v.l.mount ? ` · ${v.l.mount}` : '';
    return segment(`/dev/${v.l.group}/${v.l.volume}${mount} ${size(v.v)}${share}`, v.v, used);
  });
  const free = mirror.v - sum(volumes);
  if (free > 0) segments.push(segment(`free ${size(free)}`, free));
  return storageRow(`/dev/${mirror.l.mirror}`, mirrorsMissing > 0 ? WARNING : OK, segments,
    mirror.l.level.toUpperCase());
}

function diskRow(disk) {
  let segments;
  if (disk.vm) {
    segments = [segment(`${size(disk.bytes, 1000)} → ${disk.vm}`, disk.bytes)];
  } else if (disk.parts.length) {
    segments = disk.parts.map(partSegment);
  } else {
    segments = [segment(`${size(disk.bytes, 1000)} · not partitioned`, disk.bytes)];
  }
  return storageRow(`/dev/${disk.name}`, diskState(disk), segments);
}

// The disks that are partitioned, the mirrors made of them, then the disks given
// whole to a virtual machine.
function storage() {
  return `<div class="storage">${[
    ...disks.filter((d) => !d.vm).map(diskRow),
    ...lab('mirror_bytes').map(mirrorRow),
    ...disks.filter((d) => d.vm).map(diskRow),
  ].join('')}</div>`;
}

// The disks of a virtual machine, in the order of its slots: whole disks of the
// lab host, and volumes.
function vmDisks(vm) {
  return [
    ...lab('disk_vm', { vm }).map((s) => ({
      ...s.l, path: `/dev/${s.l.disk}`, bytes: lab('disk_bytes', { disk: s.l.disk })[0]?.v, base: 1000,
    })),
    ...lab('vm_disk_bytes', { vm }).map((s) => ({ ...s.l, path: `/dev/${s.l.group}/${s.l.volume}`, bytes: s.v, base: 1024 })),
  ].sort((a, b) => natural(a.slot, b.slot));
}

// What Ceph has written on a journal: the databases of the daemons that keep
// their data on a slower disk.
function journalUsed(vm) {
  const found = all('osd_meta', { hostname: vm }).map((s) => s.l.ceph_daemon)
    .filter((daemon) => one('osd_db_slow', { ceph_daemon: daemon }) > 0);
  if (!found.length) return undefined;
  return sum(found.map((daemon) => ({ v: one('osd_db_used', { ceph_daemon: daemon }) || 0 })));
}

// One line for each disk: its use, its size, and how full it is. A thin volume
// is filled by what was written on it, a disk of Ceph by what its daemon holds,
// a journal by the databases on it.
function vmDisk(disk) {
  const role = disk.exported_role;
  const journal = role === 'journal';
  const thin = disk.volume && lab('vm_disk_used_bytes', { group: disk.group, volume: disk.volume })[0]?.v;
  const ceph = osds(disk.vm, role);
  const written = journal ? journalUsed(disk.vm) : undefined;
  const fill = thin !== undefined ? percent(thin, disk.bytes)
    : journal ? percent(written, disk.bytes) : percent(ceph?.used, ceph?.total);
  // A kind of disk is written as a name: SSD, HDD.
  const name = lab('disk_bytes', { kind: role }).length ? role.toUpperCase() : role;
  const links = [
    { title: disk.path },
    ...(fill === undefined ? [] : [{
      title: journal ? `${size(written)} of ${size(disk.bytes)} · ${round(fill)} % used` : `${round(fill)} % used`,
    }]),
    inProxmox(disk.vm),
    ...(ceph || journal ? cephDisks() : []),
  ];
  return `<div class="vm-disk"${clickable(`disk ${disk.vm} ${disk.slot}`, links)}>${liquid(fill)}
    <span>${esc(`${name} ${size(disk.bytes, disk.base)}`)}</span></div>`;
}

function virtualMachines() {
  const tiles = Object.keys(CONFIG.vms).map((name) => {
    const cpu = one('cpu', { instance: name });
    const memory = percent(
      one('memory_total', { instance: name }) - one('memory_free', { instance: name }),
      one('memory_total', { instance: name }));
    const links = [inProxmox(name), metrics(name), logs('Its logs', `{host="${name}"}`)];
    if (installed('ceph') && CONFIG.ceph_vms.includes(name)) {
      links.push(dashboard('Seen by Ceph', CONFIG.dashboards.ceph_host, `?var-ceph_hosts=${name}`));
    }
    const gauge = (label, value, read) =>
      `<div class="gauge">${liquid(Number.isFinite(value) ? value : undefined, { key: `${label} level ${name}`, read })}
        <span>${label}<br>${figure(Number.isFinite(value) ? `${round(value)}%` : '?',
          { key: `${label} ${name}`, read, text: (v) => `${round(v)}%` })}</span></div>`;
    return `<div class="box vm"${clickable(name, links)}><div class="title">${dot(serverState(name))}${esc(name)}</div>
      <div class="gauges">${gauge('CPU', cpu, () => liveProcessor(name))}${gauge('RAM', memory, () => liveMemory(name)?.percent)}</div>
      <div class="vm-disks">${vmDisks(name).map(vmDisk).join('')}</div></div>`;
  });
  const running = Object.keys(CONFIG.vms).filter((name) => one('up', { instance: name }) === 1).length;
  return { running, body: tiles.join('') };
}

// The name of a storage class, with what it is made of.
function className(name) {
  const kind = CONFIG.classes[name];
  return kind ? `${name} · ${kind.disks.toUpperCase()} · ${kind.copies} copies` : name;
}

function ceph() {
  const classes = Object.keys(CONFIG.classes);
  if (!installed('ceph')) return soonLayer('pool', classes.map(className));
  const health = one('ceph_health');
  if (health === undefined) {
    const body = classes.map((name) => chip(className(name), '?', DOWN, `pool ${name}`, menus.ceph)).join('');
    return { state: DOWN, sub: 'does not answer', body };
  }
  const up = all('osd_up');
  const pools = all('pool_stored')
    .filter((s) => !s.l.name.startsWith('.'))
    .sort((a, b) => natural(a.l.name, b.l.name))
    .map((s) => {
      const free = one('pool_free', { name: s.l.name });
      const used = percent(s.v, s.v + free);
      return tank(className(s.l.name), {
        big: `${round(used)} %`, foot: `${size(s.v)} of ${size(s.v + free)}`,
        fill: used, state: health, key: `pool ${s.l.name}`, links: menus.ceph, kind: 'pool',
      });
    });
  return {
    state: health,
    sub: `${['HEALTH_OK', 'HEALTH_WARN', 'HEALTH_ERR'][health]} · ${sum(up)}/${up.length} OSDs`,
    body: pools.join(''),
  };
}

function kubernetes() {
  if (!installed('kubernetes')) return soonLayer('kubernetes', CONFIG.kubernetes_nodes);
  const states = CONFIG.kubernetes_nodes.map((name) => {
    if (one('kubernetes', { instance: name }) !== 1) return [name, DOWN, 'down'];
    const cpu = one('cpu', { instance: name });
    const memory = percent(
      one('memory_total', { instance: name }) - one('memory_free', { instance: name }),
      one('memory_total', { instance: name }));
    const about = all('alerts').some((s) => s.l.where === name || (s.l.where || '').startsWith(`${name},`));
    return [name, about ? WARNING : OK, `CPU ${round(cpu)}% · RAM ${round(memory)}%`];
  });
  const up = states.filter(([, state]) => state !== DOWN).length;
  return {
    state: up === states.length ? (states.some(([, state]) => state === WARNING) ? WARNING : OK) : DOWN,
    sub: `${up} of ${states.length} nodes`,
    body: states.map(([name, state, value]) => chip(name, value, state, `kubernetes ${name}`, [
      dashboard('Its metrics', CONFIG.dashboards.server, `?var-job=kubernetes&var-nodename=${name}&var-node=${name}`),
      logs('Its logs', `{host="${name}"}`),
    ])).join(''),
  };
}

function openstack() {
  if (!installed('openstack')) {
    return soonLayer('openstack', ['Processors', 'Memory', 'Volumes', 'Floating IPs', 'Images']);
  }
  const os = (name) => {
    const samples = all('openstack', { __name__: `openstack_${name}` });
    return samples.length ? sum(samples) : undefined;
  };
  const state = one('openstack_state') ?? DOWN;
  const of = (used, total, format = (v) => v) =>
    used === undefined ? '?' : `${format(used)} of ${format(total)} used`;
  // What Nova counts is reserved for the instances, not consumed by them.
  // Processors are shared, so their number on the compute node is no limit.
  const vcpus = os('nova_vcpus_used');
  const memory = os('nova_memory_used_bytes');
  const chips = [
    ['Processors', vcpus === undefined ? '?' : `${vcpus} vCPU given to instances`],
    ['Memory', memory === undefined ? '?' : `${size(memory)} of ${size(os('nova_memory_available_bytes'))} given to instances`],
    ['Volumes', `${os('cinder_volumes') ?? '?'}`],
    ['Floating IPs', of(os('neutron_floating_ips'), CONFIG.floating_ips)],
    ['Images', `${os('glance_images') ?? '?'}`],
  ].map(([title, value]) => chip(title, value, state, `openstack ${title}`, menus.openstack));
  return { state, sub: `${os('nova_running_vms') ?? '?'} instances`, body: chips.join('') };
}

function proxmox() {
  const state = serverState(labHost);
  const storageName = CONFIG.vms_storage;
  const chips = [
    ['Given to the virtual machines',
      `${sum(all('pve_cpus'))} vCPU on ${one('cores') ?? '?'} threads · ${size(sum(all('pve_memory')))} of memory`],
    ['Virtual disks (thin)',
      `${size(one('storage_used', { storage: storageName }))} of ${size(one('storage_total', { storage: storageName }))}`],
    [`${CONFIG.lan_bridge} · local network`,
      `bridge on ${lab('nic_up', { bridge: CONFIG.lan_bridge }).map((s) => s.l.nic).join(', ') || '?'}`],
    [`${CONFIG.internal_bridge} · internal`, `${CONFIG.internal_network} · ${Object.keys(CONFIG.vms).length} VMs`],
  ].map(([title, value]) => chip(title, value, state, `proxmox ${title}`, menus.proxmox));
  return { state, sub: 'the hypervisor', body: chips.join('') };
}

function monitoring() {
  // The servers: the virtual machines, and the lab host.
  const known = (one('sources_read') ?? 0) + Object.keys(CONFIG.vms).length + 1;
  const up = one('sources_up') ?? 0;
  const hosts = one('log_hosts');
  const problems = all('alerts').length;
  const errors = one('log_errors') ?? 0;
  const down = one('monitoring_state') ?? DOWN;
  const probes = all('probes');
  return `<aside style="--c:#8593a8"><div class="title">${dot(down ? WARNING : OK)}Monitoring</div>
    ${chip('Prometheus', `${up} of ${known} sources`, up >= known ? OK : WARNING, 'prometheus', menus.prometheus)}
    ${chip('Loki', hosts === undefined ? 'no logs' : `${hosts} hosts`, hosts === undefined ? DOWN : OK, 'loki', menus.loki)}
    ${chip('Grafana', 'you are here', OK, 'grafana', menus.grafana)}
    ${chip('Keycloak', one('keycloak') === 1 ? 'single sign-on' : 'does not answer', one('keycloak') === 1 ? OK : DOWN, 'keycloak', menus.keycloak)}
    ${chip('Pages and APIs', `${probes.filter((s) => s.v === 1).length} of ${probes.length} answer`,
      probes.length && probes.every((s) => s.v === 1) ? OK : WARNING, 'endpoints', menus.endpoints)}
    ${chip('Problems', problems || 'none', problems ? DOWN : OK, 'problems', menus.problems)}
    ${chip(`Errors in the logs, ${CONFIG.errors.window}`, errors,
      errors > CONFIG.errors.warning ? WARNING : OK, 'errors', menus.errors)}</aside>`;
}

function network() {
  const cards = lab('nic_up').sort((a, b) => Number(a.l.used !== 'yes') - Number(b.l.used !== 'yes') || natural(a.l.nic, b.l.nic));
  const rows = cards.map((card) => {
    const used = card.l.used === 'yes';
    const speed = lab('nic_speed_bytes', { nic: card.l.nic })[0]?.v;
    let state = UNUSED, status = 'not used';
    if (used) {
      state = card.v ? OK : DOWN;
      status = card.v ? `link up${speed ? ` · ${(speed * 8) / 1e9} Gb/s` : ''}` : 'no link: check the cable';
    }
    const rates = (received, sent) => `↓ ${perSecond(received)} ↑ ${perSecond(sent)}`;
    const read = () => {
      const received = liveRate('net', card.l.nic, ['bytes_recv']);
      return received === undefined ? undefined : [received, liveRate('net', card.l.nic, ['bytes_sent'])];
    };
    return `<div class="card s${state}">${dot(state)}<b>${esc(card.l.nic)}</b>
      <span>${esc(card.l.kind === 'wifi' ? 'Wi-Fi' : card.l.driver)}</span><span>${esc(status)}</span>
      <span class="rate">${used ? figure(rates(one('net_in', { device: card.l.nic }) ?? 0, one('net_out', { device: card.l.nic }) ?? 0),
        { key: `net ${card.l.nic}`, read, text: (v) => rates(...v) }) : ''}</span></div>`;
  });
  return `<div class="box network"${clickable('network', menus.labHost)}><div class="title">Network</div>${rows.join('')}</div>`;
}

// One gauge for each thread of the processor, in two rows.
function processor(state, temperature) {
  const threads = all('threads').sort((a, b) => a.l.cpu - b.l.cpu);
  const cpu = threads.length ? sum(threads) / threads.length : one('cpu', { instance: labHost });
  const gauges = threads.map((s) => {
    const tip = (value) => `Thread ${s.l.cpu} · ${round(value)} %`;
    return `<div class="thread" data-tip="${esc(tip(s.v))}">${liquid(s.v, {
      key: `thread ${s.l.cpu}`, read: () => liveProcessor(labHost, `cpu${s.l.cpu}`), tip,
    })}</div>`;
  }).join('');
  return `<div class="box processor"${clickable('processor', menus.labHost)}>
    <div class="title">${dot(state)}Processor<b class="total">${figure(`${round(cpu)} %`,
      { key: 'processor', read: () => liveProcessor(labHost), text: (v) => `${round(v)} %` })}</b></div>
    <div class="threads" style="--columns:${Math.ceil(threads.length / 2)}">${gauges}</div>
    <div class="sub">${one('cores') ?? '?'} threads${temperature ? ` · ${Math.round(temperature)} °C` : ''}</div></div>`;
}

function hardware() {
  const total = one('memory_total', { instance: labHost });
  const used = total - one('memory_free', { instance: labHost });
  const temperature = all('temperature').find((s) => !s.l.chip.startsWith('nvme'))?.v;
  const state = serverState(labHost);
  return `${diskBay()}<div class="line">
    ${processor(state, temperature)}
    ${tank('Memory', {
      big: size(used), fill: percent(used, total), state, key: 'memory', links: menus.labHost, kind: 'wide',
      foot: `of ${size(total)}`,
      live: { key: 'memory level', read: () => liveMemory(labHost)?.percent },
      liveBig: { key: 'memory', read: () => liveMemory(labHost)?.used, text: (v) => size(v) },
    })}
    ${network()}</div>`;
}

// --- The page ----------------------------------------------------------------

// Make one element like another, by changing only what differs: the rest keeps its
// place, its motion, and what the pointer is on.
function become(there, wanted) {
  for (const { name } of [...there.attributes]) if (!wanted.hasAttribute(name)) there.removeAttribute(name);
  for (const { name, value } of wanted.attributes) if (there.getAttribute(name) !== value) there.setAttribute(name, value);
  const news = [...wanted.childNodes];
  while (there.childNodes.length > news.length) there.lastChild.remove();
  news.forEach((child, i) => {
    const old = there.childNodes[i];
    if (!old) there.append(child);
    else if (old.nodeName !== child.nodeName) old.replaceWith(child);
    else if (child.nodeType === Node.ELEMENT_NODE) become(old, child);
    else if (old.nodeValue !== child.nodeValue) old.nodeValue = child.nodeValue;
  });
}

const vms = virtualMachines();
root.className = `lab ${context.grafana.theme.isDark ? 'dark' : 'light'}`;
if (!root.querySelector('.plan')) {
  root.innerHTML = `<style></style><div class="plan"></div><nav class="menu" hidden></nav><div class="tip" hidden></div>`;
}
const styles = root.querySelector('style');
if (styles.textContent !== CONFIG.styles) styles.textContent = CONFIG.styles;
const plan = document.createElement('div');
plan.className = 'plan';
plan.innerHTML = `<div class="legend"><span>${dot(OK)}fine</span><span>${dot(WARNING)}a problem</span><span>${dot(DOWN)}down</span>
    <span>${dot(UNUSED)}not used, or not installed yet</span><span>Click anything to manage it or to see more.</span></div>
  <div class="stack"><div class="layers">
    ${layer('Kubernetes', '#326ce5', { links: menus.kubernetes, ...kubernetes() })}
    ${layer('OpenStack', '#7c3aed', { ...openstack(), links: menus.openstack })}
    ${layer('Ceph storage', '#d0606a', { ...ceph(), links: menus.ceph })}
    ${layer('Virtual machines', '#8593a8', {
      sub: `${vms.running} of ${Object.keys(CONFIG.vms).length} running`, body: vms.body,
      state: vms.running === Object.keys(CONFIG.vms).length ? OK : DOWN, links: menus.proxmox,
    })}
    ${layer(HYPERVISOR, '#d97706', { ...proxmox(), links: menus.proxmox })}
    ${layer('Debian', '#c4527a', { sub: 'storage layout', state: serverState(labHost), links: menus.labHost, body: storage() })}
  </div>${monitoring()}</div>
  ${layer('Bare metal', '#9aa0aa', {
    sub: lab('cpu_info')[0]?.l.model?.replace(/ \d+-Core Processor/, '') || '',
    state: serverState(labHost), links: menus.labHost, body: hardware(),
  })}`;
become(root.querySelector('.plan'), plan);

// Move what follows a live value.
live.draw = () => {
  if (!root.isConnected) return silence();
  for (const element of root.querySelectorAll('[data-live]')) {
    const { read, text, tip } = followed[element.dataset.live] || {};
    const value = read?.();
    if (value === undefined) continue;
    if (text) {
      element.textContent = text(value);
    } else {
      element.className = levelClass(value);
      element.style.height = levelHeight(value);
    }
    if (tip) element.parentElement.dataset.tip = tip(value);
  }
  if (root.pointed?.isConnected) hint(root.pointed);
};
live.draw();
if (!live.started) listen();

// --- The height --------------------------------------------------------------

// Grafana gives a panel a fixed height, with a scroll bar of its own when its
// content is taller. The panel takes the height of the plan instead, so only the
// page scrolls. Only for a panel alone on its dashboard: nothing below it moves.
const item = root.closest('.react-grid-item');
const grid = item?.parentElement;

function fit() {
  if (!item || !root.isConnected || !root.offsetHeight) return;
  if (grid.querySelectorAll(':scope > .react-grid-item').length !== 1) return;
  // What scrolls inside the panel, and the space under the plan in there.
  let view = root.parentElement, under = 0;
  while (view !== item && !/auto|scroll/.test(getComputedStyle(view).overflowY)) {
    const style = getComputedStyle(view);
    under += parseFloat(style.paddingBottom) + parseFloat(style.marginBottom);
    view = view.parentElement;
  }
  if (view === item) return;
  under += parseFloat(getComputedStyle(view).paddingBottom);
  // An open menu may reach below the plan.
  const menu = root.querySelector('.menu');
  const bottom = Math.max(root.getBoundingClientRect().bottom, menu.hidden ? 0 : menu.getBoundingClientRect().bottom);
  const content = bottom - view.getBoundingClientRect().top + view.scrollTop + under;
  const height = Math.ceil(item.offsetHeight - view.clientHeight + content);
  if (Math.abs(item.offsetHeight - height) <= 1) return;
  item.style.height = `${height}px`;
  grid.style.height = `${height}px`;
}

// --- The menu ----------------------------------------------------------------

// It stays open when the data are refreshed.
function show(key) {
  const menu = root.querySelector('.menu');
  const target = [...root.querySelectorAll('[data-menu]')].find((element) => element.dataset.menu === key);
  root.dataset.open = target ? key : '';
  menu.hidden = !target;
  if (!target) return fit();
  menu.innerHTML = `<div class="title">${esc(key.replace(/^(openstack|kubernetes|proxmox|pool|layout|disk) /, ''))}</div>${menus[key]
    .map((l) => (l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">↗ ${esc(l.title)}</a>`
      : `<p>${esc(l.title)}</p>`))
    .join('')}`;
  const box = root.getBoundingClientRect();
  const place = target.getBoundingClientRect();
  menu.style.left = `${Math.max(0, Math.min(place.left - box.left + 12, box.width - menu.offsetWidth - 4))}px`;
  menu.style.top = `${place.top - box.top + Math.min(place.height, 44)}px`;
  fit();
}

root.onclick = (event) => {
  if (event.target.closest('.menu')) return;
  const key = event.target.closest('[data-menu]')?.dataset.menu;
  show(key === root.dataset.open ? '' : key);
};
root.onkeydown = (event) => {
  if (event.key === 'Escape') show('');
  if (event.key === 'Enter' && event.target.dataset.menu) show(event.target.dataset.menu);
};
if (root.dataset.open) show(root.dataset.open);

// --- What shows under the pointer ----------------------------------------------

function hint(target) {
  const tip = root.querySelector('.tip');
  root.pointed = target;
  tip.hidden = !target;
  if (!target) return;
  tip.textContent = target.dataset.tip;
  const box = root.getBoundingClientRect();
  const place = target.getBoundingClientRect();
  tip.style.left = `${place.left - box.left + (place.width - tip.offsetWidth) / 2}px`;
  tip.style.top = `${place.top - box.top - tip.offsetHeight - 6}px`;
}
root.onmouseover = (event) => hint(event.target.closest('[data-tip]'));
root.onmouseleave = () => hint();

// Again when the plan changes size, or when Grafana puts its own height back.
// One watcher for the panel, whatever the number of times this script runs.
if (item) {
  item.labWatch?.disconnect();
  item.labWatch = new ResizeObserver(() => requestAnimationFrame(fit));
  item.labWatch.observe(root);
  item.labWatch.observe(item);
}
