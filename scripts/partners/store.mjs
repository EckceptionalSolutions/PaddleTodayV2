import { qualification, recordReview, fingerprint } from './qualification.mjs';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

const day = 86400000;
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const age = (value) => (Date.now() - Date.parse(value)) / day;
const valid = (value, days) => age(value) >= 0 && age(value) < days;
const tagOf = (name) =>
  name
    .split(',')[0]
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-$/, '');
const fields = [
  'recipient',
  'contact',
  'season',
  'notes',
  'next',
  'subject',
  'body',
  'exact',
  'active',
  'platform',
];

export function migration(markdown) {
  const lines = markdown.split(/\r?\n/);
  const archived = lines.slice(lines.findIndex((l) => l.startsWith('## Interaction history')) + 1);
  return lines
    .filter((l) => /^\| [^|]+ \| [^|]+ \| [^|]+ \| \d+ \|/.test(l))
    .map((line) => {
      const [name, channel, context, sends, last, reply, next] = line
        .split('|')
        .slice(1)
        .map((v) => v.trim());
      const tag = tagOf(name);
      const match = tag === 'canoe-country' ? 'canoe country' : tag.split('-')[0];
      return {
        tag,
        name,
        state:
          { IN: 'Indiana', MO: 'Missouri', FL: 'Florida' }[name.split(', ').at(-1)] ??
          (tag.startsWith('hoosier') ? 'Indiana' : 'Other'),
        routes: [],
        legacy: {
          channel,
          context,
          sends: Number(sends),
          last,
          reply,
          next,
          log: archived.filter(
            (l) =>
              l.toLowerCase().includes(match) ||
              (tag === 'suwannee-river-outpost' && /outpost|white springs|prepared two-day/i.test(l)),
          ),
        },
      };
    });
}

function draft(lead, route) {
  if (!route) return {};
  const trip = route.river + ' · ' + route.reach;
  return {
    subject: 'A free ' + route.river + ' conditions card for ' + lead.name,
    body: [
      'Hi ' + lead.name + ' team,',
      'I’m Jeff, a recreational paddler and the developer behind PaddleToday. I built the site to help people discover river routes and decide whether it’s a good day to get out on the water.',
      'I thought your visitors might find a widget showing river conditions, recent trends and the forecast helpful when planning a paddle.',
      'Here’s a preview for ' + trip + '.\n' + route.preview + (route.preview.endsWith('&preview=1') ? '&score=0' : ''),
      'It’s completely free, and you can choose to display just the conditions or include PaddleToday’s daily paddle score.',
      'I’d appreciate your feedback. Is this something you think your visitors would find useful?',
      'Thanks,\nJeff\nhttps://paddletoday.com/',
    ].join('\n\n'),
  };
}

function signature(x) {
  const route = x.routes.find((r) => r.slug === x.selected);
  return hash([
    x.tag,
    x.selected,
    route && fingerprint(route),
    x.reviews?.[x.selected],
    route?.reach,
    route?.station,
    route?.source,
    route?.service,
    x.recipient,
    x.contact,
    x.subject,
    x.body,
  ]);
}

function offersPreview(body, preview) {
  if (!preview) return false;
  // An offer cannot excuse a stale link to a different card or partner.
  const links = body.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  const cards = links.map((url) => url.replace(/[.,!)]*$/, '')).filter(
    (url) => url === preview || /\/embed\/routes\/|[?&]preview=|\/preview\b/i.test(url),
  );
  // The preview switch appends only score=0. Keep the exact route, partner and preview flag.
  const conditionsOnly = preview.endsWith('&preview=1') ? preview + '&score=0' : null;
  if (cards.length) return cards.every((url) => url === preview || url === conditionsOnly);
  if (/embed\/routes\/|[?&]preview=/i.test(body)) return false;
  return /\b(?:would|could|can|may|shall|want|interested|like)\b[^.?!\n]*\bpreview\b[^.?!\n]*\?/i.test(body);
}

