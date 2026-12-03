# Planer 3D – Three.js + Laravel Mix (gotowy do przeniesienia do Laravela)

## Uruchomienie (MAMP Pro)
1. `npm install`
2. MAMP Pro → nowy host (np. `planner.test`), **Document root = folder `public/`**
3. `npm run watch` – przebudowuje `public/js/app.js` przy każdej zmianie w `resources/js`
4. Otwórz `http://planner.test`

| Komenda          | Co robi                                    |
|------------------|--------------------------------------------|
| `npm run dev`    | jednorazowy build developerski             |
| `npm run watch`  | build + obserwowanie zmian                 |
| `npm run watch-poll` | to samo, gdy watch nie łapie zmian (np. dysk sieciowy) |
| `npm run prod`   | build zminifikowany                        |

## Struktura (= struktura Laravela)
```
webpack.mix.js            konfiguracja Mix (jak w Laravelu)
resources/js/app.js       punkt wejścia: montuje Viewer na [data-planner]
resources/js/viewer/      kod 3D niezależny od strony
  Viewer.js               scena, kamera perspektywiczna, OrbitControls, raycast
  plan.js                 geometria planu: punkty -> obrysy ścian (miter join), bez Three.js
  dimensions.js           wymiary: dane (dimensions[]), linie i etykiety tuż nad gruntem
  furniture.js            obiekty (meble): dane i budowa modelu z komponentu
  openings.js             otwory w ścianach (drzwi, okna, przejścia): dane, dopasowanie do ściany, model z komponentu
  wallitems.js            obiekty na ścianie (telewizor, obraz, zasłona, firana): dane, lico, model z komponentu
  components/             komponenty – każdy rodzaj obiektu, otworu i podłogi to osobny katalog (patrz niżej)
    registry.js           automatyczne wykrywanie katalogów komponentów, getComponent / listComponents
    models.js             wczytywanie plików 3D (.glb/.gltf/.obj/.fbx) i dopasowanie do wymiarów
    objects/<typ>/        grupa „Mieszkalne”: sofa, sofa-corner, armchair, chair, wardrobe, bed-single, bed-double,
                          shower, coffee-table, table, pouf, rug-small, rug-medium, rug-large, plant,
                          kitchen-cabinet, vanity-cabinet, cooktop-cabinet, fridge;
                          grupa „Siłownia”: gym-* – 21 urządzeń wydzielonych z Rigged_Gym_Equipment.glb;
                          grupa „Warsztat”: ws-pallet-rack, ws-shelf-rack, ws-workbench, ws-cabinet,
                          ws-tool-trolley, ws-clothing-locker, ws-compartment-locker
    wall-items/<typ>/     na ścianie: tv, picture, curtain, sheer (+ shared.js – tkanina w fałdach, karnisz)
    openings/<typ>/       door-interior, door-entrance, window-single, window-double, window-balcony,
                          window-panoramic, passage (+ shared.js – wspólne bryły drzwi i okien)
    floors/<typ>/         podłogi: 4 rodzaje paneli i 4 rodzaje płytek (+ textures.js – generator tekstur)
  rooms.js                wykrywanie pomieszczeń (obszary zamknięte ścianami)
  editor.js               operacje na danych: punkty, ściany, podział ściany, dociąganie
  ground.js               grunt z kropkami siatki i delikatnym odbiciem lustrzanym (shader + Reflector)
  viewcube.js             ViewCube (CSS 3D): kierunek kamery i szybkie widoki z boków / z góry
  effects.js              post-processing: ambient occlusion (GTAO), tone mapping, MSAA
  textures.js             proceduralna tekstura AO ścian
  walls.js / floors.js    budowanie meshy ścian (z wyciętymi otworami) i podłóg
public/                   Document root (w Laravelu też public/)
  index.html              -> zostanie zastąpiony widokiem Blade
  demo/<slug>/index.html  strony przykładów (demo/dom-parterowy, demo/silownia-srednia …) – GENEROWANE przy buildzie
  data/*.json             przykłady (przełączane w GUI): dom, ściany pod kątem, dom L, siłownia średnia i duża
  data/configurations/    zapisane konfiguracje ({uuid}.json) – odczyt przez ?uuid=… w adresie strony
  api/configurations.php  zapis konfiguracji (POST JSON) – w Laravelu: trasa API
  models/                 pliki 3D komponentów kopiowane przez build (nie edytować)
resources/models/         źródłowe pliki 3D (Rigged_Gym_Equipment.glb – nie trafia do builda)
tools/                    split-gym-equipment.mjs – podział GLB siłowni na komponenty,
                          generate-gym-plans.mjs – plany siłowni z kontrolą kolizji,
                          generate-demo-plans.mjs – hala magazynowa, warsztat, garaż podwójny
  js/app.js               wynik builda (nie commitować)
```

