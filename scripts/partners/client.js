'use strict';
const $ = (s) => document.querySelector(s);
if (location.hash) {
  sessionStorage.setItem('access', location.hash.slice(1));
  history.replaceState(null, '', '/');
}
const labels = {
  all: 'All partners',
  review: 'Ready',
  research: 'Research',
  hold: 'On hold',
  approved: 'Approved',
  rejected: 'Rejected',
  suppressed: 'Opted out',
};
const tabs = ['Draft', 'Evidence', 'Embed', 'History'];
const escapeText = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const esc = escapeText;
const date = (x) =>
  x
    ? new Date(x).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Never';
const link = (url, title) =>
  /^https:\/\//.test(url)
    ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(url) + '">' + esc(title) + ' ↗</a>'
    : '';
const badge = (x) => '<span class="badge ' + x.status + '">' + labels[x.status] + '</span>';
const button = (id, text, cls = '', disabled = false) =>
  '<button type="button" data-action="' +
  id +
  '" class="' +
  cls +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  text +
  '</button>';
let records = [],
  selected,
  tab = 'Draft',
  dirty = false,
  imageUrl;
function notify(msg, error = false) {
  $('#notice').textContent = msg;
  $('#notice').className = error ? 'error' : '';
}
async function api(path, body) {
  const headers = { Authorization: 'Bearer ' + sessionStorage.getItem('access') };
  if (body) headers['Content-Type'] = 'application/json';
  const result = await fetch(path, {
    headers,
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!result.ok) throw Error((await result.json()).error);
  return path.startsWith('/cards/') ? result.blob() : result.json();
}
function rank(x) {
  return (
    ['review', 'research', 'hold', 'approved', 'rejected', 'suppressed'].indexOf(x.status) * 100 +
    x.blockers.length * 4 +
    (x.routes.length ? 0 : 30) +
    (x.exact ? 0 : 2) +
    (x.active ? 0 : 1)
  );
}
function confirmAction(title, text, ok, action) {
  const dialog = $('#confirm');
  $('#confirm h2').textContent = title;
  $('#confirm p').textContent = text;
  $('#yes').textContent = ok;
  $('#yes').onclick = () => {
    dialog.close();
    action();
  };
  $('#cancel').onclick = () => dialog.close();
  dialog.showModal();
}
function guard(fn) {
  if (dirty)
    confirmAction('Discard edits?', 'Your unsaved edits will be lost.', 'Discard', () => {
      dirty = false;
      fn();
    });
  else fn();
}
async function load() {
  records = (await api('/partners')).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const state = $('#state').value;
  $('#state').innerHTML =
    '<option value="">All states</option>' +
    [...new Set(records.map((x) => x.state))]
      .sort()
      .map((v) => '<option>' + esc(v) + '</option>')
      .join('');
  $('#state').value = state;
  const cards = records.flatMap((x) => x.routes);
  $('#stamp').textContent =
    cards.filter((r) => r.check?.live).length +
    ' of ' +
    cards.length +
    ' cards live at last check · ' +
    date(
      cards
        .map((r) => r.check?.checked)
        .filter(Boolean)
        .sort()
        .at(-1),
    );
  render();
  if (!$('#reviews').hidden) renderReviews();
}
function render() {
  const state = $('#state').value,
    status = $('#status').value,
    q = $('#search').value.toLowerCase().trim();
  const pool = records.filter(
    (x) =>
      (!state || x.state === state) &&
      [x.name, x.tag, x.recipient, ...x.routes.map((r) => r.river + ' ' + r.reach)]
        .join(' ')
        .toLowerCase()
        .includes(q),
  );
  const rows = pool.filter((x) => status === 'all' || x.status === status);
  $('#metrics').innerHTML = ['all', 'review', 'research', 'hold', 'approved']
    .map(
      (k) =>
        '<button class="metric ' +
        (status === k ? 'on' : '') +
        '" data-filter="' +
        k +
        '"><b>' +
        pool.filter((x) => k === 'all' || x.status === k).length +
        '</b>' +
        labels[k] +
        '</button>',
    )
    .join('');
  if (!rows.some((x) => x.tag === selected)) selected = rows[0]?.tag;
  $('#queue').innerHTML =
    rows
      .map(
        (x) =>
          '<button class="org ' +
          (x.tag === selected ? 'on' : '') +
          '" data-org="' +
          esc(x.tag) +
          '">' +
          esc(x.name) +
          '<span class="itemline"><small>' +
          esc(x.state) +
          ' · ' +
          (x.directory ? 'Directory' : x.routes.length + ' trip' + (x.routes.length === 1 ? '' : 's')) +
          '</small>' +
          badge(x) +
          '</span></button>',
      )
      .join('') || '<p class="empty">No matches</p>';
  detail(rows.find((x) => x.tag === selected));
}
function field(x, k, title, rows = 0) {
  const v = esc(x[k]);
  return (
    '<label>' +
    title +
    (rows
      ? '<textarea name="' + k + '" rows="' + rows + '">' + v + '</textarea>'
      : '<input name="' + k + '" value="' + v + '">') +
    '</label>'
  );
}
const check = (key, title, on) =>
  '<label class="check"><input type="checkbox" name="' +
  key +
  '" ' +
  (on ? 'checked' : '') +
  '>' +
  title +
  '</label>';
function detail(x) {
  const el = $('#focus');
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  if (!x) {
    el.innerHTML = '<p>Choose another filter to find a partner.</p>';
    return;
  }
  const r = x.routes.find((v) => v.slug === x.selected),
    c = r?.check,
    lock = x.status === 'suppressed';
  const choice =
    x.routes.length > 1
      ? '<select aria-label="Select trip" id="trip">' +
        x.routes
          .map(
            (v) =>
              '<option value="' +
              esc(v.slug) +
              '" ' +
              (v === r ? 'selected' : '') +
              '>' +
              esc(v.reach) +
              '</option>',
          )
          .join('') +
        '</select>'
      : '';
  const header =
    '<div class="bar"><h2>' +
    esc(x.name) +
    '</h2>' +
    badge(x) +
    '</div><div class="sub">' +
    esc(x.state) +
    ' · ' +
    esc(x.season || 'Season unconfirmed') +
    ' · ' +
    link(x.url, 'Website') +
    '</div>' +
    (r
      ? '<div class="trip"><div class="label">' +
        esc(r.river) +
        '</div>' +
        (choice || '<strong>' + esc(r.reach) + '</strong>') +
        '<div class="sub">' +
        esc(r.station) +
        ' · ' +
        esc(r.kind) +
        ' gauge &nbsp; ' +
        link(r.page, 'Route') +
        '</div></div>'
      : '') +
    '<div class="tabs">' +
    tabs.map((k) => button(k, k, k === tab ? 'on' : '')).join('') +
    '</div>';
  const reasons = x.blockers.length
    ? '<div class="panel caution"><b>Before approval</b><ul>' +
      x.blockers.map((z) => '<li>' + esc(z) + '</li>').join('') +
      '</ul></div>'
    : '';
  const preview = r
    ? '<div class="preview"><div class="bar"><strong>Card preview</strong><span class="badge ' +
      (c?.live ? 'live' : 'warn') +
      '">' +
      esc(c?.live ? c.score + ' / 100' : 'Check card') +
      '</span></div><small>' +
      esc(c?.label) +
      ' · ' +
      date(c?.checked) +
      '</small>' +
      (c?.image
        ? '<img alt="Saved mobile preview of ' + esc(r.reach) + '" id="capture">'
        : '<p>' + esc(c?.reason) + '</p>') +
      link(r.preview, 'Open live preview') +
      '<p class="help">Preview visits are excluded from partner referrals.</p></div>'
    : '';
  const save = button('save', 'Save changes', 'primary', lock);
  let body = '';
  if (tab === 'Evidence') {
    body =
      (r
        ? '<h3>Service and route</h3><p>' +
          esc(r.service) +
          '</p><div class="links">' +
          link(r.source, 'Service page') +
          [...r.sources, ...(x.references ?? [])].map((u, i) => link(u, 'Source ' + (i + 2))).join('') +
          '</div><p class="help">Catalog review ' +
          esc(r.reviewed) +
          ' · Gauge observed ' +
          date(c?.observed) +
          '</p>'
        : '') +
      (x.findings
        ? '<div class="panel"><b>Public page check · ' +
          date(x.findings.checked) +
          '</b><p>' +
          (x.findings.manual
            ? 'Recheck the source manually.'
            : esc(
                [x.findings.platform, ...x.findings.emails, x.findings.season].filter(Boolean).join(' · '),
              )) +
          '</p><small>Confirm any suggested address on the service page before using it.</small></div>'
        : '') +
      field(x, 'recipient', 'Published business email') +
      '<p class="help">Use a published address for this business unless it is marked inactive. No inbox test is needed.</p>' +
      field(x, 'contact', 'Contact source URL') +
      field(x, 'season', 'Season and outreach timing') +
      field(x, 'platform', 'Website platform') +
      field(x, 'notes', 'Research and discrepancies', 5) +
      field(x, 'next', 'Next action or follow-up date') +
      check('exact', 'Named landings, approximate mileage and timing checked', x.exact) +
      check('active', 'Organization is still operating', x.active) +
      check('reviewed', 'I checked the source and contact history today', false) +
      '<div class="actions">' +
      save +
      '</div>';
  } else if (tab === 'History') {
    const l = x.legacy;
    body =
      (l
        ? '<h3>Imported contact log</h3><p>' +
          l.sends +
          ' confirmed sends · Last reply ' +
          esc(l.reply) +
          '</p><p>' +
          esc(l.channel) +
          '</p><p>' +
          esc(l.context) +
          '</p><p>' +
          esc(l.next) +
          '</p>' +
          l.log
            .map(
              (v) =>
                '<details><summary>' + esc(v.slice(0, 65)) + '…</summary><pre>' + esc(v) + '</pre></details>',
            )
            .join('')
        : '<p>No prior entry in the imported contact log.</p>') +
      '<h3>Review history</h3><div id="events"></div>';
  } else if (tab === 'Embed') {
    body = r
      ? '<h3>Install the card</h3><p>Partner tag <b>' +
        esc(x.tag) +
        '</b></p><p>' +
        esc(
          {
            WordPress: 'Paste the code in a Custom HTML block in WordPress.',
            Squarespace: 'Use an Embed block in Squarespace.',
            Wix: 'Use the Embed HTML element in Wix.',
          }[x.platform] || 'Paste the code in a custom HTML or embed block.',
        ) +
        ' Allow full width. If scripts are disabled, check the iframe height on mobile.</p><textarea readonly id="snippet" aria-label="Embed code" rows="13">' +
        esc(r.snippet) +
        '</textarea><div class="actions">' +
        button('copy', 'Copy embed code', 'primary') +
        '</div><p class="help">The public code includes the partner tag. Use the live preview for testing.</p>'
      : '<p>No matched scorecard.</p>';
  } else {
    body =
      reasons +
      (r ? button('inspect', 'Route qualification · ' + esc(r.qualification.state)) : '') +
      (x.notes ? '<p>' + esc(x.notes) + '</p>' : '') +
      (x.next ? '<p class="help"><b>Next</b> ' + esc(x.next) + '</p>' : '') +
      (r
        ? '<div class="panel"><b>To</b> &nbsp; ' +
          esc(x.recipient || 'No verified address') +
          ' &nbsp; ' +
          link(x.contact, 'Source') +
          '</div>' +
          field(x, 'subject', 'Subject') +
          field(x, 'body', 'Introduction', 12) +
          '<p class="help">Use the conditions-only link on its own line. Save, then run <code>node scripts/partners/email.mjs</code> from the repository to export review drafts with linked card images. Check the dated image and live preview before approval.</p>' +
          '<div class="actions">' +
          save +
          button('approve', 'Approve draft', '', x.status !== 'review') +
          '</div>'
        : '<p>No matched route yet. Verify the service and access points before drafting.</p>') +
      '<p class="help">Approval records this exact version only. No email will be sent.</p>';
  }
  el.innerHTML =
    header +
    '<div class="split"><div>' +
    body +
    '</div>' +
    preview +
    '</div>' +
    (lock
      ? '<p>Do not contact. This record is locked.</p>'
      : '<details><summary>Manage review status</summary><div class="actions">' +
        button('pending', 'Return to queue') +
        button('hold', 'Put on hold') +
        button('rejected', 'Reject draft') +
        button('suppressed', 'Do not contact', 'danger') +
        '</div></details>');
  if (lock) el.querySelectorAll('input,textarea,select').forEach((v) => (v.disabled = true));
  const target = $('#capture');
  if (target)
    api('/cards/' + c.image)
      .then((blob) => {
        if (target.isConnected) target.src = imageUrl = URL.createObjectURL(blob);
      })
      .catch(() => (target.alt = 'Capture unavailable'));
  const events = $('#events');
  if (events)
    api('/history/' + x.tag)
      .then(
        (rows) =>
          (events.innerHTML = rows
            .map(
              (v) =>
                '<details><summary>' +
                date(v.at) +
                ' · ' +
                esc(v.action) +
                '</summary><pre>' +
                esc(v.details) +
                '</pre></details>',
            )
            .join('')),
      )
      .catch((e) => notify(e.message, true));
}
async function update(x, action, changes = {}) {
  try {
    await api('/review', { tag: x.tag, revision: x.revision, action, changes });
    dirty = false;
    $('#status').value = 'all';
    await load();
    notify(
      x.name + ' · ' + (action === 'approve' ? 'Approved for review records only. No email sent.' : 'Saved.'),
    );
  } catch (e) {
    notify(e.message, true);
  }
}
$('#status').innerHTML = Object.entries(labels)
  .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
  .join('');
for (const id of ['#status', '#state', '#search']) $(id).oninput = () => guard(render);
$('#focus').oninput = (e) => {
  if (e.target.name) {
    dirty = true;
    const b = $('[data-action=approve]');
    if (b) b.disabled = true;
  }
};
$('#focus').onchange = (e) => {
  if (e.target.id !== 'trip') return;
  const x = records.find((v) => v.tag === selected),
    slug = e.target.value;
  e.target.value = x.selected;
  confirmAction(
    'Change the pitch route?',
    'This replaces the draft and resets route verification and approval.',
    'Change route',
    () => update(x, 'select', { slug }),
  );
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const x = records.find((v) => v.tag === selected),
    k = b.dataset.action;
  if (b.dataset.filter)
    return guard(() => {
      $('#status').value = b.dataset.filter;
      render();
    });
  if (b.dataset.org)
    return guard(() => {
      selected = b.dataset.org;
      tab = 'Draft';
      notify('');
      render();
    });
  if (!k) return;
  if (k === 'inspect')
    return guard(() => {
      tripKey = x.tag + '/' + x.selected;
      for (const id of ['lookup', 'fit', 'outcome', 'issue']) $('#' + id).value = '';
      switchView(true);
    });
  if (tabs.includes(k))
    return guard(() => {
      tab = k;
      detail(x);
    });
  if (k === 'copy')
    return navigator.clipboard
      .writeText($('#snippet').value)
      .then(() => (b.textContent = 'Copied'))
      .catch(() => $('#snippet').select());
  if (k === 'save') {
    const changes = {};
    $('#focus')
      .querySelectorAll('[name]')
      .forEach((v) => (changes[v.name] = v.type === 'checkbox' ? v.checked : v.value));
    return update(x, k, changes);
  }
  const approval = k === 'approve';
  confirmAction(
    approval ? 'Approve this draft?' : b.textContent + '?',
    x.name +
      '\n' +
      (approval
        ? x.recipient + '\n' + x.subject + '\n\nApproval only. No email will be sent.'
        : k === 'suppressed'
          ? 'This locks the organization against future outreach.'
          : 'Any unsaved edits will be lost.'),
    b.textContent,
    () => update(x, k, { confirm: true }),
  );
});
window.addEventListener('beforeunload', (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
});
load().catch((e) => {
  $('#focus').textContent = e.message;
  notify(e.message, true);
});
const categories = {
  accuracy: 'Route accuracy',
  access: 'Access and logistics',
  safety: 'Safety and difficulty',
  scoring: 'Scoring integrity',
  sources: 'Source quality',
  product: 'Card and route page',
};
const matches = ['Exact', 'Customer fit', 'Near', 'Partial', 'Unverified', 'Mismatch'];
const options = (items, current) =>
  items
    .map(
      (v) =>
        '<option value="' + esc(v) + '" ' + (v === current ? 'selected' : '') + '>' + esc(v) + '</option>',
    )
    .join('');