function summary(x) {
  const route = x.routes.find((r) => r.slug === x.selected);
  const blockers = [];
  if (!route) blockers.push('No scored trip selected');
  const routes = x.routes.map((r) => ({ ...r, qualification: qualification(r, x.reviews?.[r.slug]) }));
  if (route) blockers.push(...routes.find((r) => r.slug === x.selected).qualification.issues);
  if (!x.exact) blockers.push('Confirm the named landings, approximate mileage and timing');
  if (!x.active) blockers.push('Confirm the organization is still operating');
  if (x.findings?.manual) blockers.push('Operator page unavailable on last check');
  if (!valid(x.reviewed, 30)) blockers.push('Review the source within the last 30 days');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.recipient) || !/^https:\/\//.test(x.contact))
    blockers.push('Record a published business email and its source');
  if (!x.body?.trim() || !x.subject?.trim()) blockers.push('Write a subject and introduction');
  else if (route && !offersPreview(x.body, route.preview))
    blockers.push('Include the selected preview or offer to share it');
  if (x.legacy?.sends) blockers.push('Prior outreach recorded');
  if (x.decision === 'suppressed') blockers.push('Do not contact');
  const status = ['suppressed', 'rejected', 'hold'].includes(x.decision)
    ? x.decision
    : blockers.length
      ? 'research'
      : x.decision === 'approved' && x.digest === signature(x)
        ? 'approved'
        : 'review';
  return { ...x, reviews: undefined, routes, blockers, status };
}

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS partners(tag TEXT PRIMARY KEY, revision INTEGER, payload TEXT);
    CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, tag TEXT, at TEXT, action TEXT, details TEXT);
    CREATE INDEX IF NOT EXISTS by_partner ON events(tag,id);`);
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  function get(tag) {
    const row = db.prepare('SELECT * FROM partners WHERE tag=?').get(tag);
    return row && { ...JSON.parse(row.payload), revision: row.revision };
  }
  function put(x, action, details) {
    const { revision, ...body } = x;
    db.prepare(
      'INSERT INTO partners VALUES(?,?,?) ON CONFLICT(tag) DO UPDATE SET revision=excluded.revision,payload=excluded.payload',
    ).run(x.tag, (revision ?? 0) + 1, JSON.stringify(body));
    if (action)
      db.prepare('INSERT INTO events(tag,at,action,details) VALUES(?,?,?,?)').run(
        x.tag,
        new Date().toISOString(),
        action,
        details ?? '',
      );
  }
  function list() {
    const all = db
      .prepare('SELECT * FROM partners')
      .all()
      .map((row) => summary({ ...JSON.parse(row.payload), revision: row.revision }));
    for (const x of all) {
      const duplicate = all.find(
        (y) => y.tag !== x.tag && x.recipient && x.recipient.toLowerCase() === y.recipient?.toLowerCase(),
      );
      if (duplicate) {
        x.blockers.push('Mailbox also listed for ' + duplicate.name);
        if (['review', 'approved'].includes(x.status)) x.status = 'research';
      }
    }
    return all;
  }
  function sync(leads, legacy, profiles = {}) {
    transaction(() => {
      for (const entry of legacy) {
        const old = get(entry.tag);
        if (!old || hash(old.legacy ?? null) !== hash(entry.legacy))
          put(
            {
              ...entry,
              ...old,
              legacy: entry.legacy,
              ...(old?.decision === 'approved' ? { decision: 'pending' } : {}),
            },
            'History imported',
            entry.legacy.next,
          );
      }
      for (const lead of leads) {
        const old = get(lead.tag);
        if (lead.directory) {
          if (!old)
            put(
              {
                ...lead,
                recipient: '',
                contact: lead.url,
                season: 'Unconfirmed',
                decision: 'pending',
                notes: lead.directory,
                next: 'Verify business identity, season and trip endpoints. Add an exact match to the route catalog before drafting.',
              },
              'Directory discovery',
              lead.url,
            );
          continue;
        }
        const first = !old?.selected;
        const profile = profiles[lead.tag] ?? {};
        const selected = first ? (profile.selected ?? lead.routes[0].slug) : old.selected;
        const r = lead.routes.find((row) => row.slug === selected);
        const x = {
          recipient: '',
          contact: '',
          notes: '',
          season: 'Unconfirmed',
          next: '',
          decision: 'pending',
          ...old,
          ...lead,
          directory: undefined,
          selected,
          platform:
            old?.platform && old.platform !== 'Unknown'
              ? old.platform
              : (lead.findings?.platform ?? 'Unknown'),
          ...(first ? { ...draft(lead, r), ...profile } : {}),
        };
        const before = old?.routes.find((row) => row.slug === old.selected);
        if (old?.decision === 'suppressed') x.decision = 'suppressed';
        const changed = !first && (!r || !before || fingerprint(r) !== fingerprint(before));
        if (changed) x.exact = false;
        if (x.decision === 'approved' && (summary(x).blockers.length || signature(x) !== x.digest))
          x.decision = 'pending';
        put(
          x,
          first
            ? 'Discovered'
            : changed
              ? 'Route changed'
              : old.decision !== x.decision
                ? 'Approval invalidated'
                : null,
          r?.reach,
        );
      }
      for (const old of list())
        if (old.selected && old.routes.length && !leads.some((l) => !l.directory && l.tag === old.tag)) {
          const x = get(old.tag);
          put(
            { ...x, routes: [], exact: false, decision: x.decision === 'suppressed' ? 'suppressed' : 'hold' },
            'Removed from scored catalog',
          );
        }
    });
  }
  function update({ tag, revision, action, changes = {} }) {
    return transaction(() => {
      const x = get(tag);
      if (!x || revision !== x.revision) throw Error('This record changed. Refresh before reviewing.');
      if (x.decision === 'suppressed') throw Error('This organization is suppressed.');
      let details = '';
      if (action === 'qualify') {
        const route = x.routes.find((r) => r.slug === changes.slug);
        if (!route) throw Error('Unknown trip');
        const review = recordReview(route, changes);
        x.reviews = { ...x.reviews, [route.slug]: review };
        if (route.slug === x.selected) {
          if (x.decision === 'approved') x.decision = 'pending';
          if (review.match !== 'Exact') x.exact = false;
        }
        details = JSON.stringify({ slug: route.slug, ...review });
      } else if (action === 'save') {
        for (const key of fields)
          if (key in changes) {
            const value = changes[key];
            if (
              ['exact', 'active'].includes(key)
                ? typeof value !== 'boolean'
                : typeof value !== 'string' || value.length > 8000
            )
              throw Error('Invalid ' + key);
            x[key] = typeof value === 'string' ? value.trim() : value;
          }
        if (changes.reviewed === true) x.reviewed = new Date().toISOString();
        if (x.decision === 'approved') x.decision = 'pending';
        details = x.notes;
      } else if (action === 'select') {
        const r = x.routes.find((r) => r.slug === changes.slug);
        if (!r) throw Error('Unknown trip');
        Object.assign(x, draft(x, r), {
          selected: r.slug,
          exact: false,
          reviewed: null,
          decision: 'pending',
        });
        details = r.reach;
      } else if (action === 'approve') {
        const row = list().find((r) => r.tag === tag);
        if (row.status !== 'review' || changes.confirm !== true)
          throw Error('Only a verified draft can be approved.');
        x.decision = 'approved';
        x.digest = signature(x);
        details = JSON.stringify({
          recipient: x.recipient,
          subject: x.subject,
          body: x.body,
          route: x.selected,
          digest: x.digest,
        });
      } else if (['hold', 'pending', 'rejected', 'suppressed'].includes(action)) x.decision = action;
      else throw Error('Unsupported action');
      put(x, action, details);
    });
  }
  return {
    sync,
    update,
    list,
    close: () => db.close(),
    history: (tag) =>
      db.prepare('SELECT at,action,details FROM events WHERE tag=? ORDER BY id DESC').all(tag),
  };
}
