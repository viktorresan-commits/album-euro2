# Album €2

<img src="public/icon-192.png" alt="Icona di Album €2" width="96">

Web app per chi colleziona le monete commemorative da 2 euro: catalogo di 626 monete, album personale, doppioni, scambi, valori e storico dei prezzi.

App in uso: https://album2euro.grok.me

## Cosa fa

- **Catalogo**: 626 commemorative da 2 euro, con immagini, tirature, zecche e varianti (coincard, fondo specchio, cofanetti).
- **Album**: le monete che hai, lo stato di conservazione, i doppioni e quanto le hai pagate.
- **Valori**: prezzo di catalogo per ogni moneta e variante, con fonte e data.
- **Storico**: grafico del prezzo dall'emissione a oggi. I punti sono prezzi veri; la linea tratteggiata è una stima fra due prezzi veri; la fascia azzurra è una previsione.
- **Database scaricabile**: tutti i prezzi in CSV, apribile con Excel.

## Da dove vengono i prezzi

- Valori di catalogo: euro-coins.tv, aggiornati al 20 dicembre 2026.
- Prezzi di emissione e quotazioni del passato: 259 prezzi per 148 monete, ognuno con la sua fonte (negozi ufficiali delle zecche, coinsweekly.com, azurphilatelie.com e altri). Sono nel file `src/data/history.ts`.
- La previsione prolunga il ritmo degli ultimi anni con prezzi veri. È una proiezione, non una promessa.

## Avviarla sul proprio computer

Serve Node.js 22 o più recente.

```
npm install
npm run dev
```

Poi si apre http://localhost:8080

L'app è nata con Grok App Builder. Catalogo, album, storico e grafici funzionano da soli. Accesso utenti, riconoscimento da foto e ricerca automatica dei prezzi usano servizi e chiavi di Grok, che qui non ci sono: senza quelle variabili d'ambiente restano spenti.

## Controlli

```
npx tsc --noEmit
node --experimental-strip-types --test src/lib/*.test.ts
```

## Versione

31, del 21 dicembre 2026.