let tripKey;
function switchView(audit) {
  $('#reviews').hidden = !audit;
  for (const id of ['metrics', 'pipeline']) $('#' + id).hidden = audit;
  for (const [id, active] of [
    ['audit', audit],
    ['outreach', !audit],
  ]) {
    $('#' + id).classList.toggle('on', active);
    $('#' + id).setAttribute('aria-pressed', String(active));
  }
  $('h1').textContent = audit ? 'Route qualification' : 'Outreach queue';
  notify('');
  if (audit) renderReviews();
  else render();
}
$('#audit').onclick = () => guard(() => switchView(true));
$('#outreach').onclick = () => guard(() => switchView(false));
const candidates = () =>
  records.flatMap((x) => x.routes.map((r) => ({ x, r, key: x.tag + '/' + r.slug, q: r.qualification })));
$('#fit').innerHTML = '<option value="">All matches</option>' + options(matches);
$('#outcome').innerHTML =
  '<option value="">All results</option>' + options(['Pending', 'Review', 'Blocked', 'Expired', 'Qualified']);
$('#issue').innerHTML =
  '<option value="">All categories</option>' +
  Object.entries(categories)
    .map(([id, title]) => '<option value="' + id + '">Open · ' + title + '</option>')
    .join('');
for (const id of ['lookup', 'fit', 'outcome', 'issue']) $('#' + id).oninput = () => guard(renderReviews);
$('#trips').onclick = (e) => {
  const item = e.target.closest('[data-trip]');
  if (item)
    guard(() => {
      tripKey = item.dataset.trip;
      renderReviews();
      if (innerWidth < 741) $('#assessment').scrollIntoView();
    });
};
function renderReviews() {
  const all = candidates(),
    term = $('#lookup').value.trim().toLowerCase(),
    filter = (id) => $('#' + id).value;
  const rows = all.filter(
    ({ x, r, q }) =>
      [x.name, x.state, r.river, r.reach, r.slug, r.station].join(' ').toLowerCase().includes(term) &&
      (!filter('fit') || q.review?.match === filter('fit')) &&
      (!filter('outcome') || q.state === filter('outcome')) &&
      (!filter('issue') || q.review?.[filter('issue')]?.rating !== 'Pass'),
  );
  const tally = (name, read) => all.filter((t) => read(t) === name).length;
  for (const opt of $('#fit').options)
    if (opt.value) opt.textContent = opt.value + ' (' + tally(opt.value, (t) => t.q.review?.match) + ')';
  for (const opt of $('#outcome').options)
    if (opt.value) opt.textContent = opt.value + ' (' + tally(opt.value, (t) => t.q.state) + ')';
  const item = rows.find((t) => t.key === tripKey) ?? rows[0];
  tripKey = item?.key;
  $('#total').textContent =
    rows.length +
    ' of ' +
    all.length +
    ' cards · ' +
    rows.filter((t) => t.q.state === 'Qualified').length +
    ' qualified';
  $('#trips').innerHTML = rows
    .map(
      ({ key, x, r, q }) =>
        '<button class="org ' +
        (tripKey === key ? 'on' : '') +
        '" data-trip="' +
        esc(key) +
        '">' +
        esc(r.reach) +
        '<small>' +
        esc(x.name) +
        '</small><span class="itemline">' +
        esc(q.review?.match ?? 'Not checked') +
        '<span class="badge ' +
        q.state +
        '">' +
        q.state +
        '</span></span></button>',
    )
    .join('');
  const panel = $('#assessment');
  if (!item) {
    panel.innerHTML = '<p>No matching trips.</p>';
    return;
  }
  const { x, r, q } = item,
    v = q.review,
    f = r.facts,
    c = r.check;
  const point = (p) =>
    p ? esc(p.name) + ' · ' + esc(p.latitude) + ', ' + esc(p.longitude) : 'Pending catalog refresh';
  const section = (id, title) => {
    const part = v?.[id],
      itinerary = id === 'itinerary';
    return (
      '<section class="finding"><div class="bar"><b>' +
      title +
      '</b><select aria-label="' +
      title +
      '" name="' +
      id +
      '">' +
      options(itinerary ? matches : ['Pass', 'Review', 'Fail'], itinerary ? v?.match : part?.rating) +
      (part ? '' : '<option value="" selected>Choose…</option>') +
      '</select></div>' +
      '<textarea rows="' +
      Math.max(3, Math.ceil((part?.note.length ?? 0) / (innerWidth < 741 ? 32 : 90))) +
      '" aria-label="' +
      title +
      ' findings" placeholder="Finding and unresolved questions" name="' +
      id +
      'Note">' +
      esc(part?.note) +
      '</textarea>' +
      '<div class="links">' +
      (part?.links ?? []).map((url, i) => link(url, i + 1 + ' · ' + new URL(url).hostname)).join('') +
      '</div>' +
      '<details><summary>Evidence URLs</summary><textarea aria-label="' +
      title +
      ' links" placeholder="One HTTPS URL per line" name="' +
      id +
      'Links">' +
      esc(part?.links.join('\n')) +
      '</textarea></details></section>'
    );
  };
  panel.innerHTML =
    '<div class="bar"><h2>' +
    esc(r.river) +
    '</h2><span class="badge ' +
    q.state +
    '">' +
    q.state +
    '</span></div><p><b>' +
    esc(r.reach) +
    '</b> · ' +
    esc(x.name) +
    '</p>' +
    '<div class="links">' +
    link(r.page, 'Public route') +
    link(r.preview, 'Card preview') +
    link(r.source, 'Operator listing') +
    '</div>' +
    '<p class="help">Reviewed ' +
    date(v?.checked) +
    ' · Valid for 30 days while the route is unchanged. All six route checks must pass. ' +
    'Choose Exact for an operator trip. Choose Customer fit only for a public route with documented relevance ' +
    'to these paddlers. Omit unverified commercial details and recheck the endpoints.</p>' +
    (q.issues.length ? '<div class="panel caution">' + esc(q.issues.join(' · ')) + '</div>' : '') +
    (v ? '<p><b>Next step</b> ' + esc(v.next) + '</p>' : '') +
    (f
      ? '<div class="panel"><b>Launch</b> ' +
        point(f.start) +
        '<br><b>Finish</b> ' +
        point(f.end) +
        '<p>' +
        esc(f.distance) +
        ' · ' +
        esc(f.duration) +
        '</p><p>' +
        esc(f.gauge) +
        ' · ' +
        esc(r.station) +
        '<br>Low / preferred min / preferred max / high (' +
        esc(f.unit) +
        ') · ' +
        esc(f.levels.map((z) => z ?? '–').join(' / ')) +
        '</p>' +
        (f.suwannee
          ? '<p>' + esc(f.suwannee.warning) + '</p><p>White Springs · Watch at or below 52 ft or above 58 ft. Skip above 62 ft. ' +
            esc(f.suwannee.stations.map(s => s.name + ' USGS ' + s.siteId).join(' · ')) +
            '</p><p>' + esc(c?.flowGuard?.reason ?? 'Check unavailable') + '</p>'
          : '') +
        (f.policy
          ? '<p>Recreational minimum ' +
            esc(f.policy.minimum) +
            ' cfs · Upstream USGS ' +
            esc(f.policy.upstream) +
            ' · ' +
            esc(c?.flowGuard?.reason ?? 'Check unavailable') +
            '</p>'
          : '') +
        link(f.threshold?.url, f.threshold?.label) +
        '<details><summary>Catalog citations</summary>' +
        (f.citations ?? []).map((s) => '<p>' + link(s.url, s.label) + '</p>').join('') +
        '</details></div>'
      : '') +
    '<p class="help">Latest check ' +
    date(c?.checked) +
    ' · ' +
    (c?.live ? 'Score ' + esc(c.score) : 'Score unverified') +
    ' · Gauge observed ' +
    date(c?.observed) +
    '</p>' +
    '<form id="rating"><fieldset ' +
    (x.status === 'suppressed' ? 'disabled' : '') +
    '>' +
    '<p class="help">Confirm the same public landings. Allow explained parking offsets and reasonable mileage differences. Check that the score uses a defensible conservative reference and explains its limits. Keep material access or safety concerns open.</p>' +
    (q.partner
      ? '<h3>Public route · ' + esc(q.routeQuality) + '</h3>'
      : section('itinerary', 'Partner itinerary')) +
    Object.entries(categories)
      .map(([id, title]) => section(id, title))
      .join('') +
    (q.partner
      ? '<h3>Operator confirmation</h3><p>Pass only with current operator evidence for this specific trip.</p>' +
        section('itinerary', 'Partner itinerary') +
        Object.entries(q.partner)
          .map(([id, title]) => section(id, title))
          .join('')
      : '') +
    field(v ?? {}, 'next', 'Recommended next step', 3) +
    field(v ?? {}, 'reviewer', 'Reviewer') +
    '<p class="help">Saving records this trip only and resets any approval for it. The draft and public route stay unchanged.</p><button class="primary">Save qualification</button></fieldset></form>';
  const form = $('#rating');
  form.oninput = () => {
    dirty = true;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const changes = { slug: r.slug, match: data.itinerary, next: data.next, reviewer: data.reviewer };
    for (const id of ['itinerary', ...Object.keys(categories), ...Object.keys(q.partner ?? {})])
      changes[id] = {
        rating: data[id],
        note: data[id + 'Note'],
        links: data[id + 'Links']
          .split(/\r?\n/)
          .map((t) => t.trim())
          .filter(Boolean),
      };
    update(x, 'qualify', changes).then(() => $('#notice').scrollIntoView());
  };
}