## Format JSON planu
```json
{
  "points": [ { "id": "p1", "x": 0, "z": 0 }, { "id": "p2", "x": 4, "z": 0 } ],
  "walls":  [ { "uuid": "…", "name": "Północna", "points": ["p1", "p2"],
                "thickness": 0.3, "height": 2.7, "side": "internal" } ],
  "rooms":  [ { "uuid": "…", "name": "Pokój 1", "points": ["p1", "p2", "p3", "p4"], "floor": "oak-natural" } ],
  "dimensions": [ { "uuid": "…", "points": ["p1", "p2"], "offset": 0.4 } ],
  "objects": [ { "uuid": "…", "type": "sofa", "name": "Sofa", "x": 2.6, "z": 9.85, "rotation": 180,
                 "width": 2.0, "depth": 0.9, "height": 0.85 } ],
  "openings": [ { "uuid": "…", "type": "window-double", "name": "Okno podwójne", "wall": "<uuid ściany>",
                  "offset": 2.0, "width": 1.5, "height": 1.4, "depth": 0.09, "sill": 0.9 } ],
  "wallItems": [ { "uuid": "…", "type": "tv", "name": "Telewizor", "wall": "<uuid ściany>", "offset": 1.6,
                   "side": "left", "elevation": 0.95, "width": 1.25, "height": 0.72, "depth": 0.06 } ]
}
```
- `points` – punkty planu [m]; ściany i podłogi odwołują się do nich przez `id`.
- `walls[].points` – 2 lub więcej punktów (kilka = ściana łamana). Linia przez punkty to lico ściany.
- `side` – w którą stronę od lica odkładana jest grubość: `internal` (do pomieszczenia, domyślnie)
  albo `external` (na zewnątrz).
  Wnętrze = strona, po której leży pomieszczenie z `rooms`; gdy pomieszczenia są po obu stronach – strona środka planu.
- Ściany ze wspólnym punktem łączone są narożnikiem w punkcie przecięcia lic (miter join), pod dowolnym kątem.
  Ściana przechodząca przez węzeł w linii prostej (T, krzyżówka) zostaje ciągła, pozostałe dochodzą do jej lica.
- `rooms` – **wyliczane automatycznie**: każdy obszar zamknięty ścianami (połączonymi wspólnymi punktami)
  to pomieszczenie z własną podłogą. Zapisane `rooms` służą tylko do zachowania `uuid` i `name`
  (dopasowanie po zbiorze punktów, a po podziale pomieszczenia – po położeniu). Ściany wolnostojące nie tworzą
  pomieszczeń; pomieszczenie stojące wewnątrz innego wycina otwór w jego podłodze.
  `floor` – materiał podłogi: typ komponentu z `components/floors` (bez niego – podłoga domyślna).
- `dimensions` – każdy prezentowany wymiar. `points` – dwa punkty, między którymi mierzymy;
  `offset` [m] – odsunięcie linii wymiarowej od punktów: dodatnie w lewo patrząc od pierwszego punktu do drugiego,
  ujemne w prawo. Każdy odcinek ściany ma jeden wymiar: brakujące są dodawane (domyślnie 40 cm po stronie
  wolnej od grubości), a wymiary odcinków, których już nie ma (np. po podzieleniu ściany), są usuwane.
