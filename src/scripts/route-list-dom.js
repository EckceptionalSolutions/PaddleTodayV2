/** Retain DOM nodes in their existing position when only a route's data changes. */
export function orderRouteElements(container, nodes) {
  if (!container.firstElementChild) {
    const fragment = document.createDocumentFragment();
    for (const node of nodes) fragment.appendChild(node);
    container.appendChild(fragment);
    return;
  }
  const keep = new Set(nodes);
  for (const child of Array.from(container.children)) {
    if (!keep.has(child)) child.remove();
  }
  let cursor = container.firstElementChild;
  for (const node of nodes) {
    if (node !== cursor) container.insertBefore(node, cursor);
    cursor = node.nextElementSibling;
  }
}
