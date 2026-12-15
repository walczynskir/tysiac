/* Pair disclosures with scrollable panels without taking ownership of their contents. */
export function mountHistoryPanel(root) {
  const view = root.ownerDocument.defaultView;
  const panels = new Map([...root.querySelectorAll('[data-gc-history-trigger]')].map(button => {
    const id = button.getAttribute('aria-controls');
    const section = root.ownerDocument.getElementById(id);
    return [id, { button, section, scroll: section.querySelector('[data-gc-history-scroll]') }];
  }));
  let active;
  let resizeFrame;

  function capture({ scroll }) {
    const { scrollTop: top, clientWidth: width, clientHeight: height } = scroll;
    const position = { top, width, height };
    if (top < 1) return position;
    const edge = scroll.getBoundingClientRect().top + scroll.clientTop;
    const anchor = [...scroll.querySelectorAll('[data-gc-history-anchor]')].find(row => {
      const box = row.getBoundingClientRect();
      return box.height > 0 && box.bottom > edge;
    });
    return anchor ? { ...position, anchor: anchor.dataset.gcHistoryAnchor, offset: anchor.getBoundingClientRect().top - edge }
      : position;
  }

  function restore(panel) {
    const { scroll, position } = panel;
    if (!position) {
      scroll.scrollTop = 0;
      return;
    }
    const anchor = position.anchor && scroll.querySelector(
      '[data-gc-history-anchor="' + CSS.escape(position.anchor) + '"]'
    );
    const box = anchor?.getBoundingClientRect();
    scroll.scrollTop = box?.height
      ? scroll.scrollTop + box.top - scroll.getBoundingClientRect().top - scroll.clientTop - position.offset
      : position.top;
  }

  function select(id, { reveal = false } = {}) {
    const next = panels.get(id);
    if (next?.button.hidden || active === id) return;
    const previous = panels.get(active);
    if (previous) previous.position = capture(previous);
    active = id;
    for (const [key, panel] of panels) {
      panel.section.hidden = key !== active;
      panel.button.setAttribute('aria-expanded', String(key === active));
    }
    if (next) {
      if (reveal) {
        next.scroll.focus({ preventScroll: true });
        if (view.getComputedStyle(next.section).position !== 'fixed') {
          next.button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }
      restore(next);
      next.position = capture(next);
    }
  }

  function close() {
    const panel = panels.get(active);
    select(undefined);
    panel?.button.focus({ preventScroll: true });
  }

  for (const [id, panel] of panels) {
    panel.button.addEventListener('click', () => active === id ? close() : select(id, { reveal: true }));
    panel.section.querySelector('[data-gc-history-close]')?.addEventListener('click', close);
    panel.scroll.addEventListener('scroll', () => {
      const { scroll, position } = panel;
      // A viewport change can clamp scroll before the resize callback runs.
      if (active === id && !resizeFrame && scroll.clientWidth === position?.width &&
          scroll.clientHeight === position.height) panel.position = capture(panel);
    });
  }

  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || active === undefined || event.defaultPrevented) return;
    event.preventDefault();
    close();
  });

  view.addEventListener('resize', () => {
    if (resizeFrame || active === undefined) return;
    resizeFrame = view.requestAnimationFrame(() => {
      resizeFrame = undefined;
      const panel = panels.get(active);
      if (panel) {
        restore(panel);
        panel.position = capture(panel);
      }
    });
  });

  return {
    get active() { return active; },
    select,
    setAvailable(id, available) {
      const panel = panels.get(id);
      const hadFocus = root.ownerDocument.activeElement === panel.button ||
        panel.section.contains(root.ownerDocument.activeElement);
      if (!available && active === id) select(undefined);
      panel.button.hidden = !available;
      if (!available && hadFocus) [...panels.values()].find(entry => !entry.button.hidden)
        ?.button.focus({ preventScroll: true });
    },
    update(id, render) {
      const panel = panels.get(id);
      const visible = active === id;
      if (visible) panel.position = capture(panel);
      render();
      if (visible) {
        restore(panel);
        panel.position = capture(panel);
      }
    },
    reset() {
      select(undefined);
      for (const panel of panels.values()) panel.position = undefined;
    }
  };
}
