# Fazy snu z opaski

Tu powstaje mała sieć neuronowa (dokładniej: trzy, uśrednione), która z tętna, odstępów między uderzeniami serca i ruchu nadgarstka szacuje fazy snu: czuwanie, sen lekki, głęboki i REM. W aplikacji na Androida działa na samym telefonie ([sleep_stages.dart](../../apps/mobile/lib/domain/sleep_stages.dart)). Uczyła się na nocach osób, które miały wtedy na głowie elektrody, czyli metodę odniesienia.

To oszacowanie, a nie badanie snu. Na opasce WHOOP nikt go jeszcze nie sprawdził.

## Na ile się myli

- U 69 zdrowych osób, których sieć nie znała, zgadzała się z badaniem snu przez **76–83% czasu**, zależnie od zbioru. Ludzie, którzy opisują takie badania, zgadzają się ze sobą przez około 88%.
- Długość snu myliła średnio o 12 minut, REM o 17, a sen głęboki o 26. Początek i koniec nocy były przy tym znane.
- **Sen głęboki jest najmniej pewny.** W dwóch z trzech zbiorów sieć widziała go o około 20 minut za dużo.

**Zgodność** to część nocy opisana tak samo jak w badaniu. Noc jest podzielona na półminuty, a każda z nich to czuwanie, sen lekki, głęboki albo REM. **Kappa** odejmuje od tego zgodność z przypadku: 0 to zgadywanie, 1 to pełna zgoda. **Minuty** to średni błąd w jednej nocy, a w nawiasie, o ile sieć średnio zawyża (+) albo zaniża (−).

### Osoby odłożone do sprawdzenia

Zdrowi dorośli z trzech badań. Sieci nie uczyły się na nich i niczego według nich nie wybieraliśmy. Zostały zapytane raz, na samym końcu.

| Zbiór | Co widzi sieć | Noce | Zgodność | Kappa | Długość snu | Głęboki | REM |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DOD-H | EKG | 25 | 83% | 0,72 | 12 (+6) | 28 (+19) | 12 (+2) |
| AAUWSS | fala tętna i ruch z nadgarstka (Empatica E4) | 13 | 81% | 0,71 | 11 (+4) | 15 (−1) | 11 (−4) |
| sleep-accel | samo tętno i ruch z Apple Watch | 31 | 76% | 0,61 | 13 (−9) | 28 (+21) | 24 (+1) |

Ile można wymagać: w DOD-H te same noce opisało pięć osób. Każda z nich zgadzała się z resztą średnio przez 88% czasu (kappa 0,80), a minuty liczyła inaczej o 21 w śnie głębokim i o 12 w REM (`people.py`).

Te same osoby, gdy sieć dostaje mniej (kappa):

| Co widzi sieć | DOD-H | AAUWSS | sleep-accel |
| --- | --- | --- | --- |
| Wszystko, co jest w zbiorze | 0,72 | 0,71 | 0,61 |
| Bez ruchu | – | 0,71 | 0,61 |
| Samo tętno co sekundę, bez odstępów i ruchu | 0,71 | 0,65 | 0,61 |
| Zgubione 40% uderzeń | 0,68 | 0,68 | – |
| Zgubione 70% uderzeń | 0,54 | – | – |

### Całe laboratoria, których sieć nie widziała

Dla każdego zbioru osobna sieć, która uczyła się na wszystkich pozostałych. To jedna sieć, a nie trzy, więc wynik jest odrobinę gorszy niż w telefonie.

| Zbiór | Noce | Zgodność | Kappa | Długość snu | Głęboki | REM |
| --- | --- | --- | --- | --- | --- | --- |
| HMC | 147 | 75% | 0,62 | 21 (−3) | 33 (−26) | 17 (+6) |
| PSGWatch | 31 | 75% | 0,60 | 37 (+36) | 22 (+19) | 35 (+35) |
| COVISLEEP | 88 | 74% | 0,61 | 28 (+22) | 29 (−20) | 19 (+9) |
| BIDSleep | 252 | 66% | 0,49 | 27 (−24) | 28 (−18) | 36 (−29) |
| BOAS | 108 | 68% | 0,47 | 26 (−22) | 67 (+67) | 16 (+4) |

