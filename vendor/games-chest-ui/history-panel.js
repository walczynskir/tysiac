function bindVerticalSwipe(control, direction, { begin, move, finish }) {
  let start;
  let suppressClick = false;
  control.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
    control.setPointerCapture(event.pointerId);
  });
  control.addEventListener('pointermove', event => {
    if (event.pointerId !== start?.id) return;
    const dx = event.clientX - start.x;
    const dy = (event.clientY - start.y) * direction;
    if (Math.hypot(dx, dy) >= 12) suppressClick = true;
    if (!start.dragging && dy >= 6 && dy > Math.abs(dx)) start.dragging = begin();
    if (start.dragging) move(Math.max(0, dy));
  });
  control.addEventListener('pointerup', event => {
    if (event.pointerId !== start?.id) return;
    const dx = event.clientX - start.x;
    const dy = (event.clientY - start.y) * direction;
    const dragging = start.dragging;
    start = undefined;
    suppressClick ||= dragging || Math.hypot(dx, dy) >= 12;
    if (dragging) finish(dy >= 32 && dy > Math.abs(dx));
  });
  control.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== start?.id) return;
    const dragging = start.dragging;
    start = undefined;
    if (dragging) finish(false);
  });
  control.addEventListener('click', event => {
    if (!suppressClick || !event.detail) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}

/* Pair disclosures with scrollable panels without taking ownership of their contents. */
export function mountHistoryPanel(root, { layout } = {}) {
  const view = root.ownerDocument.defaultView;
  const panels = new Map([...root.querySelectorAll('[data-gc-history-trigger]')].map(button => {
    const id = button.getAttribute('aria-controls');
    const section = root.ownerDocument.getElementById(id);
    const scroll = section.querySelector('[data-gc-history-scroll]');
    const surface = root.ownerDocument.createElement('div');
    surface.className = 'gc-history-panel__surface';
    surface.append(...section.childNodes);
    section.append(surface);
    return [id, { button, section, scroll, surface }];
  }));
  let active;
  root.addEventListener('pointerdown', () => { root.dataset.gcHistoryInput = 'pointer'; }, true);
  root.ownerDocument.addEventListener('keydown', () => { root.dataset.gcHistoryInput = 'keyboard'; }, true);
  if (layout) {
    const triggers = root.querySelector('.gc-history-panel__triggers');
    const syncBarSize = () => {
      layout.style.setProperty('--gc-history-bar-size', Math.ceil(triggers.getBoundingClientRect().height) + 'px');
    };
    syncBarSize();
    new view.ResizeObserver(syncBarSize).observe(triggers, { box: 'border-box' });
  }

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
    if (previous) {
      previous.position = capture(previous);
      previous.button.removeAttribute('data-gc-history-stowed');
      previous.animation?.cancel();
    }
    active = id;
    for (const [key, panel] of panels) {
      panel.section.hidden = key !== active;
      panel.button.setAttribute('aria-expanded', String(key === active));
    }
    if (next) {
      if (reveal) next.scroll.focus({ preventScroll: true });
      restore(next);
      next.position = capture(next);
    }
  }

  function close() {
    const panel = panels.get(active);
    select(undefined);
    panel?.button.focus({ preventScroll: true });
  }

  function bindShelfSwipe(control, id, panel, opening) {
    const { button, section, scroll, surface } = panel;
    let previous;
    bindVerticalSwipe(control, opening ? -1 : 1, {
      begin() {
        if (opening ? active === id : active !== id) return false;
        previous = active;
        if (opening) select(id);
        panel.animation?.cancel();
        section.setAttribute('data-gc-history-dragging', '');
        return true;
      },
      move(distance) {
        if (active !== id) return;
        const height = section.offsetHeight;
        const offset = opening ? Math.max(0, height - distance) : Math.min(height, distance);
        button.toggleAttribute('data-gc-history-stowed', !opening && offset === height);
        section.style.setProperty('--gc-history-drag-offset', offset + 'px');
      },
      finish(commit) {
        const offset = parseFloat(section.style.getPropertyValue('--gc-history-drag-offset')) || 0;
        button.removeAttribute('data-gc-history-stowed');
        section.removeAttribute('data-gc-history-dragging');
        section.style.removeProperty('--gc-history-drag-offset');
        if (active !== id) return;
        if (!commit) {
          select(previous);
          return;
        }
        if (!opening) {
          close();
          return;
        }
        scroll.focus({ preventScroll: true });
        if (offset > 0 && !view.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          panel.animation = surface.animate([
            { transform: 'translateY(' + offset + 'px)' },
            { transform: 'translateY(0)' }
          ], { duration: 180, easing: 'ease-out' });
        }
      }
    });
  }

  const trackSize = new view.ResizeObserver(() => {
    const panel = panels.get(active);
    if (!panel?.position) return;
    if (panel.position.width === panel.scroll.clientWidth &&
        panel.position.height === panel.scroll.clientHeight) return;
    restore(panel);
    panel.position = capture(panel);
  });

  for (const [id, panel] of panels) {
    trackSize.observe(panel.scroll);
    const open = () => select(id, { reveal: true });
    panel.button.addEventListener('click', () => active === id ? close() : open());
    bindShelfSwipe(panel.button, id, panel, true);
    const handle = panel.section.querySelector('[data-gc-history-close]');
    if (handle) {
      handle.addEventListener('click', close);
      bindShelfSwipe(handle, id, panel, false);
    }
    panel.scroll.addEventListener('scroll', () => {
      const { scroll, position } = panel;
      // A viewport change may clamp scroll towards the top before the size observer runs.
      if (active !== id || !position) return;
      const sameSize = scroll.clientWidth === position.width && scroll.clientHeight === position.height;
      if (sameSize || scroll.scrollTop > position.top) panel.position = capture(panel);
    });
  }

  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || active === undefined || event.defaultPrevented) return;
    event.preventDefault();
    close();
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