- `objects` – obiekty na planie. `type` – katalog komponentu z `components/objects` (sofa, sofa narożna, fotel,
  krzesło, szafa, łóżka, prysznic, stolik, stół, pufa, dywany, kwiat, szafki kuchenne i łazienkowa, lodówka). `x`, `z` – środek w rzucie [m]; `rotation` – obrót wokół osi pionowej [°],
  przeciwnie do ruchu wskazówek zegara patrząc z góry (0° = przód obiektu w stronę +z);
  `width` / `depth` / `height` [m] – opcjonalne, domyślne z komponentu (`defaults`).
- `openings` – otwory w ścianach. `type` – katalog komponentu z `components/openings`: `door-interior`
  (drzwi wewnętrzne), `door-entrance` (wejściowe), `window-single`, `window-double`, `window-balcony`,
  `window-panoramic`, `garage-door` (brama segmentowa – dowolne wymiary, np. 250 × 212 cm albo 400 × 450 cm),
  `passage` (przejście bez drzwi).
  `wall` – uuid ściany; `offset` [m] – odległość środka otworu od pierwszego punktu ściany, wzdłuż ściany
  (przy ścianie łamanej – wzdłuż kolejnych odcinków); `width` / `height` [m]; `depth` [m] – głębokość ramy / ościeżnicy;
  `sill` [m] – wysokość dolnej krawędzi nad podłogą (parapet, 0 dla drzwi). Brakujące wymiary – z komponentu. Otwór leży zawsze w jednym odcinku, w części wspólnej obu lic (nie wchodzi
  w narożnik) i nie wychodzi ponad ścianę – po skróceniu ściany `offset` jest poprawiany. Otwory ściany, której nie ma,
  są usuwane; przy podziale ściany otwory za punktem podziału przechodzą do jej drugiej części.

- `wallItems` – obiekty na ścianie. `type` – katalog z `components/wall-items`: `tv`, `picture`, `curtain`, `sheer`.
  `wall`, `offset` – jak w `openings`; `side` – lico: `left` / `right` patrząc od pierwszego punktu ściany do kolejnego;
  `elevation` [m] – dolna krawędź nad podłogą; `width` / `height` [m] – wymiary na ścianie, `depth` – odsunięcie od lica.
  Obiekt mieści się w odcinku ściany i nie wystaje ponad nią; usuwany razem ze ścianą.

## Konfiguracje (zapis i odtwarzanie)
Konfiguracja = cały plan (jak wyżej) + `uuid`, `name`, `savedAt` i `view` – stan widoku:
`{ camera: { position, target }, effects, wallEdges, dimensions: { show, labels }, snap: { enabled, step } }`.
- **Zapisz** (karta „Konfiguracja”) – nadaje `uuid` (przy pierwszym zapisie; kolejne nadpisują tę samą konfigurację),
  wysyła JSON metodą POST na `data-save-url` (`api/configurations.php` → `public/data/configurations/{uuid}.json`)
  i zmienia adres strony na `?uuid={uuid}`. Gdy serwer nie zapisze (np. serwer statyczny bez PHP), konfiguracja
  zostaje w tej przeglądarce (localStorage) i pobiera się plik `{uuid}.json` – wrzucony do `public/data/configurations/`
  działa wszędzie.
- **Adres `?uuid={uuid}`** – przy starcie odczytuje `data-config-url` z `{uuid}` (domyślnie
  `data/configurations/{uuid}.json`), a gdy pliku nie ma – kopię z localStorage; plan, kamera i ustawienia widoku
  wracają do zapisanego stanu. Nieznany `uuid` – komunikat i przykład domyślny.
- **Wczytaj z pliku…** – dowolny zapisany `.json` (konfiguracja albo sam plan).
- Wybór przykładu z listy zaczyna nową konfigurację (następny zapis dostanie nowy `uuid`).
- `api/configurations.php` przyjmuje tylko poprawny UUID (nazwa pliku) i JSON z `walls`, do 5 MB.