Te wyniki są słabsze niż u osób odłożonych do sprawdzenia. Są tu pacjenci, słabsze czujniki i noce w domu, a każde laboratorium opisuje sen trochę inaczej. Dwa wiersze wymagają wyjaśnienia:

- **BOAS:** opis tego laboratorium zawiera bardzo mało snu głębokiego, około 4% całego snu, gdy w pozostałych zbiorach jest go 14–27%. Sieć widzi go tam o godzinę za dużo.
- **BIDSleep:** zna tylko tętno uśrednione przez zegarek, bez odstępów między uderzeniami. To najmniej, z czego sieć potrafi skorzystać.

### Cała droga telefonu

Powyżej początek i koniec nocy były znane. Telefon musi je najpierw znaleźć sam, w ruchu nadgarstka. Tu liczy się więc także ten błąd, a obok widać długość snu liczoną bez sieci, z samego leżenia bez ruchu.

| Zbiór | Noce | Sen z samego leżenia | Sen z siecią | Głęboki | REM |
| --- | --- | --- | --- | --- | --- |
| AAUWSS | 11 | 124 (−118) | 124 (−119) | 29 (−21) | 32 (−29) |
| sleep-accel | 24 | 21 (−8) | 9 (−7) | 28 (+19) | 23 (+6) |
| PSGWatch | 21 | 44 (+7) | 27 (+16) | 22 (+16) | 24 (+24) |
| BIDSleep | 191 | 30 (−25) | 24 (−21) | 29 (−24) | 34 (−28) |

W AAUWSS telefon zgubiłby dwie godziny snu, ale nie z winy sieci. Empatica E4 zapisuje ruch skokami co 1/64 g, dużo grubiej niż pozostałe czujniki. Gdy ręka leży, reguła szukająca nocy widzi dokładne zero, a jeden taki skok bierze za ruch i kończy noc za wcześnie. Niczego pod ten zbiór nie poprawialiśmy. Opaska, która zapisywałaby ruch równie grubo, miałaby ten sam kłopot.

AAUWSS i sleep-accel to osoby odłożone do sprawdzenia, a PSGWatch i BIDSleep pytaliśmy sieci, które ich nie widziały. Nie ma tu nocy, w których brakuje ponad 5% zapisu ruchu albo ponad 15 minut opisu.

### Co z tego wynika

- **Długości snu można ufać najbardziej.** W trzech z czterech zbiorów sieć myli się w niej mniej niż samo leżenie bez ruchu (PSGWatch: 27 zamiast 44 minut, sleep-accel: 9 zamiast 21). Noce tej samej osoby też odróżnia dobrze: w BIDSleep i BOAS korelacja wynosi 0,93 i 0,92.
- **REM jest pośrodku.** Noce tej samej osoby odróżnia słabiej (0,52 i 0,64).
- **Zmiany snu głębokiego z nocy na noc lepiej nie brać poważnie.** U tej samej osoby sieć prawie nie odróżnia nocy, w której było go więcej, od tej, w której było go mniej (0,29 i −0,12).
- **Najwięcej daje serce, a nie ruch.** Bez ruchu wynik prawie się nie zmienia. Ruch jest potrzebny głównie po to, żeby znaleźć początek i koniec nocy.
- **Odstępy między uderzeniami pomagają, ale sieć radzi sobie bez części z nich.** Gdyby opaska je wygładzała (średnia z pięciu), kappa spadłaby o mniej niż 0,02, a po zaokrągleniu do 32 ms o mniej niż 0,01.

### Czego nie wiemy

