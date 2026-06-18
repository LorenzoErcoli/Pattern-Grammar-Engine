# Stato del progetto - Pattern Grammar Engine

Aggiornato: 11 giugno 2026

## 1. Scopo

Il progetto studia come trasformare un SVG di riferimento in una grammatica
geometrica parametrica. Il primo caso studio e un pattern cannage composto da
un unico filo continuo.

L'obiettivo non e riprodurre l'elenco originale dei punti, ma separare:

1. evidenza geometrica estratta dall'SVG;
2. regole dedotte;
3. generazione procedurale di una nuova geometria.

La grammatica concettuale e:

```txt
MODULE + GRID RULE + OFFSET RULE + CONNECTOR RULE + BOUNDARY RULE opzionale
```

## 2. Stato sintetico

Il prototipo e funzionante per il caso cannage corrente.

- Analizza SVG composti da `path`, `polyline`, `polygon` e `line`.
- Stima passo X, passo Y, offset alternato, modulo locale e ricorrenze.
- Genera un pattern cannage parametrico senza riutilizzare i punti sorgente.
- Mantiene tutta la geometria generata in una sola `polyline` continua.
- Espone una UI web con anteprima live ed esportazione SVG in millimetri.
- Dispone di 12 test automatici relativi a parsing, analisi e generazione.

Il sistema non e ancora un riconoscitore generale di grammatiche SVG. La
deduzione della griglia e generica solo in parte, mentre la grammatica di
generazione cannage e attualmente codificata esplicitamente.

## 3. Regola geometrica cannage implementata

### Griglia di riferimento

Valori dedotti e usati come default:

```txt
stepX   = 5.2 mm
stepY   = 12 mm
offsetY = 6 mm
```

Le colonne adiacenti sono sfalsate verticalmente di `offsetY`.

### Topologia del filo

L'output e una sola linea continua. Il percorso:

1. scende lungo una colonna creando un micro zig-zag verticale per cella;
2. si collega alla colonna successiva;
3. risale sulla nuova colonna creando i gruppi di zig-zag orizzontali;
4. ogni gruppo orizzontale si estende verso sinistra ed e centrato sulla
   colonna verticale precedente;
5. raggiunta la parte alta, il percorso torna a scendere sulla stessa nuova
   colonna con i micro zig-zag verticali;
6. la sequenza continua sulle colonne successive.

Quando cambia `stepX`, cambia automaticamente anche il rientro a sinistra del
gruppo orizzontale, in modo che il suo centro continui a coincidere con il
centro della colonna precedente.

### Modulo verticale

Il micro zig-zag verticale ha:

- larghezza controllata da `verticalZigzagWidth`;
- numero di passaggi controllato da `verticalZigzagPasses`;
- lunghezza derivata dalla distanza centro-centro dei gruppi orizzontali;
- una piccola sovrapposizione oltre la cella per entrare nei gruppi adiacenti.

### Modulo orizzontale

Il gruppo di zig-zag orizzontale ha:

- larghezza controllata da `horizontalZigzagWidth`;
- altezza geometrica esatta controllata da `horizontalZigzagHeight`;
- numero di passaggi controllato da `horizontalZigzagPasses`;
- distanza centro-centro controllata da `horizontalZigzagSpacing`.

I passaggi sono distribuiti uniformemente nell'altezza dichiarata. Il tratto
visibile puo risultare piu alto della linea centrale per effetto dello
`strokeWidth`.

## 4. Architettura

```txt
src/
  analyzer/
    parseSvg.ts           parser SVG leggero
    extractPoints.ts      estrazione punti e path endpoint
    detectGrid.ts         stima dei periodi X/Y
    detectModule.ts       punti frequenti modulo-griglia
    analyzeRepetition.ts  distanze e angoli ricorrenti
    detectTraversal.ts    classi e sequenze orientate
    index.ts              analyzeSvg()

  grammar/
    types.ts              contratti pubblici
    patternGrammar.ts     risoluzione parametri/default

  generator/
    generateModule.ts     fasi verticale e orizzontale
    generateConnector.ts  raccordo continuo tra fasi
    generatePattern.ts    costruzione percorso completo

  exporter/
    svgExporter.ts        SVG puro in millimetri

  index.ts                API pubblica
  cli.ts                  comandi analyze/generate
  webServer.ts            server UI e API /api/generate

web/
  index.html
  app.js
  style.css

test/
  pattern.test.ts
```

## 5. Flusso di analisi

`analyzeSvg(svgFilePath)` esegue:

1. lettura del file e parsing degli elementi supportati;
2. estrazione e appiattimento dei punti;
3. calcolo del bounding box;
4. ricerca di differenze ricorrenti sugli assi X e Y;
5. scelta euristica di `stepX` e `stepY`;
6. impostazione di `offsetY = stepY / 2`;
7. riduzione dei punti modulo griglia per stimare il modulo locale;
8. analisi di distanze, angoli, classi di segmento e sequenze ricorrenti;
9. produzione di un `PatternAnalysis` JSON.