## Adresy przykładów (demo)
Każdy przykład ma własny adres: `demo/dom-parterowy`, `demo/sciany-pod-katem`, `demo/dom-w-ksztalcie-l`,
`demo/silownia-srednia`, `demo/silownia-duza`, `demo/hala-magazynowa`, `demo/warsztat`, `demo/garaz-podwojny`,
`demo/pusty-plan` (`demo/` – przykład domyślny).
- **Hala magazynowa** (`warehouse.json`) – hala 30 × 20 m, ściany 7 m, dwie bramy załadunkowe 4 × 4,5 m, świetliki,
  33 regały paletowe 6 m w rzędach z alejkami 2,9 m, strefa kompletacji, biuro i socjal (szafki, kuchnia, stół).
- **Warsztat** (`workshop.json`) – 14 × 10 m, ściany 4 m: hala z bramą 3,5 m, stoły i szafki
  warsztatowe, wózki, regały; magazynek z regałami; szatnia z szafkami BHP, prysznicem i umywalką.
- **Garaż podwójny** (`garage-double.json`) – 7 × 7 m, dwie bramy segmentowe 2,5 m,
  stół warsztatowy, regał, szafka, wózek narzędziowy, drzwi do ogrodu.
Plany generuje `tools/generate-demo-plans.mjs` (kontrola: obiekty w pomieszczeniach, bez kolizji, wolne 80 cm przed
drzwiami i bramami).
Na stronach demo nie ma sekcji „Przykład”. Strony generuje build (`mix.after` w `webpack.mix.js`) z `public/index.html`:
dla każdej opcji z `data-slug` powstaje `public/demo/<slug>/index.html` z `<base href="../../">` i `data-demo="<slug>"`
– działa na każdym serwerze plików, bez przepisywania adresów. Nowy przykład = nowa opcja z `data-slug` + build.
Nieznany slug – 404 serwera. `?uuid=…` działa także na stronach demo (link do konfiguracji wskazuje katalog aplikacji).

## Interfejs
- **Prawy górny róg** – „Przykład” (poza demo) i „Konfiguracja”: nazwa oraz przyciski *Zapisz*, *Wczytaj z pliku*,
  *Kopiuj link* (pełny adres `…/?uuid=…`; aktywny, gdy konfiguracja ma uuid – po zapisie / wczytaniu).
- **Prawa krawędź – tryby** (aktywny jest tylko jeden; ponowny klik albo `Esc` bez zaznaczenia – wyłącza):
  1. *Ściany* (zaznaczanie, przesuwanie, *Rysuj ścianę*, panel ściany), *Okna i drzwi*, *Wymiarowanie* (przeciąganie wymiarów),
  2. *Podłogi* (materiały), *Akcesoria na ścianach*,
  3. *Meble do mieszkania* (`group: 'Mieszkalne'`), *Sprzęt siłowy* (`'Siłownia'`), *Meble warsztatowe* (`'Warsztat'`).
  Tryb decyduje, co można zaznaczać (`viewer.setPickKinds(['object'])` – np. w trybie mebli ściany nie reagują,
  a promień przechodzi przez nie do mebli). Bez aktywnego trybu – obiekty, otwory i akcesoria.
  **Ściany modyfikuje się tylko w trybie *Ściany*** (przeciąganie ściany i punktów, grubość, wysokość, strona, usuwanie,
  rysowanie). W trybach *Okna i drzwi* i *Akcesoria na ścianach* ścianę można tylko zaznaczyć jako cel dodawania –
  bez uchwytów i przesuwania (`viewer.setWallEditing(false)`, opcja `wallEditing`).
- **Lewy dolny róg** (nad przyciskami kamery): *Opcje widoku* – efekty (domyślnie włączone wszystkie poza ambient
  occlusion, mgłą i odbiciem lustrzanym podłoża) i *Pobierz grafikę widoku* (PNG, `viewer.snapshot()`),
  *Ustawienia* – pokazywanie wymiarów, dociąganie do siatki z krokiem, krawędzie ścian, *Spacer*.
- **Zaznaczony obiekt / otwór / akcesorium** – nad nim przyciski *przesuń*, *obróć* (klik = 45°, przeciąganie –
  dowolny kąt; tylko obiekty), *edytuj*, *usuń*. *Edytuj* otwiera okno obok obiektu (przesuwa się z nim i nie wychodzi
  poza widok): nazwa, wymiary, obrót / parapet / wysokość od podłogi, komentarz i link zewnętrzny (tylko `http(s)`,
  bez schematu – dopisywane `https://`). Komentarz i link zapisywane są w JSON (`comment`, `link`) i pokazywane
  w opisie pod kursorem (komentarz skrócony).
