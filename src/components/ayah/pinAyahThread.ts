/** Put the latest exchange in view without animating down the history. */
export function pinAyahThread(node: HTMLElement, anchorId?: string) {
  if (!anchorId) {
    node.scrollTop = node.scrollHeight;
    return;
  }
  const el = node.querySelector<HTMLElement>(
    `[data-ayah-message="${CSS.escape(anchorId)}"]`,
  );
  if (!el) {
    node.scrollTop = node.scrollHeight;
    return;
  }
  const nodeRect = node.getBoundingClientRect();
  const elTop = el.getBoundingClientRect().top - nodeRect.top + node.scrollTop;
  const below = node.scrollHeight - elTop;
  if (below <= node.clientHeight) {
    node.scrollTop = node.scrollHeight;
    return;
  }
  node.scrollTop = Math.max(0, elTop - 8);
}
