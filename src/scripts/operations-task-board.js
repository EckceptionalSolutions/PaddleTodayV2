const pageSize = 25;

export function createTaskBoard(root) {
  const board = root.querySelector('.operations-kanban');
  const template = root.querySelector('[data-task-card]');
  const search = root.querySelector('[data-task-search]');
  const status = root.querySelector('[data-task-status]');
  let tasks = [];

  function card(task) {
    const node = template.content.cloneNode(true);
    node.querySelector('.operations-pill').textContent = task.kind;
    node.querySelector('.operations-priority').textContent = task.priority ?? '';
    node.querySelector('h4').textContent = task.title;
    node.querySelector('p').textContent = task.summary;
    node.querySelector('small').textContent = `${task.owner ?? ''} - ${task.id}`;
    return node;
  }

  const lanes = new Map();
  for (const lane of board.querySelectorAll('[data-task-lane]')) {
    const rows = [];
    const previous = lane.querySelector('[data-prev]');
    const next = lane.querySelector('[data-next]');
    function showPage(start) {
      const end = Math.min(rows.length, start + pageSize);
      lane.querySelector('[data-count]').textContent = String(rows.length);
      lane.querySelector('nav').hidden = rows.length <= pageSize;
      lane.querySelector('[data-range]').textContent = rows.length ? `${start + 1}-${end} of ${rows.length}` : '';
      previous.disabled = start === 0;
      next.disabled = end === rows.length;
      previous.onclick = () => showPage(start - pageSize);
      next.onclick = () => showPage(end);
      lane.querySelector('.operations-empty').hidden = rows.length > 0;
      lane.querySelector('.operations-lane__cards').replaceChildren(...rows.slice(start, end).map(card));
    }
    lanes.set(lane.dataset.taskLane, { rows, showPage });
  }

  function update() {
    const query = search.value.trim().toLowerCase();
    for (const { rows } of lanes.values()) rows.length = 0;
    let count = 0;
    for (const task of tasks) {
      const lane = lanes.get(task.lane === 'done' ? 'completed' : task.lane);
      if (!lane) continue;
      if (query && ![task.title, task.summary, task.owner, task.id, task.kind, task.priority]
        .some(value => String(value ?? '').toLowerCase().includes(query))) continue;
      lane.rows.push(task);
      count++;
    }
    for (const lane of lanes.values()) lane.showPage(0);
    board.scrollTop = 0;
    status.textContent = query ? `${count} of ${tasks.length} tasks match` : `${count} tasks`;
  }
  search.addEventListener('input', update);

  function clear(message = 'Loading work queue...') {
    tasks = [];
    board.hidden = true;
    search.disabled = true;
    search.value = '';
    update();
    status.textContent = message;
  }

  return {
    clear,
    load(snapshotTasks) {
      if (!Array.isArray(snapshotTasks)) return clear('Work queue unavailable. Refresh to retry.');
      tasks = snapshotTasks;
      search.disabled = false;
      board.hidden = false;
      update();
    },
  };
}