- Nikt nie porównał tych faz z badaniem snu na opasce WHOOP. Jej czujnik może gubić inne uderzenia niż te, na których sieć się uczyła.
- Uczyły się na nocach dorosłych. U dzieci i nastolatków sen wygląda inaczej.
- Nierówny rytm serca (na przykład migotanie przedsionków), rozrusznik i leki zwalniające serce zmieniają to, z czego sieć czyta fazy. Nikt nie sprawdził, co wtedy mówi.
- Drzemek i snu w dzień nie sprawdzaliśmy.

## Z czego się uczyła

Z 1646 nocy 1417 osób z ośmiu otwartych zbiorów. W siedmiu z nich sen mierzono pełnym badaniem w nocy (polisomnografią), a fazy opisywał człowiek. W BIDSleep osoby spały w domu w opasce z elektrodami na głowie, a jej opis poprawiał specjalista.

| Zbiór | Kto | Noce (osoby) | Serce | Ruch |
| --- | --- | --- | --- | --- |
| CinC 2018 | pacjenci z badań w kierunku zaburzeń snu | 980 | EKG | – |
| BIDSleep | zdrowi dorośli, w domu | 252 (47) | samo tętno z Apple Watch | nadgarstek |
| HMC | pacjenci skierowani na badanie snu | 147 | EKG | – |
| BOAS | osoby z ogółu | 108 (84) | fala tętna z czoła i z palca | czoło |
| COVISLEEP | osoby z przewlekłą bezsennością | 88 | EKG i fala tętna z palca | klatka piersiowa |
| PSGWatch | zdrowi dorośli | 31 | EKG | oba nadgarstki |
| UCDDB | pacjenci z podejrzeniem bezdechu | 25 | EKG | – |
| CAP | zdrowe osoby | 15 | EKG | – |

Nie liczą się noce bez sygnału z serca, z mniej niż dwiema godzinami snu albo takie, w których uderzenia udało się znaleźć przez mniej niż 60% czasu. Cztery noce pominęliśmy osobno (`LEFT_OUT` w `nights.py`): jedna jest w zbiorze drugi raz pod inną nazwą, a w trzech opis faz najwyraźniej należy do innej nocy. Z 458 nocy znamy też ruch.

Większość tych osób to pacjenci. Dlatego na koniec sieć przejmuje zwyczaje opisywania z trzech zbiorów osób bez zaburzeń snu (`--settle bids,cap,psgw`).

## Jak działa

1. **Wszystko w postaci z opaski.** Opaska zapisuje co sekundę tętno, najwyżej cztery odstępy między uderzeniami i to, gdzie jest dół. Każde nagranie z laboratorium sprowadzamy najpierw do tej postaci (`beats.py`, `strapform.py`), żeby sieć uczyła się na tym, co dostanie w telefonie.
2. **Siedem liczb co pół sekundy.** Tętno od uderzenia do uderzenia, jego szybkie wahania, tętno uśrednione i obroty ręki, a obok nich to, czy w ogóle były znane. Tętno jest odniesione do tej samej nocy, więc nie ma znaczenia, czy ktoś ma zwykle 48, czy 68.
3. **Trzy sieci** (`model.py`). W każdej cztery bloki splotów ściskają pół minuty do 64 liczb, a dwie warstwy GRU czytają je przez całą noc w obie strony. Wszystkie trzy mają tę samą budowę i te same dane, a różni je tylko losowy początek. Liczy się średnia z tego, co mówią: zwykle myli się trochę mniej niż jedna z nich. Jedna ma około 322 tysięcy wag, a cały plik 1,9 MB.
4. **Psucie danych w treningu** (`nights.py`). Czujnik na nadgarstku gubi uderzenia i myli się o milisekundy. W treningu robimy to samo z dokładnymi uderzeniami z EKG.
5. **Zwyczaje laboratoriów.** Jedno widzi więcej snu głębokiego, inne mniej. Sieć uczy się tego osobno, jako jednej liczby na fazę, żeby nie brać zwyczaju za sen.
6. **Minuty to suma prawdopodobieństw.** Gdy pół minuty jest w 60% snem lekkim, a w 40% głębokim, do każdej fazy trafia jej część. Takie sumy są bliższe prawdy niż liczenie samej najpewniejszej fazy.

