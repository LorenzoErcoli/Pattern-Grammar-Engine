# Brief progettuale per riflessioni su Pattern Grammar Engine

## Istruzioni per ChatGPT

Leggi questo documento come contesto di progetto. Non proporre subito codice.
Prima analizza il modello, individua assunzioni fragili e proponi una strategia
di evoluzione incrementale. Distingui sempre:

- cio che e gia implementato;
- cio che e stato osservato nel file sorgente;
- cio che e ancora una convenzione o un'ipotesi;
- cio che dovrebbe diventare una regola dedotta.

Evita una soluzione che memorizzi o riproduca punto per punto l'SVG originale.
L'obiettivo e rappresentare il pattern come grammatica geometrica e topologica.

## Contesto

Pattern Grammar Engine e un prototipo TypeScript che analizza un modulo
vettoriale SVG e genera nuove estensioni parametriche del pattern.

Il primo caso studio e un cannage/intreccio. Il riferimento originale e una
singola polilinea continua. Il filo attraversa il pattern alternando:

1. colonne discendenti con micro zig-zag verticali;
2. raccordi verso la colonna successiva;
3. una fase in risalita con gruppi di zig-zag orizzontali;
4. nuova discesa verticale;
5. ripetizione della sequenza.

La proprieta fondamentale e la continuita: il pattern generato deve essere una
linea unica che non si interrompe mai.

## Visione

Un pattern non dovrebbe essere trattato come un disegno statico, ma come:

```txt
PATTERN =
  MODULE
  + GRID RULE
  + OFFSET RULE
  + TRAVERSAL RULE
  + CONNECTOR RULE
  + BOUNDARY RULE opzionale
  + RENDERING RULE
```

Il sistema ideale dovrebbe:

- leggere uno o piu SVG di riferimento;
- estrarre evidenze geometriche e topologiche;
- formulare ipotesi di grammatica con confidenza;
- permettere correzioni umane esplicite;
- generare varianti scalabili e controllabili;
- misurare quanto una grammatica rigenera bene il riferimento;
- mantenere separati forma, percorso del filo e resa visiva.

## Cio che esiste oggi

### Analysis Layer

La funzione pubblica:

```ts
analyzeSvg(svgFilePath: string): PatternAnalysis
```

estrae:

- `viewBox`;
- punti e bounding box;
- passo X/Y stimato;
- offset Y assunto;
- modulo locale basato su posizioni frequenti modulo-griglia;
- distanze e angoli ricorrenti;
- classi orientate dei segmenti;
- sequenze di attraversamento ricorrenti;
- confidenze e note.

Il parser supporta `path`, `polyline`, `polygon` e `line`, ma e ancora
semplificato: non applica trasformazioni e per curve/archi considera solo gli
endpoint.

### Procedural Generation Layer

La funzione pubblica:

```ts
generatePattern(config: PatternConfig): string
```

genera un SVG puro composto da una sola `polyline`.

La generazione non riusa i punti del riferimento. Usa invece una grammatica
cannage esplicita codificata in TypeScript.

### Interfaccia web

La UI locale permette anteprima ed esportazione SVG. Tutti i valori principali
sono espressi in millimetri.

Parametri attuali:

- dimensione totale;
- distanza tra colonne;
- sfasamento verticale;
- larghezza, altezza e passaggi dello zig-zag orizzontale;
- distanza centro-centro fra zig-zag orizzontali;
- larghezza e passaggi dello zig-zag verticale;
- spessore del filo.

## Geometria cannage consolidata

Valori base osservati:

```txt
stepX   = 5.2 mm
stepY   = 12 mm
offsetY = 6 mm
```

Regole consolidate:

- Le colonne adiacenti sono sfalsate verticalmente.
- Un micro zig-zag verticale occupa l'intervallo fra due gruppi orizzontali.
- La sua lunghezza dipende dalla distanza centro-centro dei gruppi orizzontali.
- Il micro zig-zag entra leggermente nei gruppi orizzontali adiacenti.
- La fase orizzontale risale sulla colonna corrente.
- Ogni gruppo orizzontale si sviluppa verso sinistra.
- Il gruppo orizzontale e centrato sulla colonna verticale precedente.
- Modificando la distanza tra colonne cambia anche il rientro del gruppo
  orizzontale, per conservarne il centraggio sulla colonna precedente.
- L'altezza dichiarata dello zig-zag orizzontale e l'altezza esatta della sua
  linea centrale; lo stroke aggiunge ingombro visivo.
- La densita e attualmente espressa come numero intero di passaggi.

## Distinzione importante

### Coordinate originali

Sono dati osservati e servono come evidenza e confronto. Non devono diventare
la rappresentazione del pattern generato.

### Regola dedotta

E una descrizione compatta e parametrica, idealmente accompagnata da:

- origine dell'evidenza;
- valore stimato;
- tolleranza;
- confidenza;
- eventuale correzione umana.

### Generazione

E l'applicazione deterministica della grammatica risolta. Dovrebbe essere
possibile generare anche senza conservare l'SVG originale.

