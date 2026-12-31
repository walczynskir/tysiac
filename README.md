# Tysiąc

Stół dla dwóch lub trzech osób oznacza grę z jednym lub dwoma komputerami. Pierwszy rozdający jest losowy. Po każdym rozdaniu kolejka przechodzi na następne miejsce, także przy rozpoczęciu następnej partii.

- We troje po 7 kart i jeden trzykartowy musik. Rozgrywający bierze musik i oddaje po jednej karcie każdemu obrońcy.
- We dwoje po 10 kart i dwa dwukartowe musiki. Rozgrywający wybiera jeden, zaznacza dwie karty i odkłada je razem. Punkty z obu stosów poza rękami zabiera zwycięzca ostatniej lewy.
- Licytacja od 100, podbicia o wielokrotność 10. Domyślny limit to 120 plus suma meldunków w ręce. Po wyłączeniu limitu według meldunków w „Nowej grze” można licytować do 400. Deklaracja po wymianie kart wynosi co najmniej wylicytowaną kwotę. Na Trudnym komputer podbija do 120, jeśli rywal może wygrać partię z bieżącą stawką.
- Obowiązują dołożenie do koloru i przebicie, jeśli to możliwe. Bez koloru domyślnie zagrywa się atut, jeśli jest w ręce. Obowiązek atu i przebijania można wyłączyć w „Nowej grze”. Na wyjściu damą lub królem z pary danego koloru można zameldować i zmienić atut.
- Próg 800 lub 900 punktów (domyślnie 900) wybierasz w „Nowej grze”. Obowiązuje przez całą partię, także dla komputerów.
- Przy włączonych bombach zwycięzca licytacji może zrezygnować po obejrzeniu musika i przed oddaniem lub odłożeniem pierwszej karty. W „Nowej grze” można dopuścić bombę tylko przy obowiązkowym 100, do 120 włącznie albo przy każdej wygranej stawce. Domyślnie kwota jest dowolna. Tryb Pagat rozgrywa się bez bomb. Zachowuje on poprzedni wybór dla gry klasycznej.
- Dostępne są trzy poziomy komputerów oraz polski i angielski interfejs. Ponowne rozdanie za cztery dziewiątki pozostaje do rozważenia po testach.

