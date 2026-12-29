import { createRouteSearch, routeSearchText } from '@paddletoday/api-contract';
import type { CoverageRow } from '../lib/route-coverage';

export function createDashboard(panel: HTMLElement, onUnauthorized: () => void) {
  const content = panel.querySelector<HTMLElement>('[data-dashboard-content]')!;
  const template = panel.querySelector<HTMLTemplateElement>('[data-dashboard-template]')!;
  const status = panel.querySelector<HTMLElement>('[data-dashboard-status]')!;
  const retry = panel.querySelector<HTMLButtonElement>('[data-dashboard-retry]')!;
  let pending: AbortController | null = null;

  function clear() {
    pending?.abort();
    pending = null;
    content.replaceChildren();
    status.textContent = '';
    retry.hidden = true;
  }

  async function load() {
    if (panel.hidden || pending || content.childElementCount) return;
    pending = new AbortController();
    const { signal } = pending;
    status.hidden = false;
    status.textContent = 'Loading route coverage…';
    retry.hidden = true;
    try {
      const response = await fetch('/api/admin/route-coverage', { signal, cache: 'no-store' });
      if (signal.aborted) return;
      if (response.status === 401) return onUnauthorized();
      if (!response.ok) throw new Error();
      const { rows } = await response.json();
      if (signal.aborted) return;
      if (!Array.isArray(rows) || !rows.length) throw new Error();
      content.replaceChildren(template.content.cloneNode(true));
      mountDashboard(content, rows);
      status.hidden = true;
    } catch {
      if (signal.aborted) return;
      content.replaceChildren();
      status.textContent = 'Route coverage is unavailable.';
      retry.hidden = false;
    } finally {
      if (!signal.aborted) pending = null;
    }
  }
  retry.onclick = load;
  return { load, clear };
}

