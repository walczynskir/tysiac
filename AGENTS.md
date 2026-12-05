# Tysiąc

Obowiązują [wspólne zasady Games Chest](../projekt/AGENTS.md). Reguły podglądu opisuje [README.md](README.md).

- W „Innych grach” pobieraj listę tytułów i ikony z `https://games-chest.com/games.json`. Pokazuj od razu ostatnią kompletną kopię lub zasoby dołączone do aplikacji. Dodanie tytułu publikuj w katalogu Games Chest. W poziomie daj menu więcej kolumn, aby siedem ikon mieściło się w dwóch rzędach.

- W publicznej wersji gry używaj projektu Umami Games Chest i tagu `tysiac`. Uruchamiaj pomiar wyłącznie na publicznych adresach gry. Wyniki i zapisy partii pozostają na urządzeniu.

- Przy pierwszym uruchomieniu w sesji pokaż krótkie wprowadzenie z polem „Nie wyświetlaj więcej”. Zapisuj wybór lokalnie i pozwól ponownie otworzyć wprowadzenie w Ustawieniach. Korzystaj ze wspólnego modułu i stylów `shared-welcome` z szablonu Games Chest.

- W Kierkach, Tysiącu, Panie i 3–5–8 stosuj wspólny arkusz `progress-bar.css` z szablonu gier. W zwykłym widoku oddziel nagłówek, panel „Moje postępy”, pasek przycisków i główny panel gry odstępami 12 px. Panel „Moje postępy” ma promień narożników 10 px.

- Galeria motywów korzysta z `shared-theme-gallery.js` i `shared-theme-gallery.css` z szablonu Games Chest. Gra przekazuje miniatury, katalog i warunki odblokowania. Komponent obsługuje podział na motywy zwykłe i nagrody, postęp, wybór i fokus.
