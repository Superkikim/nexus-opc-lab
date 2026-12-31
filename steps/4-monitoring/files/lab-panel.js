// The plan of the lab, drawn by Grafana's Business Text panel. Written by
// nexus-opc-lab.
//
// lab_plan (filter_plugins/lab_plan.py) puts CONFIG and panel-common.js above
// this script, and gives the queries it reads. The panel runs it each time the data change,
// with "context". What changes within seconds comes another way, from Grafana Live:
// see "What changes fast".

const OK = 0, WARNING = 1, DOWN = 2, UNUSED = 3;
const root = context.element.querySelector('.lab');

// --- The data ----------------------------------------------------------------

if (!readData()) return;

const sum = (samples) => samples.reduce((total, s) => total + s.v, 0);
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

const labHost = labHostName();

function serverState(name) {
  if (one('up', { instance: name }) !== 1) return DOWN;
  const about = all('alerts').some((s) => s.l.where === name || (s.l.where || '').startsWith(`${name},`));
  return about ? WARNING : OK;
}

// --- The links ---------------------------------------------------------------

const link = (title, url) => ({ title, url });
const dashboard = (title, uid, query = '') => link(title, dashboardUrl(uid, query));
const logs = (title, expr) => link(title, logsUrl(expr));
const metrics = (name, title = 'Its metrics') => link(title, metricsUrl(name));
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
  updates: [dashboard('What waits, and on which server', CONFIG.dashboards.updates)],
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

// Nothing to open for a layer before its step.
const soon = [{ title: 'Not installed yet: its step comes later. It then shows here by itself.' }];
for (const name of ['ceph', 'openstack', 'kubernetes']) {
  if (!installed(name)) menus[name] = soon;
}

menus.vms = [dashboard('All virtual machines, in detail', CONFIG.dashboards.vms), ...menus.proxmox];
// Each problem, with what it means under it once that is read.
function problemsMenu() {
  const active = problems(root).map((p) => ({ ...link(p.key, p.url), about: p.told?.summary }));
  return [
    ...(active.length ? [...active, dashboard('What to do about them', CONFIG.dashboards.problems)]
      : [{ title: `Nothing wrong. ${one('watched') ?? 0} rules are watched.` }]),
    link('All the rules', RULES_URL),
  ];
}
menus.problems = problemsMenu();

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
const severity = (value) => (value >= 90 ? 'full' : value >= 80 ? 'high' : '');
const levelClass = (value) => `liquid ${severity(value)}`.trim();
const levelHeight = (value) => `${Math.min(100, Math.max(0, value)).toFixed(1)}%`;

// With "live", its level then follows a live value: see "What changes fast".
function liquid(value, live) {
  if (value === undefined && !live) return '';
  return `<span class="${levelClass(value)}" style="height:${levelHeight(value ?? 0)}"${live ? follow(live) : ''}></span>`;
}

// A text that does the same.
const figure = (text, live) => `<span${follow(live)}>${esc(text)}</span>`;

// "tip" shows under the pointer; "note" is a last line.
function chip(title, value, state, key, links, { tip = '', note = '' } = {}) {
  return `<div class="box chip"${clickable(key, links)}${tip ? ` data-tip="${esc(tip)}"` : ''}><div class="title">${dot(state)}${esc(title)}</div>
    <div class="value">${esc(value)}</div>${note ? `<div class="note">${esc(note)}</div>` : ''}</div>`;
}

function tank(title, { sub = '', big = '', foot = '', fill, state, key, links, kind = '', live, liveBig, extra = '' }) {
  return `<div class="box tank ${kind}"${clickable(key, links)}>${liquid(fill, live)}${extra}
    <div class="title">${dot(state)}${esc(title)}</div><div class="sub">${esc(sub)}</div>
    <div class="big">${liveBig ? figure(big, liveBig) : esc(big)}</div><div class="sub">${esc(foot)}</div></div>`;
}

// A layer that is not installed yet, with what it will hold.
function soonLayer(key, titles) {
  const body = titles.map((title) => chip(title, NOT_YET, UNUSED, `${key} ${title}`, soon)).join('');
  return { state: UNUSED, sub: NOT_YET, body, kind: 'soon' };
}

// The virtual machines ./nol deploy did not create are not drawn here: their number, and
// where to see them.
function otherVms() {
  const count = new Set(all('pve_cpus').map((s) => s.l.name).filter((name) => !(name in CONFIG.vms))).size;
  return count ? `<a class="other" href="/d/${CONFIG.dashboards.vms}">+${count} other VM${count > 1 ? 's' : ''} →</a>` : '';
}

function layer(name, color, { sub = '', state, links, body, kind = '', service = '', more = '' }) {
  return `<section class="layer ${kind} ${service}" style="--c:${color}">
    <header${clickable(name, links)}><div class="title">${dot(state)}${esc(name)}</div>
    <div class="sub">${esc(sub)}</div>${more}</header><div class="body">${body}</div></section>`;
}

// --- The disks ---------------------------------------------------------------

const mirrorsMissing = sum(all('mirror_missing'));

const disks = lab('disk_bytes').map((s) => {
  const given = lab('disk_vm', { disk: s.l.disk })[0]?.l;
  const parts = lab('part_bytes', { disk: s.l.disk }).sort((a, b) => a.l.order - b.l.order);
  // What it looks like in the bay.
  const look = lookOf(s.l.disk);
  return { name: s.l.disk, kind: s.l.kind, used: s.l.used === 'yes', look, model: s.l.model, bytes: s.v, vm: given?.vm, parts };
}).sort((a, b) => natural(a.name, b.name));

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
    (total, v) => total + (v.l.role === 'journal' ? v.v : osds(v.l.vm, disk.kind)?.used || 0), 0);
}

