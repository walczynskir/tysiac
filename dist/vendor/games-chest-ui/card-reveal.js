globalThis.GamesChestCardReveal = (() => {
  function group({ cards, count, label, heading, detail, onChoose }) {
    const stack = document.createElement('div');
    stack.className = 'gc-card-reveal__group';
    if (cards && label) {
      stack.setAttribute('role', 'group');
      stack.setAttribute('aria-label', label);
    }
    if (heading) {
      const title = document.createElement('strong');
      title.dir = 'auto';
      title.append(heading);
      stack.append(title);
    }

    // Only the number of backs crosses the boundary for a covered pile.
    const size = cards ? cards.length : count;
    const columns = Math.ceil(size / Math.ceil(size / 5));
    for (let i = 0; i < size; i += columns) {
      const choose = !cards && onChoose;
      const row = document.createElement(choose ? 'button' : 'div');
      row.className = 'gc-card-reveal__row';
      if (choose) {
        row.type = 'button';
        row.setAttribute('aria-label', label);
        row.addEventListener('click', onChoose);
      } else if (!cards) row.setAttribute('aria-hidden', 'true');
      const end = Math.min(i + columns, size);
      row.style.setProperty('--gc-gaps', end - i - 1);
      for (let j = i; j < end; j++) {
        const card = cards
          ? GamesChestPlayingCard.face(cards[j], 'trick')
          : GamesChestPlayingCard.face({}, 'back');
        if (!cards) card.setAttribute('aria-hidden', 'true');
        row.append(card);
      }
      stack.append(row);
    }
    if (detail) {
      const note = document.createElement('small');
      note.dir = 'auto';
      note.append(detail);
      stack.append(note);
    }
    return stack;
  }

  function render(holder, groups, { seats = 3 } = {}) {
    holder.classList.add('gc-card-reveal');
    holder.dataset.seats = seats;
    holder.hidden = !groups.length;
    const summary = groups.some(item => item.heading);
    const table = holder.closest('.gc-card-table');
    if (table) {
      if (summary) {
        const large = groups.length > 1 || groups.some(item => item.cards.length > 4);
        table.dataset.gcCardReveal = large ? 'large' : 'small';
      } else delete table.dataset.gcCardReveal;
    }
    holder.replaceChildren();
    if (!groups.length) return;
    const layout = document.createElement('div');
    layout.className = 'gc-card-reveal__layout';
    layout.classList.toggle('gc-card-reveal__summary', summary);
    layout.append(...groups.map(group));
    holder.append(layout);
  }
  return { render };
})();