Wzorzec reguł: [Kurnik](https://www.kurnik.pl/tysiac/zasady.phtml). Opis pomocy napisano dla tej wersji gry.

## Publikacja

[Procedura wydania](docs/RELEASES.md). GitHub Pages publikuje zawartość `dist/` z gałęzi `main` repozytorium `thousand-pages`.

## Uruchomienie

W katalogu `tysiac` uruchom `python3 -m http.server 8873 --bind 0.0.0.0 --directory dist`. Testy silnika: `node --test`.

Instalację i działanie offline można sprawdzić pod `http://localhost:8873/`. Na telefonie instalacja wymaga adresu HTTPS. Po zmianie plików publikacyjnych wygeneruj worker poleceniem `node scripts/build-offline.mjs`, a przed wydaniem sprawdź go przez `node scripts/build-offline.mjs --check`.

Wspólny edytor graczy, dialog Opcji i komponenty motywów pochodzą z [szablonu Games Chest](../projekt/szablon-gry/README.md). Mechanika jest w `dist/engine.js`, a interfejs w `dist/app.js`.

## Porównanie licytacji 0.2.1

Po 10 000 rozdań dla każdej obsady i każdej strategii, z tymi samymi ziarnami losowania oraz przeciwnikami z wersji 0.2.0. Zmieniano strategię jednego miejsca. Saldo obejmuje udane i nieudane deklaracje komputera na tym miejscu, bez punktów zdobytych w obronie.

| Obsada | Ugrane kontrakty 0.2.0 | Ugrane kontrakty 0.2.1 | Saldo kontraktów na 100 rozdań |
| --- | ---: | ---: | ---: |
| 2 | 361 / 4985 (7,2%) | 948 / 1733 (54,7%) | −11 026 → +148 |
| 3 | 159 / 3272 (4,9%) | 325 / 834 (39,0%) | −6 951 → −304 |

W 0.2.2 komputer wymaga zapasu przed podbiciem (12 pkt we dwoje, 20 we troje). Po musiku na ogół pozostaje przy wygranej kwocie lub podnosi ją o 10 pkt. Wyższe podbicie może służyć wygraniu całej partii. W porównaniu na 10 000 rozdań dla każdej obsady, tym razem przeciwko stałym botom 0.2.1, udział udanych dobrowolnych podbić deklaracji po musiku wzrósł z 54,0% do 68,1% we dwoje i z 38,4% do 48,8% we troje. Saldo wszystkich kontraktów na 100 rozdań zmieniło się z +617 na +1658 i z −629 na +73.

W „Nowej grze” obok wyboru obsady i wariantu Pagat znajdziesz trzy poziomy komputera. Strzałka otwiera wybór, a główny przycisk powtarza zapisaną konfigurację. Poziom zmienia się dopiero po rozpoczęciu nowej gry. Anulowanie i import kopii zachowują poziom bieżącej rozgrywki. Łatwy ma prostszą licytację i zagrania, Średni zachowuje dotychczasową strategię, a Trudny losuje możliwe układy niewidocznych kart i rozgrywa symulacje przy wyborze deklaracji i karty. Poziomy Średni i Trudny używają tej samej licytacji przed musikiem.

W porównaniu na 100 wspólnych rozdaniach na każdą obsadę przeciwko Średniemu saldo wszystkich rozdań Łatwego, Średniego i Trudnego wyniosło odpowiednio +1830, +4860 i +7480 we dwoje oraz −1150, +2390 i +3170 we troje. Bomby wyłączono w porównaniu.

## Wspólna galeria motywów

Gotowa gra w `dist/` zawiera galerię, palety i ilustracje z pakietu `@games-chest/ui`. Komplet tych plików generuje `npm run sync:ui` do świeżego katalogu `dist/vendor/games-chest-ui`. Przypięty commit pakietu zapisują `package.json`, `package-lock.json` i manifest publikacji. Pobrany pakiet można sprawdzić poleceniem `npm run check:ui`. `npm run test:gallery` uruchamia test przeglądarkowy po zainstalowaniu przeglądarki poleceniem `npx playwright install chromium`.

## Punktacja i historia

W historii każda lewa zaczyna się od osoby, która wyszła. Kolejne karty widać w kolejności zagrań, od prawej w językach RTL. Nad kartą jest imię gracza, a ✓ oznacza zwycięzcę. Pod kartą meldunku widać również jego wartość.

Pod stołem wykres otwiera punktację, a zegar pokazuje panel „Historia lew”. Historię można włączyć w Opcjach. Gdy jest wyłączona, punktacja zajmuje całą belkę.

Dotknij wybranej części belki lub przeciągnij ją w górę. Panel dopasuje się do treści. W poziomie również wysuwa się w górę od dolnej belki. Dotknij uchwytu, pociągnij go w dół lub naciśnij Escape, żeby wrócić do gry.

W pełnym ekranie panel gry przylega do Punktacji, a belka przejmuje jego dolne narożniki zgodnie z motywem.

## Gracze przy stole

W Ustawieniach opcja „Pokazuj awatary przy stole” przełącza między portretami 24 px i samymi podpisami. Aby zmienić imię lub awatar, wybierz gracza w Ustawieniach. Domyślnie widzisz portrety. Możesz wybrać jeden z dziewięciu portretów lub sześciu rysunków, wczytać zdjęcie albo przywrócić inicjał. Ukrycie portretów zachowuje zdjęcia i dostęp do edycji.

Stół korzysta z modułu `card-table` od Games Chest UI 0.82.0. Funkcja `createCardTableSeat` rozstawia portrety, podpisy i wachlarze kart wokół sukna. Gra przekazuje stawki, liczniki bomb, liczbę zdobytych lew i karty gracza. W trakcie gry ustawiaj `showCount` i przekazuj `value` oraz przetłumaczone `valueLabel`. Licznik zwycięzcy jest celem animacji zbierania lewy i początkiem jej cofania. Przy dwóch graczach przeciwnik zajmuje środek górnego rzędu.

Od Games Chest UI 0.85.1 kwadratowy stół używa `data-gc-card-shape="square"` i `data-gc-split-toolbar` na panelu rozgrywki. W niskim pełnym ekranie belka znajduje się nad ręką. Miejsca S, W i E pozostają stałe w RTL. We dwoje używamy S i N. Po wyborze musika karty odkrywają się w miejscu wybranego stosu.

Wskazówka pod graczem korzysta z `game-prompt` w panelu rozgrywki. Pusty wiersz zachowuje miejsce podczas tury komputera. Dotknięcie komunikatu nadal obsługuje przycisk stołu.

## Kolory kart

Symbole atu i otrzymanej karty dostosowują się do tła motywu oraz wysokiego kontrastu. Na jasnych kartach pozostaje ciemny nadruk. Barwy symboli dobiera Games Chest UI 0.88.0. Testy rozdań uruchom przez `npm run test:suits -- chromium` i `npm run test:suits -- webkit`.

## Wybór musika

Wspólny `card-reveal` pokazuje jeden lub dwa musiki. Przed odkryciem otrzymuje tylko liczbę zakrytych kart, etykietę i dostępną akcję. Odkryty stos zostaje na swoim miejscu. Gra obsługuje wybór, przekazuje fokus na stół i pokazuje małą rezerwę po zabraniu musika. Testy w obu orientacjach z A+ i RTL uruchom przez `npm run test:card-reveal -- chromium` i `npm run test:card-reveal -- webkit`.

## Karty i sterowanie

W Ustawieniach wybierz „Wachlarz” lub „Dwa rzędy”. Suwak „Tempo gry” reguluje przerwy między ruchami komputerów. Normalne tempo zachowuje dotychczasowe przerwy między ruchami.

W niskim poziomym pełnym ekranie opcja „Sterowanie w poziomie” przenosi rękę i górną belkę na wybraną stronę. Stół zajmuje drugą stronę. Po zmianie języka gra zachowuje wybraną stronę na tym urządzeniu.

### Animacje stołu

Rozdawanie, odkrycie i odbiór musika, wymianę, zagranie, zebranie lewy oraz cofanie i przywracanie ruchów obsługuje wspólny moduł `card-motion`. Zakryte musiki widać od rozdania. Wybór staje się dostępny po licytacji. Obrót ekranu przerywa przelot i pokazuje zapisany układ. Wznowienie partii nie powtarza rozdawania. Gra respektuje systemowe ograniczenie animacji.

Testy `npm run test:motion -- chromium` i `npm run test:motion -- webkit` obejmują obie orientacje z A+, polski i arabski, wachlarz i dwa rzędy we wszystkich trzech wariantach gry.

## Chest Coins

W oknie „Moje postępy” znajdziesz saldo Chest Coins (GC), zasady i pięć ostatnich operacji. Za ukończenie partii otrzymasz 200 GC, a za wygraną dodatkowe 100 GC.

Ramka „Szmaragd” kosztuje 500 GC, a „Północ” 1500 GC. Nocne niebo można odblokować za 1000 GC lub zdobyć za osiągnięcie w grze. Saldo jest lokalne i oddzielne dla każdej gry. Monety działają offline. Odtworzenie kopii postępów nie przyznaje monet. Wyczyszczenie danych witryny może usunąć saldo.