Kiedy noc się zaczęła i skończyła, mówi dalej reguła van Heesa i innych ([2018](https://doi.org/10.1038/s41598-018-31266-z)): nadgarstek długo się nie obraca. Sieć mówi, co działo się w środku. Gdy tętno było znane przez mniej niż 60% nocy, faz nie ma.

## Jak powtórzyć

Potrzebny jest Python 3.13 i karta graficzna z CUDA (wystarczy 8 GB pamięci). Nagrania to razem 320 GB pobierania, ale na dysku zostaje z nich około 27 GB: serce, ruch i fazy. Trafiają do `data/`, którego git nie widzi. Inne miejsce wskaże zmienna `STAGES_DATA`.

```sh
python -m venv venv && . venv/bin/activate && pip install -r requirements.txt

# Nagrania. Przerwane pobieranie można zacząć od nowa: to, co już jest, zostaje.
# Serwer PSGWatch przestaje odpowiadać, gdy ktoś bierze naraz za dużo.
for set in cinc boas hmc cap ucddb bids covi; do python fetch.py $set; done
python fetch.py psgw --workers 2 --rate 7

# Każda noc jako jeden mały plik: uderzenia serca, ruch i fazy.
python build.py cinc boas hmc cap ucddb bids covi psgw

# Czy zegar czujnika i zegar laboratorium mówiły to samo. Pytamy sieci, które tych nocy nie widziały.
for set in covi bids psgw; do python train.py out_$set --leave-out $set; done
python align.py out_covi,out_bids,out_psgw covi bids psgw

# Trzy sieci na wszystkich nocach i plik dla aplikacji, razem z przypadkiem do jej testu.
for seed in 0 1 2; do python train.py stages$seed --seed $seed --settle bids,cap,psgw; done
python export.py stages0,stages1,stages2 ../../apps/mobile/assets/sleep/stages.bin ../../apps/mobile/test/fixtures/stages.json

# Na koniec, raz, noce odłożone do sprawdzenia.
for set in dodh aau accel; do python fetch.py $set; done
python build.py dodh aau accel
python evaluate.py stages0,stages1,stages2 dodh aau accel
python evaluate.py stages0,stages1,stages2 aau accel --wrist
python people.py
```

Na NixOS paczki z pip potrzebują jeszcze `LD_LIBRARY_PATH` z `libstdc++`, `zlib` i sterownikiem karty (`/run/opengl-driver/lib`).

Po nowym treningu: `sleep_stages_test.dart` sprawdza, czy telefon liczy to samo co Python. Popraw też liczby w tym pliku, w głównym README i w `nights.evidence.own`.

**Zasada:** DOD-H, AAUWSS i sleep-accel służą tylko do sprawdzenia. Kto wybierze według nich choćby jedno ustawienie, ten nie ma już na czym sprawdzić wyniku. Do wybierania służą `--fold` (osoby odłożone z każdego zbioru) i `--leave-out` (całe odłożone laboratorium).

## Skąd dane

Wszystkie zbiory są otwarte, a ich licencje pozwalają z nich korzystać także do czegoś takiego, jeśli poda się źródło. Nagrań tu nie ma. Dziękujemy ich autorom i osobom, które oddały swoje noce nauce.

- **CinC 2018** (ODC-By 1.0): Ghassemi M.M. i in. (2018). You Snooze, You Win: the PhysioNet/Computing in Cardiology Challenge 2018. [10.22489/CinC.2018.049](https://doi.org/10.22489/CinC.2018.049), dane: [10.13026/6phb-r450](https://doi.org/10.13026/6phb-r450).
- **BIDSleep** (ODC-By 1.0): Song T., Zhang Y., Zhou Z., Dutta J. (2026), wersja 1.0.1. [10.13026/rees-1092](https://doi.org/10.13026/rees-1092).
- **HMC** (CC BY 4.0): Alvarez-Estevez D., Rijsman R.M. (2021). Inter-database validation of a deep learning approach for automatic sleep scoring. PLOS ONE 16(8):e0256111. [10.1371/journal.pone.0256111](https://doi.org/10.1371/journal.pone.0256111), dane, wersja 1.1: [10.13026/t79q-fr32](https://doi.org/10.13026/t79q-fr32).
- **BOAS** (CC0): López-Larraz E., Sierra-Torralba M., Clemente S., Fierro G., Oriol D., Minguez J., Montesano L., Klinzing J.G., wersja 1.1.3. [10.18112/openneuro.ds005555.v1.1.3](https://doi.org/10.18112/openneuro.ds005555.v1.1.3).
- **COVISLEEP** (CC BY 4.0): Lerogeron H. i in. (2024). [10.5281/zenodo.10527276](https://doi.org/10.5281/zenodo.10527276).
- **PSGWatch** (CC BY 4.0): Biegański P., Duszyk-Bogorodzka A., Wołyńczyk-Gmaj D., Gmaj B., Durka P. (2026). Scientific Reports 16:17878. [10.1038/s41598-026-45568-0](https://doi.org/10.1038/s41598-026-45568-0), dane: [10.58132/DCQYO1](https://doi.org/10.58132/DCQYO1).
- **UCDDB** (ODC-By 1.0): St. Vincent's University Hospital / University College Dublin Sleep Apnea Database. [10.13026/C26C7D](https://doi.org/10.13026/C26C7D).
- **CAP** (ODC-By 1.0): Terzano M.G. i in. (2001). Atlas, rules, and recording techniques for the scoring of cyclic alternating pattern (CAP) in human sleep. Sleep Medicine 2(6):537–553. [10.1016/S1389-9457(01)00149-6](https://doi.org/10.1016/S1389-9457(01)00149-6), dane: [10.13026/C2VC79](https://doi.org/10.13026/C2VC79).
- **DOD-H** (MIT): Guillot A., Sauvet F., During E.H., Thorey V. (2020). Dreem Open Datasets: Multi-Scored Sleep Datasets to Compare Human and Automated Sleep Staging. IEEE TNSRE 28(9):1955–1965. [10.1109/TNSRE.2020.3011181](https://doi.org/10.1109/TNSRE.2020.3011181), dane: [10.5281/zenodo.15900394](https://doi.org/10.5281/zenodo.15900394).
- **AAUWSS** (CC BY 4.0): Djanian S., Nielsen T.D., Nielsen S.H., Bruun A. (2026). Towards real-time sleep stage classification: a deep learning approach leveraging PPG and ECG. Physiological Measurement 47(4):045007. [10.1088/1361-6579/ae5458](https://doi.org/10.1088/1361-6579/ae5458), dane: [10.5281/zenodo.16919071](https://doi.org/10.5281/zenodo.16919071).
- **sleep-accel** (ODC-By 1.0): Walch O., Huang Y., Forger D., Goldstein C. (2019). Sleep stage prediction with raw acceleration and photoplethysmography heart rate data derived from a consumer wearable device. Sleep 42(12):zsz180. [10.1093/sleep/zsz180](https://doi.org/10.1093/sleep/zsz180), dane: [10.13026/hmhs-py35](https://doi.org/10.13026/hmhs-py35).

CinC, BIDSleep, HMC, UCDDB, CAP i sleep-accel udostępnia PhysioNet: Pollard T. i in. (2026). PhysioNet as a global platform for biomedical research. Nature Health 1(8):792–795. [10.1038/s44360-026-00096-z](https://doi.org/10.1038/s44360-026-00096-z).

Uderzenia serca w EKG znajduje [SleepECG](https://doi.org/10.21105/joss.05411) (Brunner C., Hofer F. 2023, BSD-3). Ten sam projekt ma też gotowe sieci do faz snu. Nie korzystamy z nich.