- **ViewCube** (prawy dolny róg) – sześcian obraca się razem z kamerą (Przód = strona +z, Prawo = +x).
  Klik w ściankę: kamera płynnie, po łuku wokół celu, ustawia się w tej płaszczyźnie (przód / tył / lewo / prawo –
  lekko z góry, góra – rzut z góry; dół – nieaktywny). Pochylenie sześcianu jest ograniczone do ok. 20–65°, żeby
  górna i boczna ścianka zawsze były klikalne; strzałki pod nim obracają widok o 90° do sąsiedniej strony.
  Narożniki są ścięte – klik w górny narożnik ustawia widok pod kątem, wzdłuż przekątnej sześcianu (z ukosa,
  ok. 35° z góry); dolne narożniki, jak dół, są nieaktywne.
  `viewer.viewFrom('top')`, `viewer.viewFrom('top-front-right')`, `viewer.rotateView(1)`, opcja `viewCube: false`
  wyłącza. W trybie spaceru ukryty.
- **Dwuklik** w obiekt, otwór, akcesorium albo ścianę – kamera płynnie podjeżdża i patrzy na niego
  (akcesoria i otwory – od frontu) – `viewer.focusOn(kind, uuid)`.

## Obsługa w podglądzie
- **Klik w ścianę** (tryb *Ściany*) – zaznaczenie, uchwyty jej punktów i panel: grubość i wysokość (cm), wybór `side`
  (Wewnątrz / Zewnątrz), **Usuń ścianę** (także `Delete`; znikają jej otwory, obiekty na ścianie i nieużywane punkty).
  `viewer.updateWall(uuid, { thickness: 0.25, height: 2.5 })`, `viewer.removeWall(uuid)`. Klik w tło albo `Esc` – odznaczenie.
- **Przeciągnięcie ściany** – przesuwa całą ścianę. Ściana z 2 punktów przesuwa się prostopadle do siebie, łamana – swobodnie.
- **Przeciągnięcie uchwytu** (kropka na końcu zaznaczonej ściany) – przesuwa tylko ten punkt.
  Punkty są wspólne, więc sąsiednie ściany i podłogi dopasowują się same.
- **Dociąganie do siatki** (*Ustawienia*) – włącznik i krok (5 cm – 1 m). Kropki na gruncie pokazują węzły siatki.
  Wyłączone dociąganie = krok 1 cm.
- **Rysuj ścianę** (panel trybu *Ściany*) – klik w puste miejsce zaczyna ścianę w nowym punkcie, klik w istniejący punkt – od tego punktu,
  klik w lico ściany – wstawia w nią punkt (ściana dzieli się na dwie) i zaczyna od niego.
  Kolejne kliknięcia dodają ściany; klik w istniejący punkt lub ścianę kończy ciąg. Gdy ściany zamkną obszar,
  powstaje pomieszczenie z podłogą (także przy podziale istniejącego pomieszczenia). `Esc` przerywa ciąg, drugi `Esc` wychodzi z rysowania.
  Nowe ściany: 20 cm, 2,7 m, `internal`. Przykład „Pusty plan” pozwala zacząć od zera.
- **Opcje widoku** – lista efektów specjalnych, każdy włączany osobno checkboxem (domyślne stany ustala HTML;
  w samym `Viewer` bez opcji wszystkie są wyłączone)
  (`viewer.setEffect('shadows', true)`, `viewer.setEffects({ ao: true, fog: true })`, opcja `effects` w konstruktorze):
  - `shadows` – cienie od słońca, mapa 4096 px dopasowana do planu,
  - `ao` – ambient occlusion (GTAO) na stykach ścian, podłóg i pod meblami, z wygładzaniem krawędzi (MSAA),
  - `wallAO` – tekstura ambient occlusion na ścianach: delikatny cień u podstawy (przy podłodze),
  - `roomLights` – ciepłe światło w każdym pomieszczeniu,
  - `floorPanels` – faktura i połysk podłóg (height map, szorstkość, lakier); pomieszczenia bez wybranego materiału
    dostają panele „Dąb naturalny” (bez efektu: podłogi z materiałem – sam kolor tekstury, bez materiału – jednolite odcienie),
  - `environment` – oświetlenie i odbicia z mapy otoczenia (refleksy na chromie i szkle),
  - `toneMapping` – tone mapping ACES,
  - `fog` – mgła na horyzoncie,
  - `mirror` – delikatne odbicie lustrzane podłoża.
  Bez efektów widok jest najszybszy.