// The health of a disk, from what it records itself: its state, and what it says in
// words. The levels are those of common's files/disk_health.py: 0 is good, 3 is
// failing. A disk that does not say how it is does not look fine.
function diskHealth({ name }) {
  const count = (figure) => lab(`disk_${figure}`, { disk: name })[0]?.v;
  const level = count('health');
  const silent = count('health_read') === 0;
  const several = (n, what) => (n ? `${n} ${what}${n === 1 ? '' : 's'}` : '');
  const life = count('life_used_percent');
  const hours = count('power_on_hours');
  return {
    state: level === 3 ? DOWN : level > 0 || silent ? WARNING : OK,
    says: [
      silent ? 'its health cannot be read' : '',
      level === 3 ? 'it reports that it is failing' : '',
      several(count('unreadable_sectors'), 'unreadable sector'),
      several(count('replaced_sectors'), 'replaced sector'),
      several(count('data_errors'), 'data error'),
      life === undefined ? '' : `${life} % of its expected life used`,
      hours === undefined ? '' : `${(hours / 24 / 365.25).toFixed(1)} years of use`,
    ],
  };
}

// A disk's state: the worst of its health and of what is on it.
function diskState(disk) {
  if (!disk.used) return UNUSED;
  const health = diskHealth(disk).state, held = heldState(disk);
  return health === OK || held === DOWN ? held : health;
}

