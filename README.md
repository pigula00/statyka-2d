# Statyka 2D – belki, ramy, kratownice

Przeglądarkowa aplikacja do budowania i obliczania płaskich układów prętowych (belki, ramy, kratownice) metodą przemieszczeń (MES). Nie wymaga instalacji – wystarczy otworzyć `index.html`.

## Funkcje

- **Generator** typowych schematów: belki (swobodnie podparta, wspornik, utwierdzona, ze wspornikiem, ciągła, Gerbera), ramy (portalowa, dwuspadowa, trójprzegubowa), kratownice (Pratta, Howe'a, Warrena, dachowa).
- **Rysowanie** prętów ramowych i kratownicowych z przyciąganiem do siatki, podział prętów, przeguby (na końcu pręta, w węźle, przecięcie pręta).
- **Podpory**: utwierdzenie, przegubowa nieprzesuwna, przegubowa przesuwna (pozioma/pionowa), utwierdzenia przesuwne.
- **Obciążenia**: siły skupione (składowe, wartość i kąt, prostopadle lub wzdłuż pręta), momenty w węźle i na pręcie, obciążenia ciągłe równomierne / trójkątne / trapezowe, także na części pręta i przez kilka prętów naraz (przeciągnięcie myszą).
- **Wyniki**: wykresy N, T, M, deformacja, reakcje (także na rysunku modelu), odczyt sił w dowolnym przekroju, tabele, kontrola równowagi.
- **Opis rysunku**: wymiary (ręczne i automatyczne), oznaczenia węzłów literami.
- Zapis/odczyt modelu (.json), eksport do PNG, cofanie/ponawianie.

## Uruchomienie

Otwórz plik `index.html` w przeglądarce. Przykładowa rama: przycisk **Otwórz** → `przyklad_rama.json`.

## Jednostki i znaki

Długości [m], siły [kN], momenty [kNm], E [GPa], A [cm²], I [cm⁴]. Oś Y w górę (Fy = −10 działa w dół), moment dodatni przeciwnie do ruchu wskazówek zegara. N > 0 – rozciąganie, M rysowany po stronie włókien rozciąganych.

## Pliki

- `index.html`, `style.css` – interfejs
- `app.js` – edytor, rysowanie, wykresy, generator
- `solver.js` – obliczenia (metoda przemieszczeń, kondensacja przegubów)
- `przyklad_rama.json` – przykładowy model