- **Krawędzie ścian** (*Ustawienia*) – domyślnie włączone (`viewer.setWallEdges(false)`, opcja `wallEdges`):
  ciemne linie na krawędziach brył ścian.
- **Grunt** – drobne kropki w węzłach siatki.
- **Przeciąganie tła** – obrót kamery, kółko – zoom do kursora.
- **Wymiarowanie** – długość każdego odcinka ściany (wzdłuż linii odniesienia), czerwone linie tuż nad gruntem.
  Znikają na czas przeciągania ściany lub punktu.
  - *Pokaż wymiary* (*Ustawienia*) – widoczność (`viewer.setShowDimensions(false)`, opcja `dimensions`),
  - tryb *Wymiarowanie* – **przeciągnięcie wymiaru** (linii albo napisu) zmienia jego `offset`
    (z dociąganiem do siatki); poza nim wymiary nie reagują na mysz (`viewer.setDimensionEdit(true)`),
  - wartość wymiaru to tekst leżący na gruncie (płaszczyzna XZ, obraca się tak, żeby był czytelny z kamery);
    checkbox *Wartości wymiarów w etykietach (DIV)* przełącza na etykiety HTML
    (`viewer.setDimensionLabels('html' | 'plane')`, opcja `dimensionLabels`).
- **Okna i drzwi** (tryb) – przyciski aktywne, gdy zaznaczona jest ściana (albo otwór – wtedy do jego ściany).
  Nowy otwór trafia w wolne miejsce najdłuższego odcinka ściany i zostaje zaznaczony (`viewer.addOpening(type)`).
  - klik w otwór – zaznaczenie (ramka, przyciski *przesuń*, *edytuj*, *usuń*; `Delete`),
  - przeciągnięcie otworu (albo przycisku *przesuń*) – ruch wzdłuż ściany z dociąganiem do siatki; gdy kursor
    przejdzie na inną ścianę, otwór przenosi się na nią.
- **Meble do mieszkania / Sprzęt siłowy / Meble warsztatowe** (tryby) – katalog komponentów o danym `group`;
  przycisk wstawia obiekt na środku widoku i go zaznacza.
- **Akcesoria na ścianach** (tryb) – przyciski aktywne, gdy zaznaczona jest ściana (albo otwór / akcesorium). Obiekt
  trafia na środek najdłuższego odcinka, na lico zwrócone do kamery (`viewer.addWallItem('tv')`). W oknie *edytuj*:
  szerokość, wysokość, wysokość od podłogi (cm), *Przenieś na drugą stronę ściany*. Przeciąganie – ruch po licu
  (wzdłuż i w pionie, z dociąganiem do siatki); kursor na innej ścianie albo jej drugim licu przenosi obiekt tam.
- **Spacer** (przycisk z ludzikiem nad przyciskami kamery) – widok z pierwszej osoby na wysokości oczu (1,62 m),
  start w wolnym miejscu najbliżej środka widoku. Klik w widok przechwytuje kursor (rozglądanie samym ruchem myszy;
  bez tego – przeciąganie), `W/S/A/D` lub strzałki – ruch, `Shift` – bieg. Ściany i meble zatrzymują, przez drzwi
  i przejścia da się przejść. `Esc` zwalnia kursor, kolejny `Esc` (albo przycisk) wraca do poprzedniego widoku
  (`viewer.setWalkMode(true)`, zdarzenie `planner:walk`).