// The state of what is on a disk: down when a Ceph daemon on it is, a problem when
// its mirror misses a member.
function heldState(disk) {
  if (disk.vm) return osdState(disk.vm, disk.kind);
  const states = disk.parts.filter((p) => p.l.use === 'group').flatMap((part) => lab('vm_disk_bytes', { group: part.l.group })
    .filter((v) => v.l.role !== 'journal').map((v) => osdState(v.l.vm, disk.kind)));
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
    return lab('vm_disk_bytes', { group, role: disk.kind }).flatMap((v) => osdsOf(v.l.vm));
  });
  const seconds = Math.min(...held.filter((h) => h.growth > 0 && h.free >= 0).map((h) => h.free / h.growth));
  if (!(seconds < CONFIG.full_soon)) return '';
  const minutes = Math.ceil(seconds / 60);
  return `full in ${minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`}`;
}

// "alone": nothing is drawn above it, so it says itself who has it.
function diskTile(disk, alone) {
  let fill;
  if (disk.vm) {
    const ceph = osds(disk.vm, disk.kind);
    fill = percent(ceph?.used, ceph?.total);
  } else if (disk.used) {
    fill = percent(sum(disk.parts.map((part) => ({ v: partUsed(disk, part) }))), disk.bytes);
  }
  const empty = !disk.vm ? 'not used' : installed('ceph') ? '?' : 'not used yet';
  // An NVMe drive's sensor has the name of its controller, without the namespace.
  const temperature = all('temperature').find((s) => disk.name.startsWith(`${s.l.chip.replace('nvme_', '')}n`))?.v;
  const rate = one('disk_rate', { device: disk.name });
  const full = fullIn(disk);
  const links = disk.vm ? [inProxmox(disk.vm), ...cephDisks(), ...menus.labHost] : menus.labHost;
  // The virtual machines that have it, whole or through a volume on it.
  const owners = disk.vm ? [disk.vm] : [...new Set(disk.parts.flatMap((p) => lab('vm_disk_bytes', { group: p.l.group }).map((v) => v.l.vm)))];
  const how = disk.vm ? `whole disk → ${disk.vm}` : owners.length && alone
    ? `${disk.parts.map((p) => `${p.l.part} (LVM group ${p.l.group})`).join(', ')} → ${owners.join(', ')}` : '';
  const tip = ` data-tip="${esc([`/dev/${disk.name}`, how, ...diskHealth(disk).says, temperature ? `${Math.round(temperature)} °C` : ''].filter(Boolean).join(' · '))}"`;
  return `<div class="slot ${disk.look}"><div class="box drive"${clickable(disk.name, links)}${tip}>${liquid(fill)}
    <div class="title">${dot(diskState(disk))}${esc(disk.name)}</div>
    <div class="sub">${esc(size(disk.bytes, 1000))}</div>
    ${alone && owners.length ? `<div class="given">→ ${esc(owners.join(', '))}</div>` : ''}
    <div class="sub foot">${full ? `<span class="soon-full">${esc(full)}</span>` : ''}
      <span class="used">${esc(fill === undefined ? empty : `${round(fill)} %`)}</span>
      ${figure(rate === undefined ? '' : perSecond(rate), {
        key: `rate ${disk.name}`, read: () => liveRate('diskio', disk.name, ['read_bytes', 'write_bytes']), text: perSecond,
      })}</div></div>
    <span class="look">${LOOKS[disk.look]}</span></div>`;
}

// What is on the disks of a mirror, drawn above them. Each block says in plain
// words what it is for, and under the pointer what Linux calls it.
function block(label, used, bytes, part, tip, kind = '', grow = 0) {
  return `<div class="segment ${kind}" data-part="${esc(part)}" data-tip="${esc(tip)}"${grow ? ` style="flex-grow:${grow}"` : ''}>
    ${liquid(percent(used, bytes))}<span>${esc(label)}</span></div>`;
}

// The sizes of disks and of what is on them are counted as the disks are sold.
const disksize = (bytes) => size(bytes, 1000);
const usedShare = (used, bytes) => (used === undefined ? '' : `, ${round(percent(used, bytes))} % used`);

function partBlock(disk, part) {
  const { use, mount, fstype, group, part: name } = part.l;
  const used = use === 'filesystem' ? lab('part_used_bytes', { part: name })[0]?.v
    : use === 'group' ? partUsed(disk, part) : undefined;
  const forVms = use === 'group' && lab('vm_disk_bytes', { group }).length;
  const what = use === 'filesystem' ? 'boot' : forVms ? `Ceph ${disk.kind.toUpperCase()}` : group || fstype || 'empty';
  const how = use === 'filesystem' ? `${fstype} · ${mount}` : use === 'group' ? `LVM group ${group}` : fstype || 'empty';
  return block(what, used, part.v, `part ${name}`, `/dev/${name} · ${how} · ${disksize(part.v)}${usedShare(used, part.v)}`,
    use === 'filesystem' ? 'small' : '');
}

// The two disks of a mirror: the mirror across both, what it holds, then what
// each disk has for itself, the first partition the closest to its disk.
function mirrorColumns(name, members, column) {
  const mirror = lab('mirror_bytes', { mirror: name })[0];
  const { group, level } = mirror.l;
  const held = lab('volume_bytes', { group }).map((v) => {
    const used = lab('volume_used_bytes', { group, volume: v.l.volume })[0]?.v;
    const pool = v.l.kind === 'pool';
    const what = pool ? HYPERVISOR : v.l.mount === '/' ? 'Debian' : v.l.mount || v.l.volume;
    const how = pool ? 'LVM thin pool' : v.l.mount ? `mounted on ${v.l.mount}` : 'LVM volume';
    return block(what, used, v.v, `volume ${group}/${v.l.volume}`,
      `/dev/${group}/${v.l.volume} · ${how} · ${disksize(v.v)}${usedShare(used, v.v)}`,
      '', Math.max(1, Math.round(Math.sqrt(v.v / 1e9))));
  });
  const halves = members.flatMap((disk) => disk.parts.filter((p) => p.l.use === 'mirror' && p.l.group === name).map((p) => p.l.part));
  const about = `/dev/${name} · ${halves.join(' + ')} · ${disksize(mirror.v)} · ${halves.length - mirrorsMissing}/${halves.length} active`;
  const own = members.map((disk) => `<div class="parts ${disk.look}">${
    [...disk.parts].reverse().filter((p) => p.l.use !== 'mirror').map((p) => partBlock(disk, p)).join('')}</div>`);
  return `<div class="parts" style="grid-column:${column} / span ${members.length};grid-row:1">
    <div class="parts mirrored"><div class="raid" data-tip="${esc(about)}"${clickable(`layout /dev/${name}`, menus.labHost)}>${
      ''}<div class="name">${dot(mirrorsMissing > 0 ? WARNING : OK)}${esc(level.toUpperCase())}</div>
    <div class="held">${held.join('')}</div></div></div>
    <div class="pair" style="--members:${members.length}">${own.join('')}</div></div>`;
}

// Side by side, up to twelve in a row: the fewer they are, the wider. The disks
// of a mirror come first, next to each other. The others take the whole height.
const BAY = 12;
function diskBay() {
  const mirrorOf = (disk) => disk.parts.find((p) => p.l.use === 'mirror')?.l.group;
  const ordered = [...disks].sort((a, b) => Number(!mirrorOf(a)) - Number(!mirrorOf(b)) || natural(a.name, b.name));
  const rows = [];
  for (let i = 0; i < ordered.length; i += BAY) rows.push(ordered.slice(i, i + BAY));
  return rows.map((row) => {
    const mirrors = [...new Set(row.map(mirrorOf).filter(Boolean))];
    const above = mirrors.map((mirror) => {
      const members = row.filter((d) => mirrorOf(d) === mirror);
      return mirrorColumns(mirror, members, row.indexOf(members[0]) + 1);
    });
    const tiles = row.map((disk, i) => (mirrorOf(disk)
      ? `<div style="grid-column:${i + 1};grid-row:2">${diskTile(disk)}</div>`
      : `<div class="tall" style="grid-column:${i + 1};grid-row:${mirrors.length ? '1 / span 2' : '2'}">${diskTile(disk, true)}</div>`));
    return `<div class="bay" style="--columns:${Math.min(BAY, disks.length)}">${above.join('')}${tiles.join('')}</div>`;
  }).join('');
}

// --- The layers --------------------------------------------------------------

// A disk of a virtual machine: a standing level, with the letter of the kind of
// disk that holds it. Its use, its size and its figures show under the pointer.
function vmDisk(disk) {
  const journal = disk.role === 'journal';
  const written = journal ? journalUsed(disk.vm) : undefined;
  const fill = diskFill(disk);
  const links = [
    { title: disk.path },
    ...(fill === undefined ? [] : [{
      title: journal ? `${size(written)} of ${size(disk.bytes)} · ${round(fill)} % used` : `${round(fill)} % used`,
    }]),
    inProxmox(disk.vm),
    ...(osds(disk.vm, disk.role) || journal ? cephDisks() : []),
  ];
  const medium = mediumOf(disk);
  return `<div class="level vm-disk ${medium || ''}"${clickable(`disk ${disk.vm} ${disk.slot}`, links)}>${liquid(fill)}
    <b>${esc((LOOKS[medium] || disk.role).charAt(0).toUpperCase())}</b></div>`;
}

// What shows when a virtual machine is pointed at: its figures, and each of its
// disks with its use, the disk that holds it, how it is given, its size and level.
function vmCard(vm) {
  const percentText = (v) => (Number.isFinite(v) ? `${round(v)} %` : '?');
  const total = one('memory_total', { instance: vm });
  const used = liveMemory(vm)?.used ?? total - one('memory_free', { instance: vm });
  const cores = one('pve_cpus', { name: vm });
  const rows = [
    ['CPU', cores ? `${cores} vCPU` : '', '', percentText(liveProcessor(vm) ?? one('cpu', { instance: vm }))],
    ['RAM', `${size(used)} of ${size(total)}`, '', percentText(percent(used, total))],
    ...vmDisks(vm).map((disk) => [useOf(disk.role),
      `${LOOKS[mediumOf(disk)] || '?'} · ${disk.volume ? 'vdisk' : 'raw'}`, size(disk.bytes, disk.base), percentText(diskFill(disk))]),
  ];
  return `<b>${esc(vm)}</b><table>${rows.map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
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
    const level = (label, value, read) => `<div class="level">${liquid(
      Number.isFinite(value) ? value : undefined, { key: `${label} level ${name}`, read })}<b>${label}</b></div>`;
    return `<div class="box vm" data-pop="${esc(name)}"${clickable(name, links)}><div class="title">${dot(serverState(name))}${esc(name)}</div>
      <div class="levels">${level('C', cpu, () => liveProcessor(name))}${level('R', memory, () => liveMemory(name)?.percent)}${
        vmDisks(name).map(vmDisk).join('')}</div></div>`;
  });
  const running = Object.keys(CONFIG.vms).filter((name) => one('up', { instance: name }) === 1).length;
  // In a real cloud, these would be machines of their own: here, Proxmox VE stands
  // in for the server room.
  const physical = (name) => [...CONFIG.ceph_vms, CONFIG.roles.compute, CONFIG.roles.controller].includes(name);
  const group = (kind, title, wanted) => {
    const held = Object.keys(CONFIG.vms).map((name, i) => [name, tiles[i]]).filter(([name]) => physical(name) === wanted);
    return held.length ? `<div class="vm-group ${kind}" style="flex:${held.length} 1 0">
      <div class="name">${title}</div><div class="boxes">${held.map(([, tile]) => tile).join('')}</div></div>` : '';
  };
  return { running, body: `<div class="vm-groups">${
    group('physical', '▤ In a real cloud, these would be physical servers', true)}${
    group('virtual', '&nbsp;', false)}</div>` };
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
      return tank(s.l.name, { sub: className(s.l.name).split(' · ').slice(1).join(' · '),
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

// What shows when the nodes are pointed at.
let nodesCard = '';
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
  const state = up === states.length ? (states.some(([, s]) => s === WARNING) ? WARNING : OK) : DOWN;
  const control = CONFIG.kubernetes_control;
  const workers = CONFIG.kubernetes_nodes.length - control;
  const links = [...menus.kubernetes, ...CONFIG.kubernetes_nodes.flatMap((name) => [
    link(`${name} · metrics`, metricsUrl(name, 'kubernetes')),
    logs(`${name} · logs`, `{host="${name}"}`),
  ])];
  const card = `<b>Kubernetes nodes</b><table>${states.map(([name, , value]) =>
    `<tr><td>${esc(name)}</td><td>${esc(value)}</td></tr>`).join('')}</table>`;
  nodesCard = card;
  return {
    state,
    sub: `${up} of ${states.length} nodes`,
    body: `<div class="box chip nodes" data-pop="kubernetes"${clickable('kubernetes nodes', links)}><div class="title">${dot(state)}${workers} workers · ${control} control</div></div>`,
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
  // What Nova counts is reserved for the instances, not consumed by them.
  // Processors are shared, so their number on the compute node is no limit.
  const vcpus = os('nova_vcpus_used');
  const memory = os('nova_memory_used_bytes');
  // Each with the key its links are known by, and more of it under the pointer.
  const chips = [
    ['Processors', 'vCPUs', vcpus === undefined ? '?' : `${vcpus} vCPU`, 'given to instances'],
    ['Memory', 'Memory', memory === undefined ? '?' : size(memory), `of ${size(os('nova_memory_available_bytes'))} given to instances`],
    ['Volumes', 'Volumes', `${os('cinder_volumes') ?? '?'}`],
    ['Floating IPs', 'Floating IPs', os('neutron_floating_ips') === undefined ? '?' : `${os('neutron_floating_ips')} of ${CONFIG.floating_ips}`, 'used'],
    ['Images', 'Images', `${os('glance_images') ?? '?'}`],
  ].map(([key, title, value, more]) => chip(title, value, state, `openstack ${key}`, menus.openstack,
    { tip: more ? `${value} ${more}` : '' }));
  return { state, sub: `${os('nova_running_vms') ?? '?'} instances`, body: chips.join('') };
}

function proxmox() {
  const state = serverState(labHost);
  const storageName = CONFIG.vms_storage;
  // A bar: neutral for what is given on purpose, a warning for what fills up.
  const given = (name, value, share, warns) => `<div class="box given"${clickable(`proxmox ${name}`, menus.proxmox)}>
    <div class="title">${esc(name)}</div><div class="value">${esc(value)}</div>
    <span class="track"><i class="${warns ? severity(share) : ''}" style="width:${Math.min(100, share || 0)}%"></i></span></div>`;
  const cpus = sum(all('pve_cpus'));
  const threads = one('cores');
  const memory = sum(all('pve_memory'));
  const total = one('memory_total', { instance: labHost });
  const taken = one('storage_used', { storage: storageName });
  const room = one('storage_total', { storage: storageName });
  const port = lab('nic_up', { bridge: CONFIG.lan_bridge }).map((s) => s.l.nic).join(', ') || '?';
  const network = `<div class="box given"${clickable('proxmox Network', menus.proxmox)}>
    <div class="value bridge" data-part="bridge ${esc(CONFIG.lan_bridge)}">${esc(`${CONFIG.lan_bridge} → ${port}`)}</div><div class="value bridge" data-part="bridge ${esc(CONFIG.internal_bridge)}">${esc(`${CONFIG.internal_bridge} · internal ${CONFIG.internal_network}`)}</div></div>`;
  return { state, sub: 'the hypervisor', body: [
    given('vCPU given', `${cpus} on ${threads ?? '?'} threads`, percent(cpus, threads)),
    given('RAM given', `${size(memory)} of ${size(total)}`, percent(memory, total)),
    given('VM disks', `${size(taken)} of ${size(room)} used`, percent(taken, room), true),
    network,
  ].join('') };
}

// Single sign-on: who may enter the other services.
function identity() {
  const up = one('keycloak') === 1;
  const count = (query) => Math.round(one(query) ?? 0);
  const failed = count('login_failures');
  // Many failures at once: a password tried again and again, or a service badly set.
  const now = count('login_failures_now');
  const state = !up ? DOWN : now > CONFIG.failed_logins_warning ? WARNING : OK;
  const why = !up ? 'Keycloak does not answer' : state === WARNING ? `${now} failed logins in 5 minutes` : '';
  const value = up ? `${count('logins')} login${count('logins') === 1 ? '' : 's'} · ${failed} failed` : 'does not answer';
  const body = chip('Keycloak', value, state, 'keycloak', menus.keycloak, { tip: why, note: up ? 'last 24 h' : '' });
  return { state, sub: 'single sign-on', body };
}

// The updates that wait for you. That some do is normal: no dot, until one has waited
// for too long, or a server cannot tell any more.
function updates() {
  const servers = (n) => `${n} server${n === 1 ? '' : 's'}`;
  const listed = one('updates_listed');
  const packages = one('updates') ?? 0, security = one('updates_security') ?? 0;
  const restart = one('updates_restart') ?? 0, blind = one('updates_blind') ?? 0;
  const days = Math.floor((one('updates_wait') ?? 0) / 86400);
  const value = !listed ? '?' : packages ? `${packages} to install` : 'none';
  const late = days >= CONFIG.updates_late_days;
  return chip('Updates', value, late || blind ? WARNING : undefined, 'updates', menus.updates, {
    tip: [
      security ? `${security} for security` : '',
      days ? `the oldest has waited ${days} day${days === 1 ? '' : 's'}` : '',
      blind ? `${servers(blind)} cannot look for updates` : '',
    ].filter(Boolean).join(' · '),
    note: restart ? `${servers(restart)} to restart` : '',
  });
}

function monitoring() {
  // The servers: the virtual machines, and the lab host.
  const known = (one('sources_read') ?? 0) + Object.keys(CONFIG.vms).length + 1;
  const up = one('sources_up') ?? 0;
  const hosts = one('log_hosts');
  const wrong = problems(root);
  const broken = wrong.some((p) => !p.warning);
  const errors = one('log_errors') ?? 0;
  const down = one('monitoring_state') ?? DOWN;
  const probes = all('probes');
  return `<aside style="--c:#8593a8"><div class="title">${dot(down ? WARNING : OK)}Monitoring</div>
    ${chip('Prometheus', `${up} of ${known} sources`, up >= known ? OK : WARNING, 'prometheus', menus.prometheus)}
    ${chip('Loki', hosts === undefined ? 'no logs' : `${hosts} hosts`, hosts === undefined ? DOWN : OK, 'loki', menus.loki)}
    ${chip('Grafana', 'you are here', OK, 'grafana', menus.grafana)}
    ${chip('Pages and APIs', `${probes.filter((s) => s.v === 1).length} of ${probes.length} answer`,
      probes.length && probes.every((s) => s.v === 1) ? OK : WARNING, 'endpoints', menus.endpoints)}
    ${updates()}
    ${chip('Problems', wrong.length || 'none', broken ? DOWN : wrong.length ? WARNING : OK, 'problems', menus.problems)}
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
    return `<div class="card s${state}" data-part="nic ${esc(card.l.nic)}">${dot(state)}<b>${esc(card.l.nic)}</b>
      <span>${esc(card.l.kind === 'wifi' ? 'Wi-Fi' : card.l.driver)}</span><span>${esc(status)}</span>
      <span class="rate">${used ? figure(rates(one('net_in', { device: card.l.nic }) ?? 0, one('net_out', { device: card.l.nic }) ?? 0),
        { key: `net ${card.l.nic}`, read, text: (v) => rates(...v) }) : ''}</span></div>`;
  });
  return `<div class="box network"${clickable('network', menus.labHost)}><div class="title">Network</div>${rows.join('')}</div>`;
}

// One gauge for each thread of the processor, in two rows.
function processor(state) {
  const threads = all('threads').sort((a, b) => a.l.cpu - b.l.cpu);
  const cpu = threads.length ? sum(threads) / threads.length : one('cpu', { instance: labHost });
  const gauges = threads.map((s) => {
    const tip = (value) => `Thread ${s.l.cpu} · ${round(value)} %`;
    return `<div class="thread" data-tip="${esc(tip(s.v))}">${liquid(s.v, {
      key: `thread ${s.l.cpu}`, read: () => liveProcessor(labHost, `cpu${s.l.cpu}`), tip,
    })}<b>${esc(s.l.cpu)}</b></div>`;
  }).join('');
  return `<div class="box processor"${clickable('processor', menus.labHost)}>
    <div class="title">${dot(state)}${esc(processorName())}<b class="total">${figure(`${round(cpu)} %`,
      { key: 'processor', read: () => liveProcessor(labHost), text: (v) => `${round(v)} %` })}</b></div>
    <div class="threads" style="--columns:${Math.ceil(threads.length / 2)}">${gauges}</div></div>`;
}

// The modules drawn over the memory, each with the name the board gives its slot.
function modules() {
  const found = lab('memory_module_bytes').sort((a, b) => natural(a.l.slot, b.l.slot));
  const short = found.map((m) => m.l.slot.replace(/^(SO)?DIMM[\s_-]*/i, ''));
  // Some boards name the slots alike on each channel: the whole name then.
  const distinct = new Set(short).size === short.length && short.every(Boolean);
  return `<div class="modules">${found.map((m, i) => `<div class="module" data-tip="${esc(
    [m.l.slot, size(m.v), `${m.l.type} ${m.l.speed}`.trim(), m.l.model].filter(Boolean).join(' · '))}"><span>${esc(distinct ? short[i] : m.l.slot)}</span></div>`).join('')}</div>`;
}

const processorName = () => lab('cpu_info')[0]?.l.model?.replace(/ \d+-Core Processor/, '') || 'Processor';

function hardware() {
  const total = one('memory_total', { instance: labHost });
  const used = total - one('memory_free', { instance: labHost });
  const state = serverState(labHost);
  return `${diskBay()}<div class="line">
    ${processor(state)}
    ${tank(`${size(total)} RAM`, {
      big: size(used), fill: percent(used, total), state, key: 'memory', links: menus.labHost, kind: 'wide memory', extra: modules(),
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
plan.innerHTML = `<div class="legend"><button type="button" class="switch" role="switch" data-switch><i></i><span>Highlight dependencies on hover:</span><b></b></button>
    <span class="pin">Click to pin/unpin the highlight</span>
    <span class="manage">Hover to see available details, right-click to manage</span></div>
  <div class="stack"><div class="layers">
    <div class="services">
    ${layer('Ceph storage', '#d0606a', { ...ceph(), links: menus.ceph, service: 'ceph' })}
    ${layer('OpenStack', '#7c3aed', { ...openstack(), links: menus.openstack, service: 'openstack' })}
    ${layer('Kubernetes', '#326ce5', { links: menus.kubernetes, ...kubernetes(), service: 'kubernetes' })}
    ${layer('Identity', '#2f9e8f', { links: menus.keycloak, ...identity(), service: 'identity' })}
    </div>
    ${layer('Virtual machines', '#8593a8', {
      sub: `${vms.running} of ${Object.keys(CONFIG.vms).length} running`, body: vms.body, more: otherVms(),
      state: vms.running === Object.keys(CONFIG.vms).length ? OK : DOWN, links: menus.vms,
    })}
    ${layer(HYPERVISOR, '#d97706', { ...proxmox(), links: menus.proxmox })}
  </div>${monitoring()}</div>
  ${layer('Lab host', '#9aa0aa', {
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

const fit = fitter(root, () => root.querySelector('.menu'));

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
      : `<p>${esc(l.title)}</p>`) + (l.about ? `<p class="about">${esc(l.about)}</p>` : ''))
    .join('')}`;
  const box = root.getBoundingClientRect();
  const place = target.getBoundingClientRect();
  // Just under the pointer's corner; from the keyboard, on the object.
  const at = root.at || { x: place.left - box.left + 16, y: place.top - box.top + Math.min(place.height, 44) + 8 };
  menu.style.left = `${Math.max(0, Math.min(at.x - 8, box.width - menu.offsetWidth - 4))}px`;
  menu.style.top = `${at.y - 8}px`;
  fit();
}

// It closes by itself half a second after the pointer has left it.
function stay(inside) {
  if (inside || !root.dataset.open) {
    clearTimeout(root.closing);
    root.closing = undefined;
  } else if (!root.closing) {
    root.closing = setTimeout(() => { root.closing = undefined; show(''); }, 500);
  }
}

// A click keeps the links lit, wherever the pointer goes. Another one, on anything
// that is lit, releases them. The menu is on the right button.
root.onclick = (event) => {
  if (event.target.closest('.menu')) return;
  show('');
  if (event.target.closest('[data-switch]')) {
    delete root.dataset.pinned;
    window.localStorage.setItem('lab.links', linksShown() ? 'off' : 'on');
    spot('');
    return;
  }
  if (!linksShown()) return;
  const object = event.target.closest(LINKED);
  const key = object?.dataset.part || object?.dataset.menu;
  if (!root.dataset.pinned) {
    if (key) root.dataset.pinned = key;
  } else if (event.target.closest('.lit')) {
    delete root.dataset.pinned;
  }
  spot(key);
};
root.oncontextmenu = (event) => {
  if (event.target.closest('.menu')) return;
  const target = event.target.closest('[data-menu]');
  if (!target) return show('');
  event.preventDefault();
  const box = root.getBoundingClientRect();
  // From the keyboard, there is no pointer.
  root.at = event.clientX || event.clientY ? { x: event.clientX - box.left, y: event.clientY - box.top } : undefined;
  stay(true);
  show(target.dataset.menu);
  hint(root.pointed);
};
root.onmousemove = (event) => stay(!!event.target.closest('.menu'));
root.onkeydown = (event) => {
  if (event.key === 'Enter' && event.target.dataset.menu) {
    root.at = undefined;
    show(event.target.dataset.menu);
  }
};
// A click outside of the panel, or Escape, closes it too. One listener each,
// whatever the number of times this script runs.
document.removeEventListener('pointerdown', root.outside);
document.removeEventListener('keydown', root.escape);
root.outside = (event) => { if (root.isConnected && !root.contains(event.target)) show(''); };
root.escape = (event) => { if (root.isConnected && event.key === 'Escape') show(''); };
document.addEventListener('pointerdown', root.outside);
document.addEventListener('keydown', root.escape);
if (root.dataset.open) show(root.dataset.open);

// --- What is linked to what --------------------------------------------------

// What can be pointed at to see its links.
const LINKED = '.vm-disk, .drive, .segment[data-part], .raid[data-menu="layout /dev/md0"], .box.vm, .tank.pool, .chip[data-menu^="kubernetes "], .nodes, .chip[data-menu^="openstack "], .box.given, .chip[data-menu="keycloak"], .bridge[data-part], .card[data-part], aside .chip';

// The disks of the lab host that hold a disk of a virtual machine.
function holders(disk) {
  if (!disk.volume) return disks.filter((d) => `/dev/${d.name}` === disk.path);
  const mirror = lab('mirror_bytes', { group: disk.group })[0]?.l.mirror;
  return disks.filter((d) => d.parts.some((p) => p.l.group === (mirror || disk.group)));
}

const OPENSTACK_CHIPS = ['Processors', 'Memory', 'Volumes', 'Floating IPs', 'Images'].map((t) => `openstack ${t}`);

// What the active alerts are about, and only that: the keys of the menus, and the
// parts of the lab host's disks. The label "block" of a rule names one, when the
// others do not say enough. What the plan does not draw does not light up.
function troubled() {
  const keys = new Set(['problems']);
  const parts = new Set();
  const { dashboards } = CONFIG;
  const about = (l) => {
    const place = (l.where || '').split(',')[0];
    if (place in CONFIG.vms) return [place, ...vmDisks(place).map((disk) => `disk ${place} ${disk.slot}`)];
    if (disks.some((d) => d.name === l.disk)) return [l.disk];
    if (lab('mirror_bytes', { mirror: l.device }).length) return [`layout /dev/${l.device}`];
    if (place === labHost && l.mountpoint) {
      const volume = lab('volume_bytes', { mount: l.mountpoint })[0]?.l;
      const part = lab('part_bytes', { mount: l.mountpoint })[0]?.l;
      if (volume) parts.add(`volume ${volume.group}/${volume.volume}`);
      else if (part) parts.add(`part ${part.part}`);
      const mirror = volume && lab('mirror_bytes', { group: volume.group })[0]?.l.mirror;
      return mirror ? [`layout /dev/${mirror}`] : [];
    }
    if (CONFIG.kubernetes_nodes.includes(place)) return ['kubernetes nodes'];
    if (l.block) return [l.block];
    if (place === labHost) return ['processor', 'memory'];
    if (place === 'Ceph') return Object.keys(CONFIG.classes).filter((name) => !l.name || name === l.name).map((name) => `pool ${name}`);
    if ([dashboards.kubernetes_cluster, dashboards.kubernetes_workloads].includes(l.dashboard)) return ['kubernetes nodes'];
    if ([dashboards.openstack, dashboards.openstack_services].includes(l.dashboard) || l.hostname) {
      const given = { VCPU: 'openstack Processors', MEMORY_MB: 'openstack Memory' }[l.resourcetype];
      return given ? [given] : OPENSTACK_CHIPS;
    }
    if (l.dashboard === dashboards.keycloak) return ['keycloak'];
    if (l.dashboard === dashboards.endpoints) return ['endpoints'];
    return [place.toLowerCase()];
  };
  all('alerts').forEach((s) => about(s.l).forEach((key) => keys.add(key)));
  return { keys, parts };
}

// The elements linked to one: the keys of their menus, and the parts of the
// lab host's disks. From a disk of the lab host or a partition, only what is on
// it lights up, not the other side of its mirror.
function linked(key) {
  if (key === 'problems') return troubled();
  const vdisks = Object.keys(CONFIG.vms).flatMap((vm) => vmDisks(vm).map((disk) => ({
    ...disk, vm, key: `disk ${vm} ${disk.slot}`, on: holders(disk).map((d) => d.name),
    mirror: lab('mirror_bytes', { group: disk.group })[0]?.l.mirror,
  })));
  // A journal serves the daemons of the hard disks.
  const serves = (disk, pool) => CONFIG.ceph_vms.includes(disk.vm)
    && (disk.role === CONFIG.classes[pool]?.disks || (disk.role === 'journal' && CONFIG.classes[pool]?.disks === 'hdd'));
  const [kind, name] = key.split(' ');
  // What is pointed at: a disk of the lab host, a partition, a volume on the
  // mirror, or the mirror itself.
  const part = kind === 'part' ? lab('part_bytes', { part: name })[0]?.l : undefined;
  const [group, volume] = kind === 'volume' ? name.split('/') : [];
  const pool = volume && lab('volume_bytes', { group, volume })[0]?.l.kind === 'pool';
  const mirror = key === 'layout /dev/md0' ? 'md0'
    : part?.use === 'mirror' ? part.group
      : group ? lab('mirror_bytes', { group })[0]?.l.mirror : undefined;
  const onDisk = part?.disk || (kind === 'whole' ? name : disks.find((d) => d.name === key)?.name);
  const { compute, controller, identity: signIn, monitoring: watcher } = CONFIG.roles;
  const node = kind === 'kubernetes' ? compute : key;
  // What a part of OpenStack rests on: a virtual machine, or pools of Ceph.
  // Volumes may be of any class; images are in the default one.
  const title = kind === 'openstack' ? key.slice('openstack '.length) : undefined;
  const hypervisor = kind === 'proxmox' ? key.slice('proxmox '.length) : undefined;
  const watching = { prometheus: [watcher], loki: [watcher], grafana: [watcher], endpoints: [watcher],
    errors: [watcher], keycloak: [signIn] }[key];
  const rests = watching || { Processors: [compute], Memory: [compute], 'Floating IPs': [controller] }[title] || [];
  const stored = title === 'Volumes' ? Object.keys(CONFIG.classes) : title === 'Images' ? [CONFIG.default_class] : [];
  const mine = vdisks.filter((disk) => disk.key === key || disk.vm === node || (kind === 'pool' && serves(disk, name))
    || rests.includes(disk.vm) || stored.some((p) => serves(disk, p)) || (hypervisor === 'VM disks' && !!disk.volume)
    || (part ? part.use !== 'filesystem' && disk.on.includes(part.disk) && (disk.group === part.group || disk.mirror === part.group)
      : onDisk ? disk.on.includes(onDisk)
        : (pool && disk.group === group) || key === `layout /dev/${disk.mirror}`));

  const keys = new Set([key]);
  const parts = new Set(['part', 'volume', 'whole', 'bridge', 'nic'].includes(kind) ? [key] : []);
  // A bridge and the cards under it; the virtual machines are all on the internal one.
  const cardsOf = (bridge) => lab('nic_up', { bridge }).map((s) => s.l.nic);
  if (kind === 'bridge') {
    keys.add('proxmox Network');
    // A bridge with no card has nothing on the lab host.
    if (cardsOf(name).length) keys.add('network');
    cardsOf(name).forEach((nic) => parts.add(`nic ${nic}`));
    if (name === CONFIG.internal_bridge) Object.keys(CONFIG.vms).forEach((vm) => keys.add(vm));
  }
  if (kind === 'nic') {
    keys.add('network');
    const bridge = lab('nic_up', { nic: name })[0]?.l.bridge;
    if (bridge) {
      keys.add('proxmox Network');
      parts.add(`bridge ${bridge}`);
    }
  }
  // A disk, and those of its partitions that pass the test.
  const light = (diskName, test) => {
    keys.add(diskName).add(`layout /dev/${diskName}`);
    const disk = disks.find((d) => d.name === diskName);
    if (disk.vm) parts.add(`whole ${diskName}`);
    disk.parts.filter(test).forEach((p) => parts.add(`part ${p.l.part}`));
  };
  const volumes = (mirrorName) => {
    keys.add(`layout /dev/${mirrorName}`);
    const held = lab('mirror_bytes', { mirror: mirrorName })[0]?.l.group;
    return lab('volume_bytes', { group: held }).map((v) => ({ ...v.l, id: `volume ${held}/${v.l.volume}` }));
  };

  if (part) light(part.disk, (p) => p.l.part === part.part);
  else if (onDisk) light(onDisk, () => true);
  // What is on the mirror, seen from below.
  const above = mirror || disks.find((d) => d.name === onDisk)?.parts
    .find((p) => p.l.use === 'mirror' && (!part || p.l.part === part.part))?.l.group;
  if (above && kind !== 'volume') volumes(above).forEach((v) => parts.add(v.id));
  if (above) keys.add(`layout /dev/${above}`);
  // The mirror and its volumes rest on both of its sides.
  if (mirror && !onDisk) disks.filter((d) => d.parts.some((p) => p.l.group === mirror))
    .forEach((d) => light(d.name, (p) => p.l.group === mirror));

  for (const disk of mine) {
    keys.add(disk.key).add(disk.vm);
    (onDisk ? [onDisk] : disk.on).forEach((d) => light(d, (p) => p.l.group === (disk.mirror || disk.group)));
    if (disk.mirror) volumes(disk.mirror).filter((v) => v.kind === 'pool').forEach((v) => parts.add(v.id));
  }
  // The pools the data goes to, and what OpenStack keeps in them.
  const pools = kind === 'openstack' ? stored : kind === 'pool' ? [name] : kind === 'kubernetes' ? []
    : Object.keys(CONFIG.classes).filter((p) => mine.some((disk) => serves(disk, p)));
  pools.forEach((p) => keys.add(`pool ${p}`));
  if (pools.length && kind !== 'openstack') keys.add('openstack Volumes');
  if (pools.includes(CONFIG.default_class) && kind !== 'openstack') keys.add('openstack Images');
  rests.forEach((vm) => keys.add(vm));
  // What is given to the virtual machines, and what of the lab host it comes from.
  const taken = { 'vCPU given': 'processor', 'RAM given': 'memory', Network: 'network' }[hypervisor];
  if (hypervisor === 'Network') {
    [CONFIG.lan_bridge, CONFIG.internal_bridge].forEach((bridge) => {
      parts.add(`bridge ${bridge}`);
      cardsOf(bridge).forEach((nic) => parts.add(`nic ${nic}`));
    });
  }
  if (taken) [taken, ...Object.keys(CONFIG.vms)].forEach((k) => keys.add(k));
  // The instances that take these processors and this memory.
  if (rests.includes(compute)) keys.add('kubernetes nodes');
  // What runs in a virtual machine.
  const inside = {
    [compute]: [...OPENSTACK_CHIPS, 'kubernetes nodes'], [controller]: OPENSTACK_CHIPS, [signIn]: ['keycloak'],
    [watcher]: ['prometheus', 'loki', 'grafana', 'endpoints', 'errors'],
  };
  (inside[key] || []).forEach((k) => keys.add(k));
  return { keys, parts };
}

// Whether they light up is a choice of this browser.
const linksShown = () => window.localStorage.getItem('lab.links') !== 'off';

function spot(wanted) {
  const key = linksShown() ? root.dataset.pinned || wanted : '';
  const button = root.querySelector('[data-switch]');
  if (button) {
    button.setAttribute('aria-checked', String(linksShown()));
    button.querySelector('b').textContent = linksShown() ? 'enabled' : 'disabled';
  }
  root.dataset.focus = key || '';
  const { keys, parts } = key ? linked(key) : { keys: new Set(), parts: new Set() };
  root.classList.toggle('focused', !!key);
  for (const element of root.querySelectorAll('.plan [data-part]')) element.classList.toggle('lit', parts.has(element.dataset.part));
  for (const element of root.querySelectorAll('.plan [data-menu]')) {
    const lit = keys.has(element.dataset.menu);
    element.classList.toggle('lit', lit);
    if (element.classList.contains('drive')) element.parentElement.classList.toggle('lit', lit);
  }
}

// --- What shows under the pointer ----------------------------------------------

function hint(target) {
  const tip = root.querySelector('.tip');
  root.pointed = target;
  const card = target?.dataset.pop;
  // The menu of a virtual machine takes the place of its card.
  tip.hidden = !target || (!!card && root.dataset.open === target.dataset.menu);
  if (tip.hidden) return;
  if (card) tip.innerHTML = card === 'kubernetes' ? nodesCard : vmCard(card);
  else tip.textContent = target.dataset.tip;
  const box = root.getBoundingClientRect();
  const place = target.getBoundingClientRect();
  const left = place.left - box.left + (place.width - tip.offsetWidth) / 2;
  tip.style.left = `${Math.max(0, Math.min(left, box.width - tip.offsetWidth - 4))}px`;
  // A card is large: under its box. A short text: above.
  tip.style.top = `${card ? place.bottom - box.top + 6 : place.top - box.top - tip.offsetHeight - 6}px`;
}
// Not at once when leaving: the pointer crosses the gaps between two objects.
const point = (key) => {
  clearTimeout(root.leaving);
  if (key) spot(key);
  else root.leaving = setTimeout(() => spot(''), 150);
};
root.onmouseover = (event) => {
  hint(event.target.closest('[data-tip], [data-pop]'));
  const object = event.target.closest(LINKED);
  point(object?.dataset.part || object?.dataset.menu);
};
root.onmouseleave = () => { hint(); point(); stay(false); };
// The redraw has just taken the marks away.
spot(root.dataset.focus);

fit.watch();

explain(root, () => {
  menus.problems = problemsMenu();
  if (root.dataset.open === 'problems') show('problems');
});