## Problemi progettuali aperti

### 1. Rappresentazione della grammatica

Oggi la grammatica cannage vive in funzioni TypeScript. Serve decidere se
formalizzarla come:

- AST dichiarativo;
- grafo di stati e transizioni;
- sistema di riscrittura;
- insieme di primitive geometriche vincolate;
- combinazione di modello topologico e modello geometrico.

La rappresentazione deve descrivere una linea continua e l'ordine temporale dei
passaggi, non solo una tassellazione visiva.

### 2. Inferenza automatica

L'analizzatore trova periodicita, ma non deduce ancora autonomamente:

- alternanza fra fase verticale e orizzontale;
- colonna precedente come centro del gruppo orizzontale;
- numero e ordine dei passaggi;
- regola dei raccordi;
- dipendenze fra parametri;
- eventuale semantica sopra/sotto.

Serve capire quale parte possa essere dedotta in modo affidabile e quale debba
essere confermata da una persona.

### 3. Parametri indipendenti e dipendenti

Alcuni controlli non sono realmente indipendenti. Esempi:

- la distanza orizzontale fra colonne determina il rientro del gruppo;
- la distanza fra gruppi orizzontali determina la lunghezza verticale;
- altezza, numero passaggi e stroke determinano la densita visiva;
- offset, passo Y e raccordi condizionano la continuita.

Serve un modello di vincoli che eviti configurazioni geometricamente
impossibili o semanticamente scorrette.

### 4. Definizione di densita

Oggi densita significa numero di passaggi. Potrebbero essere utili definizioni
alternative:

- passaggi per millimetro;
- distanza fra passaggi;
- rapporto pieno/vuoto considerando lo stroke;
- lunghezza di filo per area;
- densita produttiva legata a materiale e lavorazione.

Va deciso quali definizioni esporre all'utente e come convertirle nei parametri
geometrici.

### 5. Continuita e intreccio

Una singola polilinea garantisce continuita topologica del percorso, ma non
descrive necessariamente la percezione sopra/sotto alle intersezioni.

Possibili direzioni:

- mantenere una sola linea puramente geometrica;
- aggiungere metadati sulle intersezioni;
- spezzare solo a livello di rendering mantenendo un percorso logico unico;
- generare istruzioni produttive separate dalla resa grafica.

### 6. Boundary rule

Il canvas rettangolare esiste, ma manca una regola di confine reale. In futuro
servono rettangolo, rombo, cerchio e forma custom.

Per una linea continua, il ritaglio pone un problema: un semplice clip visivo
puo nascondere parti del filo senza produrre un percorso manifatturabile
continuo dentro il bordo.

### 7. Validazione

Manca una metrica esplicita per confrontare riferimento e generato.

Possibili metriche:

- distanza di Hausdorff o Chamfer;
- confronto delle distribuzioni di segmenti e angoli;
- corrispondenza delle intersezioni;
- periodicita e fase;
- similarita raster multiscala;
- equivalenza topologica del percorso;
- lunghezza totale e curvature.

## Vincoli tecnici attuali

- TypeScript e SVG puro.
- Dipendenze leggere.
- Output fisico in millimetri.
- Una sola linea continua.
- UI locale semplice.
- Compatibilita con i file Illustrator tramite SVG esportato.

## Rischi da considerare

- Un analizzatore troppo generico potrebbe non riconoscere bene casi specifici.
- Un generatore troppo specifico potrebbe non evolvere in un vero engine.
- La somiglianza visiva puo nascondere una topologia del filo sbagliata.
- Parametri apparentemente intuitivi possono produrre effetti non intuitivi.
- Il clipping visuale puo essere incompatibile con il percorso produttivo.
- La precisione dell'SVG sorgente puo contenere rumore o artefatti di export.

## Richiesta di riflessione

Produci una riflessione progettuale strutturata che risponda a questi punti:

1. Quale modello formale rappresenta meglio una grammatica di pattern composta
   da geometria ripetuta e percorso continuo?
2. Come separare topologia del filo, geometria locale, layout globale e
   rendering?
3. Quale schema dati dovrebbe rappresentare regole, parametri, dipendenze,
   tolleranze, confidenze e correzioni manuali?
4. Quale pipeline di inferenza e realistica partendo da un SVG singolo?
5. Quali passaggi richiedono necessariamente supervisione umana?
6. Come definire e validare la densita in modo utile sia visivamente sia per la
   produzione?
7. Come implementare una boundary rule senza perdere il significato di linea
   continua?
8. Quali metriche permettono di confrontare grammatica generata e riferimento?
9. Come generalizzare il sistema ad altri pattern senza compromettere il caso
   cannage gia funzionante?
10. Quale roadmap incrementale riduce maggiormente il rischio tecnico?

Per ogni proposta:

- spiega vantaggi e svantaggi;
- indica cosa cambierebbe nell'architettura corrente;
- separa una soluzione minima da una soluzione evoluta;
- evidenzia le decisioni irreversibili o costose da cambiare;
- proponi esperimenti piccoli e misurabili prima di grandi riscritture.