- **Podłogi** (tryb) – klik w podłogę zaznacza pomieszczenie (ściany, obiekty i otwory
  nie reagują). Panel pokazuje nazwę, powierzchnię i miniatury materiałów (panele / płytki); klik w miniaturę zmienia
  `floor` pomieszczenia, *Bez materiału* – przywraca domyślną. `Esc` odznacza, drugi `Esc` kończy tryb
  (`viewer.setFloorEdit(true)`, `viewer.selectFloor(uuid)`, `viewer.setRoomFloor(uuid, 'tile-marble')`).
  Deski i płytki układane są wzdłuż dłuższego boku pomieszczenia.
- **Klik w obiekt** – zaznaczenie: ramka (wireframe box), nad obiektem przyciski **przesuń**, **obróć**, **edytuj**, **usuń**.
  - przeciągnięcie obiektu albo przycisku *przesuń* – ruch po gruncie (XZ), środek dociągany do siatki,
  - przeciągnięcie przycisku *obróć* w lewo/prawo – obrót (co 15° przy dociąganiu, co 1° bez), klik – obrót o 45°,
  - *edytuj* – okno obok obiektu: nazwa, wymiary (cm), kąt, komentarz, link; *usuń* (albo klawisz `Delete`).
- Zmiany są tylko w pamięci. Po każdej zmianie kontener dostaje zdarzenie `planner:change` z całym planem
  (`e.detail.data`) – tu w Laravelu podepnie się zapis przez API.

## Komponenty (obiekty, otwory, podłogi)
Każdy rodzaj obiektu, otworu i podłogi to osobny katalog z plikiem `index.js` w
`resources/js/viewer/components/{objects|openings|floors}/<typ>/`. Katalogi są wykrywane automatycznie przy buildzie
(`require.context` w `registry.js`) – **nowy komponent = nowy katalog**; przyciski w GUI powstają same.
Nazwa katalogu to `type` zapisywany w JSON.

```js
// components/objects/armchair/index.js
import model from './model.glb';           // opcjonalnie: plik 3D w tym samym katalogu

export default {
  name: 'Fotel',                           // nazwa w GUI
  order: 85,                               // kolejność przycisków
  defaults: { width: 0.8, height: 0.9, depth: 0.85 },   // domyślne wymiary [m]
  model,                                   // albo { url: model, fit: 'contain', rotation: 90 }
  build(group, { width, height, depth }) { /* domyślna grupa brył (gdy brak pliku albo się nie wczyta) */ },
};
```
- **Obiekty** – `defaults: { width, height, depth }`; model w układzie: x – szerokość, z – głębokość (przód = +z),
  y – wysokość od podłogi, środek w (0, 0).
- **Obiekty na ścianie** – `defaults: { width, height, depth, elevation }`; model w układzie: x wzdłuż ściany
  (środek = 0), y od dolnej krawędzi, z od lica (0) w stronę pomieszczenia (`depth`).
- **Otwory** – `defaults: { width, height, depth, sill }`, `depth` – głębokość ramy / ościeżnicy;
  `build(group, ctx)` dostaje `{ width, height, depth, y0, y1, zc, wallDepth }` (bryły do użycia: `openings/shared.js`).
  Plik 3D otworu jest dopasowany do światła otworu (szerokość × wysokość) i głębokości, w środku grubości ściany.
- **Podłogi** – `defaults: { width, height, depth }` = wymiary jednej deski / płytki (szer. × dł.) i grubość,
  `group` – grupa w GUI (`Panele`, `Płytki`), `texture` – parametry generatora (`components/floors/textures.js`),
  `finish` – wykończenie (`clearcoat`, `clearcoatRoughness`, `bumpScale`). Zamiast generatora można podać obrazy:
  `maps: { map, bumpMap, roughnessMap, normalMap, size: [szer., dł.] }` (importy plików z katalogu komponentu,
  `size` – ile metrów pokrywa jeden obraz).
- **Pliki 3D**: `.glb` (zalecany – jeden plik z teksturami), `.gltf`, `.obj`, `.fbx`. Model jest dopasowany do
  wymiarów (`fit: 'stretch'` – dokładnie, `'contain'` – bez zniekształceń), wyśrodkowany i postawiony na podłodze;
  `rotation` [°] obraca plik, gdy jego przód nie patrzy w +z. Plik wczytuje się raz i jest współdzielony; do czasu
  wczytania (albo gdy się nie wczyta – ostrzeżenie w konsoli) widać domyślną bryłę z `build()`.
  Przykład: `components/objects/pouf/` (Pufa – `model.glb`).
