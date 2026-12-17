// Physical seats do not mirror in RTL. Keep the order supplied by the game.
globalThis.GamesChestCardTrick = {
  render(holder, plays, { seats = 4 } = {}) {
    holder.classList.add('gc-card-trick');
    holder.dataset.seats = seats;
    holder.replaceChildren(...plays.map(({ place, card, winner, arriving, note }) => {
      const face = GamesChestPlayingCard.face(card, 'trick');
      face.dataset.place = place;
      if (note) face.dataset.note = note;
      if (winner) face.dataset.state = 'winner';
      if (arriving) face.setAttribute('data-arriving', '');
      return face;
    }));
  }
};