function mountDashboard(root: HTMLElement, rows: CoverageRow[]) {
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const state = get<HTMLSelectElement>('[data-state]');
  for (const name of [...new Set(rows.map(row => row.state))].sort()) state.add(new Option(name, name));
  const stage = get<HTMLSelectElement>('[data-stage]');
  const search = get<HTMLInputElement>('input[type=search]');
  const previous = get<HTMLButtonElement>('[data-prev]');
  const next = get<HTMLButtonElement>('[data-next]');
  const download = get<HTMLButtonElement>('[data-export]');
  const title = get('[data-title]');
  const count = (n: number) => n.toLocaleString('en-US');
  const share = (n: number, total: number) => total
    ? (n / total).toLocaleString('en-US', { style: 'percent', maximumFractionDigits: 1 }) : '—';

  type Metric = {
    matches: (row: CoverageRow) => boolean;
    included: string;
    missing: string;
    hint: string;
  };
  const metrics: Record<string, Metric> = {
    upper: {
      matches: r => r.scoring?.upper != null,
      included: 'With a primary upper threshold', missing: 'Missing a primary upper threshold',
      hint: 'Check high-water guidance for the exact reach, gauge and unit. Some profiles intentionally use only a minimum.',
    },
    lower: {
      matches: r => r.scoring?.lower != null,
      included: 'With a lower threshold', missing: 'Missing a lower threshold',
      hint: 'Look for a documented minimum for this trip and station.',
    },
    both: {
      matches: r => r.scoring?.lower != null && r.scoring.upper != null,
      included: 'With both thresholds', missing: 'Missing one or both thresholds',
      hint: 'Check each bound against the source. A preferred range can differ from a limit.',
    },
    official: {
      matches: r => r.scoring?.source === 'official',
      included: 'Official threshold sources', missing: 'Mixed, community or derived sources',
      hint: 'Look for agency guidance to supplement the existing source. Source type alone does not verify a threshold.',
    },
    photo: {
      matches: r => r.photo === 'route',
      included: 'With an assigned photo', missing: 'Missing an assigned photo',
      hint: 'Look for licensed photos of the put-in, take-out or reach. Context images can show another location.',
    },
    outfitter: {
      matches: r => r.outfitter === 'Matched',
      included: 'With an outfitter match', missing: 'No documented outfitter match',
      hint: 'Check whether an operator serves this specific trip. A river may have been reviewed without finding a match.',
    },
    review: {
      matches: r => r.outfitter !== 'Unreviewed',
      included: 'Rivers reviewed for outfitters', missing: 'Outfitter research pending',
      hint: 'Review operators on the river and record which trips they serve, even if none match.',
    },
    distance: {
      matches: r => r.miles != null,
      included: 'With trip planner mileage', missing: 'Without trip planner mileage',
      hint: 'Check the mapped endpoints and look for a full-trip distance. Some routes have variable turnarounds.',
    },
  };
  const modes: Record<string, string> = { all: 'All public routes', scored: 'Scored routes', planning: 'Planning only' };
  const photos = { route: 'Assigned', river: 'Context', placeholder: 'Placeholder' };
  let selected = 'upper';
  let gap = true;
  let matches: CoverageRow[] = [];
  let start = 0;
  const pageSize = 20;

  function select(key: string, missing: boolean) {
    selected = key;
    gap = missing;
    stage.value = '';
    search.value = '';
    update();
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'start' });
  }

  function update() {
    const all = rows.filter(row => !state.value || row.state === state.value);
    const scored = all.filter(r => r.scoring);
    get('[data-photos]').textContent = Object.entries(photos)
      .map(([kind, label]) => label + ' ' + count(all.filter(row => row.photo === kind).length)).join(' · ');
    const scope: Record<string, CoverageRow[]> = { all, scored, planning: all.filter(r => !r.scoring) };
    get('[data-scope="scored"]').textContent = count(scored.length) + ' scored routes';
    get('[data-scope="all"]').textContent = count(all.length) + ' public routes';
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-total]')) {
      const key = button.dataset.total!;
      const total = (scope[key] ?? all.filter(metrics[key].matches)).length;
      button.querySelector('strong')!.textContent = count(total);
      button.querySelector('small')!.textContent = key === 'all'
        ? state.value || count(new Set(all.map(r => r.state)).size) + ' states'
        : share(total, all.length) + ' of public routes';
      button.setAttribute('aria-pressed', String(selected === key && !gap));
      button.onclick = () => select(key, false);
    }
    let list = scope[selected];
    for (const line of root.querySelectorAll<HTMLElement>('[data-metric]')) {
      const key = line.dataset.metric!;
      const metric = metrics[key];
      const pool = scope[line.dataset.pool!];
      const covered = pool.filter(metric.matches);
      const n = covered.length;
      const left = pool.length - n;
      const value = count(n) + ' · ' + share(n, pool.length);
      line.querySelector('b')!.textContent = value;
      line.querySelector('progress')!.value = pool.length ? n / pool.length : 0;
      const good = line.querySelector<HTMLButtonElement>('[data-covered]')!;
      const missing = line.querySelector<HTMLButtonElement>('[data-gap]')!;
      missing.textContent = pool.length === 0 ? 'N/A' : left ? count(left) + (left === 1 ? ' gap' : ' gaps') : 'Complete';
      missing.setAttribute('aria-label', metric.missing + ' (' + count(left) + ')');
      good.disabled = missing.disabled = !pool.length;
      missing.setAttribute('aria-pressed', String(selected === key && gap));
      good.setAttribute('aria-pressed', String(selected === key && !gap));
      good.onclick = () => select(key, false);
      missing.onclick = () => select(key, true);
      if (selected === key) list = gap ? pool.filter(r => !metric.matches(r)) : covered;
    }
    const metric = metrics[selected];
    get('[data-stage-filter]').hidden = selected !== 'upper';
    if (selected === 'upper') {
      const withCheck = list.filter(row => row.scoring?.stageCheck);
      const without = list.filter(row => !row.scoring?.stageCheck);
      stage.options[0].text = 'All (' + count(list.length) + ')';
      stage.options[1].text = 'Without (' + count(without.length) + ')';
      stage.options[2].text = 'With (' + count(withCheck.length) + ')';
      if (stage.value) list = stage.value === 'yes' ? withCheck : without;
    }
    title.textContent = (metric ? gap ? metric.missing : metric.included : modes[selected]) + ' · ' + count(list.length);
    get('[data-hint]').textContent = metric?.hint ?? 'Open a trip to review its published details.';
    const shortcuts = get('[data-states]');
    shortcuts.replaceChildren();
    if (!state.value && list.length) {
      const counts = new Map<string, number>();
      for (const row of list) counts.set(row.state, (counts.get(row.state) ?? 0) + 1);
      for (const [name, total] of [...counts].sort((a,b) => b[1] - a[1]).slice(0, 5)) {
        const button = document.createElement('button');
        button.textContent = name + ' · ' + count(total);
        button.onclick = () => { state.value = name; update(); state.focus(); };
        shortcuts.append(button);
      }
    }
    shortcuts.hidden = !shortcuts.childElementCount;
    function filterList() {
      const term = createRouteSearch(search.value);
      matches = list.filter(r => term.matches(routeSearchText([r.name, r.reach, r.state, r.slug].join(' ')), r.state));
      showPage(0);
    }
    search.oninput = filterList;
    filterList();
  }

  function cells(row: CoverageRow) {
    const s = row.scoring;
    const bound = (n?: number | null) => !s ? '—' : n == null ? 'Missing' : n + ' ' + s.unit;
    return [row.state, s ? 'Scored' : 'Planning', bound(s?.lower), bound(s?.upper),
      s ? s.stageCheck ? 'Yes' : 'No' : '—', s?.source ?? '—', photos[row.photo], row.outfitter, String(row.miles ?? '—')];
  }

  function showPage(offset: number) {
    start = offset;
    const end = Math.min(start + pageSize, matches.length);
    previous.disabled = start === 0;
    next.disabled = end === matches.length;
    download.disabled = !matches.length;
    get('[role=status]').textContent = matches.length
      ? count(start + 1) + '–' + count(end) + ' of ' + count(matches.length) + ' routes'
      : search.value ? 'No matches. Try another river or reach.' : 'No routes in this selection.';
    get('table').hidden = !matches.length;
    const body = get<HTMLTableSectionElement>('tbody');
    body.replaceChildren();
    for (const row of matches.slice(start, end)) {
      const tr = body.insertRow();
      const link = document.createElement('a');
      link.href = '/rivers/' + encodeURIComponent(row.slug) + '/';
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = row.name + ' · ' + row.reach;
      tr.insertCell().append(link);
      const labels = ['', '', 'Low', 'High', 'Stage check', 'Source', 'Photo', 'Outfitter', 'Miles'];
      cells(row).forEach((value, i) => {
        const cell = tr.insertCell();
        if (labels[i]) cell.dataset.label = labels[i];
        cell.textContent = value;
      });
    }
  }

  download.onclick = () => {
    const records = [
      ['River', 'Reach', 'State', 'Mode', 'Lower', 'Upper', 'Stage check', 'Source', 'Photo', 'Outfitter', 'Mileage', 'URL'],
      ...matches.map(row => [row.name, row.reach, ...cells(row),
        'https://paddletoday.com/rivers/' + encodeURIComponent(row.slug) + '/']),
    ];
    const quote = (s: string) => '"' + (/^\s*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
    const csv = records.map(record => record.map(quote).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = ['routes', state.value, gap ? 'missing' : '', selected].filter(Boolean).join('-') + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  previous.onclick = () => showPage(start - pageSize);
  next.onclick = () => showPage(start + pageSize);
  state.onchange = () => { search.value = ''; update(); };
  stage.onchange = () => { search.value = ''; update(); };
  update();
}