- Import pliku 3D obsługuje reguła w `webpack.mix.js` (pliki trafiają do `public/models/`) –
  przy migracji przenieś ją do `webpack.mix.js` Laravela.
- `group` – grupa w „Dodaj obiekt” (przyciski grup tworzone w kolejności pierwszego komponentu grupy).
- **Urządzenia siłowni** (`objects/gym-*`) – wydzielone skryptem `tools/split-gym-equipment.mjs` z
  `resources/models/Rigged_Gym_Equipment.glb` (62 MB, 221 części bez szkieletu): części przypisane do urządzeń po
  nazwach (np. `leg_press_machine*`) i położeniu (ciężarki, rolki, sworznie, gryfy – do urządzenia, w którego obrysie
  leżą), model wyśrodkowany i postawiony na podłodze, tekstury JPEG 1024 px → 0,3–1,1 MB na urządzenie (razem 15 MB).
  `defaults` to rzeczywiste wymiary modelu. Plany `gym-medium.json` / `gym-large.json` generuje
  `tools/generate-gym-plans.mjs` (kontrola: urządzenia w pomieszczeniu i bez kolizji).
- Komponent można też dodać w czasie działania: `registerComponent('object', { type: 'armchair', ... })`.

## Zasady, które ułatwiają migrację
- **Kod 3D nie zna strony.** `Viewer` dostaje kontener i opcje; nie szuka elementów w DOM globalnie.
- **Adresy i ustawienia przychodzą z HTML** (`data-src`, opcje selecta `data-planner-plans`), nie są wpisane w JS.
- **Komunikacja na zewnątrz przez zdarzenia DOM** (`planner:hover`, `planner:select`, `planner:select-object`, `planner:select-opening`, `planner:select-wall-item`, `planner:select-floor`, `planner:walk`, `planner:change`, `planner:tool`), więc łatwo to podpiąć pod Blade, Alpine albo Livewire.
- **Dane tylko przez `fetch(JSON)`.** Format JSON = przyszły format odpowiedzi API.

## Migracja do Laravela (Laravel z Mix)
1. Skopiuj `resources/js/viewer/` (razem z `components/`) i `resources/js/app.js` do projektu Laravel.
   Jeśli Laravel ma już własne `app.js`, dodaj w nim: `import './planner';` (i przemianuj ten plik na `planner.js`).
2. `npm install three` w projekcie Laravel.
3. `webpack.mix.js` Laravela ma już `mix.js('resources/js/app.js', 'public/js')`. Dopisz `.version()`, jeśli go brak,
   i blok `mix.webpackConfig({ module: { rules: [...] } })` dla plików 3D z tego projektu.
4. Zamień `public/index.html` na widok `resources/views/planner.blade.php`:
   ```blade
   <div class="planner" data-planner
        data-src="{{ route('api.plans.show', $plan) }}"></div>
   <div class="planner-hover" data-planner-hover></div>
   <script src="{{ mix('js/app.js') }}"></script>
   ```
5. Zapis konfiguracji: zamień `api/configurations.php` na trasę (np. `Route::post('/api/configurations', …)`) i ustaw
   `data-save-url` / `data-config-url` w widoku Blade (np. `route('api.configurations.show', '{uuid}')`).
6. Endpoint zwraca ten sam JSON co `public/data/walls.json`, np.:
   ```php
   Route::get('/api/plans/{plan}', fn (Plan $plan) => $plan->data)->name('api.plans.show');
   ```

## Uwaga: przypięty webpack
`package.json` ma `"overrides": { "webpack": "5.104.1" }`. Nowsze webpacki (5.106+) psują Laravel Mix 6:
brakuje w nich `SizeFormatHelpers`, a ProgressPlugin ma nowy schemat opcji.
Tę samą linię `overrides` przenieś do `package.json` w Laravelu.