L'analisi fornisce evidenze e stime. Non costruisce ancora automaticamente la
grammatica cannage completa usata dal generatore.

## 6. Flusso di generazione

`generatePattern(config)`:

1. risolve parametri espliciti, valori dedotti e default;
2. calcola righe e colonne, anche da dimensioni totali richieste;
3. genera alternativamente moduli verticali e orizzontali;
4. aggiunge raccordi tra le fasi;
5. conserva tutti i punti in un solo percorso;
6. trasla e scala la geometria;
7. esporta un SVG con dimensioni, `viewBox` e `strokeWidth` in millimetri;
8. incorpora nel tag `metadata` grammatica e topologia usate.

## 7. Parametri pubblici principali

| Parametro | Significato |
|---|---|
| `totalWidth`, `totalHeight` | dimensione fisica finale in mm |
| `columns`, `rows` | dimensione logica della griglia |
| `stepX` | distanza tra colonne |
| `offsetY` | sfasamento verticale delle colonne alternate |
| `horizontalZigzagWidth` | larghezza del gruppo orizzontale |
| `horizontalZigzagHeight` | altezza esatta della sua linea centrale |
| `horizontalZigzagPasses` | densita come numero di passaggi orizzontali |
| `horizontalZigzagSpacing` | distanza centro-centro tra gruppi orizzontali |
| `verticalZigzagWidth` | larghezza del micro zig-zag verticale |
| `verticalZigzagPasses` | densita come numero di passaggi verticali |
| `strokeWidth` | spessore visivo del filo |
| `scale` | scala geometrica globale |
| `useConnectors` | abilita i raccordi continui |
| `sourceAnalysis` | usa alcune stime ottenute dall'SVG sorgente |

## 8. Uso

Prerequisito: Node.js con supporto a `--experimental-strip-types`.

```powershell
cd C:\Users\l.ercoli\Documents\GitHub\pattern-grammar-engine
npm test
npm run analyze
npm run generate
npm run web
```

Interfaccia web:

```txt
http://127.0.0.1:4173
```

## 9. Test coperti

- lettura di `viewBox` e `polyline`;
- estrazione endpoint da comandi path assoluti e relativi;
- analisi del file sorgente;
- generazione di una sola polilinea continua 5x5;
- forma e sovrapposizione del micro zig-zag verticale;
- vicinanza e sfasamento delle colonne;
- relazione fra spaziatura orizzontale e lunghezza verticale;
- direzione e centro dei passaggi orizzontali;
- dipendenza del rientro orizzontale da `stepX`;
- parametrizzazione di dimensioni e densita;
- altezza esatta del gruppo orizzontale;
- esportazione con dimensione totale esatta in mm.

## 10. Limiti e rischi noti

### Analisi SVG

- Il parser e intenzionalmente leggero e basato su espressioni regolari.
- Non applica trasformazioni SVG come `transform`, gruppi o matrici.
- Per curve Bezier e archi estrae solo gli endpoint, senza campionare la curva.
- Non interpreta unita fisiche, stili, stroke, clip path o maschere.
- L'appiattimento di piu geometrie puo introdurre segmenti virtuali tra un
  elemento e il successivo durante l'analisi delle ricorrenze.
- La scelta della griglia usa soglie tarate sul cannage corrente.
- `offsetY` e assunto pari a meta di `stepY`, non realmente dedotto.
- Il connettore riportato dall'analisi e sintetico.

### Generazione

- La grammatica cannage e implementata nel codice, non dedotta integralmente.
- `sourceAnalysis` influenza soprattutto la griglia; non ricostruisce da solo
  larghezze, densita e topologia del modulo.
- I raccordi garantiscono continuita geometrica, ma non modellano ancora in
  modo esplicito semantiche sopra/sotto dell'intreccio.
- Le dimensioni totali definiscono il canvas esatto e generano celle extra;
  non esiste ancora una vera boundary rule o un ritaglio geometrico.
- Parametri estremi possono produrre sovrapposizioni o geometrie incoerenti:
  mancano vincoli e validazione fra parametri dipendenti.
- L'export usa sempre colore e stile di tratto codificati nell'exporter.

### Progetto

- Non esiste ancora una pipeline di confronto quantitativo fra originale e
  generato.
- Il confronto visivo e ancora prevalentemente manuale.
- Non sono presenti test browser end-to-end o test di regressione tramite
  immagini.
- Il progetto non e attualmente inizializzato come repository Git autonomo.

## 11. Prossimi passi raccomandati

1. Formalizzare la grammatica come struttura dati indipendente dal generatore.
2. Separare chiaramente parametri geometrici, topologici e di rendering.
3. Aggiungere vincoli e diagnostica per combinazioni di parametri non valide.
4. Rendere il parser consapevole di trasformazioni e curve.
5. Dedurre realmente offset, fasi di attraversamento e connettori.
6. Implementare confronto geometrico e visuale originale/generato.
7. Aggiungere una boundary rule per rettangolo, rombo, cerchio e forma custom.
8. Esplicitare la semantica di intreccio sopra/sotto, se necessaria alla
   produzione.

