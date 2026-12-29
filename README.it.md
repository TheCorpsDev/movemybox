<p align="center"><img src="immagini/logo.svg" width="96" alt=""></p>

<h1 align="center">MoveMyBox</h1>

<p align="center"><a href="README.md">English</a> | <b>Italiano</b></p>

Copia tutta una VPS sul PC, cifrata, e la rimette identica su un'altra: subito, per cambiare macchina, oppure mesi dopo, per smettere di pagarla e riprenderla più avanti.

Per ora: VPS Contabo con Ubuntu, avvio e dischi come quelli installati da Contabo. Prima di affidargli una VPS leggi [cosa non è ancora provato](#non-ancora-provato).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="immagini/it/inizio-scuro.png">
    <img src="immagini/it/inizio-chiaro.png" width="820" alt="La finestra di MoveMyBox: data dell'ultima copia, copie programmate, dove stanno e quante tenerne">
  </picture>
</p>

La finestra è in italiano e in inglese, e segue la lingua di Windows o del browser. I comandi, ciò che scrivono e i «Dettagli tecnici» sono in inglese; i nomi italiani dei comandi, usati fino alla versione 0.2.0, valgono ancora. Le schermate hanno dati inventati.

**Scarica:** [MoveMyBox per Windows](https://github.com/TheCorpsDev/movemybox/releases/latest/download/MoveMyBox-setup.exe) oppure [i soli comandi](https://github.com/TheCorpsDev/movemybox/releases/latest/download/movemybox-cli.tar.gz).

## Come funziona

1. **Salva** (`save`). Copia tutti i file della VPS mentre è accesa. Poi ferma i servizi, copia solo ciò che nel frattempo è cambiato e li riaccende. Così i siti restano fermi pochi minuti e i database sono coerenti.
2. **Ripristina** (`restore`). Riscrive il disco di una VPS nuova, avviata in modalità di emergenza. Tiene la rete della macchina nuova; tutto il resto è la copia.
3. **Accendi** (`start`). Dopo il ripristino i servizi restano spenti, per non avere due VPS che mandano notifiche e lavorano insieme. Partono con un comando.
4. **Verifica** (`verify`). Confronta pacchetti, servizi, container, immagini, volumi, righe di ogni tabella e risposta dei siti con quelli di partenza.

Le copie stanno in `~/movemybox-copies`, o nella cartella che scegli con «Sposta»; la chiave in `~/.config/movemybox/key`.

Fino alla 0.3.1 questi nomi erano in italiano. Il programma per Windows passa ai nuovi da solo, alla prima apertura in cui nessun MoveMyBox sta lavorando; la versione da terminale quando lanci `./install.sh`. La chiave resta la stessa, e la cartella con le copie non si sposta né si rinomina. Le copie già fatte e le VPS già ripristinate funzionano come prima.

**La chiave non è recuperabile: salvala nel gestore di password.** La copia contiene tutte le password della VPS e senza chiave non si apre più.

## Due modi di usarlo

| | Programma per Windows | Solo comandi |
| --- | --- | --- |
| Per chi | Chi vuole una finestra che guida e spiega | Chi sta nel terminale |
| Si installa con | `MoveMyBox-setup.exe` | `./install.sh` |
| Serve | Windows con WSL e Ubuntu: se mancano, il programma aiuta a installarli | Ubuntu, anche fuori da Windows |

Il motore è lo stesso e copie, chiave e strumenti sono in comune: si possono avere tutti e due, uno solo, o cambiare idea.

### Programma per Windows

`MoveMyBox-setup.exe` lo installa per l'utente, senza permessi di amministratore, con l'icona nel menu Start. Guida passo per passo, mostra a che punto è il lavoro e se in quel momento i siti sono accesi o fermi, e fa le domande quando servono (password, conferme).

- Finché un lavoro è in corso il PC non va in sospensione. Chiudendo la finestra chiede conferma, poi ferma il lavoro e rimette tutto a posto. Se il programma viene ucciso con i servizi spenti, la VPS li riaccende da sola.
- Il motore gira dentro WSL: il programma ce lo porta e lo aggiorna da solo. Usa la distribuzione predefinita; per un'altra, la variabile di Windows `MOVEMYBOX_DISTRO`.
- In «Su questo PC», «Comando nel terminale» aggiunge o toglie anche il comando `movemybox`.
- Disinstallandolo da Windows, copie e chiave restano. Restano anche gli strumenti in WSL, che servono al comando: `~/.local/share/movemybox/current/install.sh --uninstall` toglie tutto, sempre tranne copie e chiave.
- Cerca da solo le versioni nuove su GitHub e le installa solo quando premi «Aggiorna». Accetta solo file firmati con la chiave del progetto. Non manda nessun altro dato.
- L'installer non ha un certificato di Windows: Windows può mostrare «PC protetto da Windows». Si continua da «Ulteriori informazioni», «Esegui comunque».

### Solo comandi

Da `movemybox-cli.tar.gz` oppure da questa cartella:

```bash
./install.sh
```

Installa il comando `movemybox` in `~/.local/bin`, senza privilegi. Si può anche non installare nulla e usare `./movemybox` da questa cartella: gli esempi qui sotto fanno così.

Chi vuole la finestra senza il programma può aprirla nel browser con `movemybox ui`: è la stessa, e resta aperta finché resta aperto il terminale.

### Come si parlano

La finestra non fa nulla di suo: lancia i comandi descritti qui sotto e ne mostra le scritte, che restano in «Dettagli tecnici». La pagina risponde solo a questo PC e solo a chi ha un codice che cambia a ogni apertura. Le password passano alla VPS e non vengono scritte da nessuna parte. Serve solo Python 3, già presente in Ubuntu.

## Prima volta

```bash
./movemybox setup
```

## Salvare la VPS

```bash
./movemybox save vps
```

Chiede conferma e la password di `sudo` della VPS. La prima copia è lunga, perché scarica tutto; le successive scaricano solo le differenze.

<p align="center"><img src="immagini/it/salvataggio.png" width="820" alt="Salvataggio in corso: i passaggi fatti, quello attuale con il tempo che manca e un avviso perché i siti sono fermi"></p>

Se il PC sparisce mentre i servizi sono spenti, la VPS se ne accorge in circa 30 secondi e li riaccende. Se si blocca anche lo script, al più tardi dopo 22 minuti ci pensa un timer impostato prima di fermarli.

### Dove stanno le copie

```bash
./movemybox move-copies 'D:\Copie VPS'
```

Le copia nella cartella nuova, le rilegge per intero e solo allora comincia a usare quella. Quelle di prima restano: si cancellano a mano. Se il disco non è collegato, MoveMyBox lo dice e si ferma.

Ogni copia aggiunge solo ciò che è cambiato. `./movemybox keep 5` conserva le ultime cinque e toglie le più vecchie dopo ogni salvataggio riuscito; senza dirlo, le tiene tutte.

### Copie programmate

<p align="center"><img src="immagini/it/programmate.png" width="820" alt="Copie programmate: macchina, giorno, ora e cosa fare se il PC è spento"></p>

Dal programma per Windows si scelgono giorno e ora. Se il PC è acceso la copia parte da sola, in una finestra ridotta che alla fine si chiude; non accende e non sveglia il PC. All'inizio sono spente.

La prima volta la VPS chiede la password di `sudo`, per permettere **un solo comando** senza password. Quel comando sta in una cartella di root, accetta solo il tunnel verso il PC e solo la chiave di chi ha dato il permesso. La password non viene salvata.

Con i soli comandi si fa lo stesso, e l'orario lo tiene cron:

```bash
./movemybox authorize vps
./movemybox save vps --scheduled
```

`./movemybox authorize vps --remove` toglie il permesso e non lascia nulla sulla VPS.

Una VPS autorizzata con una versione fino alla 0.2.0 usa ancora il comando di allora, che scrive in italiano: funziona lo stesso, e `./movemybox authorize vps` lo aggiorna.

## Trasloco guidato

<p align="center"><img src="immagini/it/trasloco.png" width="820" alt="Trasloco guidato: i passi già fatti, quello attuale e quelli che mancano"></p>

È un percorso in cui la finestra dice cosa fare, lo fa dove può, controlla e passa al passo dopo. Si può chiudere e riprendere. Serve per tre cose:

- **passare a una VPS nuova**: controllo della nuova, copia finale, ripristino, accensione, verifica, domini;
- **mettere in pausa** la VPS: ultima copia, poi si disdice;
- **riprenderla** dalla copia, anche mesi dopo.

Nella copia finale i servizi della VPS di partenza **restano spenti**, anche se si riavvia, così nessuno ci scrive più. Succede solo se la copia, riletta, è buona: se qualcosa va storto o il PC sparisce, la VPS li riaccende da sola in pochi minuti. Finché la vecchia esiste, «Torna alla vecchia» la riaccende.

I domini non li tocca: mostra dove portano e quali mancano ancora.

Con i comandi: `save vps --leave-off`, `restore IP --check-only`, `start vps --address IP`, `verify vps --address IP`.

## Rimetterla su una VPS nuova, un comando alla volta

**La copia è una fotografia: ciò che le app scrivono dopo si perde.** Dopo `save`, senza `--leave-off`, la VPS vecchia riparte e continua a ricevere dati, mentre il ripristino può durare un'ora o più, perché il PC deve inviare tutta la copia. Quindi:

- fai `save` subito prima di traslocare o di disdire, non giorni prima;
- da quel momento non usare le app finché la VPS nuova non è accesa.

1. Dal pannello Contabo installa sulla VPS nuova la **stessa versione di Ubuntu** della vecchia, con un disco grande almeno quanto lo spazio occupato. Aspetta che si avvii una volta.
2. Dal pannello avvia il **Rescue System** e scegli una password.
3. Dal PC:

   ```bash
   ./movemybox restore INDIRIZZO_NUOVO
   ```

   Mostra il disco che verrà cancellato e chiede di riscrivere l'indirizzo per conferma.
   <p align="center"><img src="immagini/it/conferma.png" width="820" alt="Conferma prima di cancellare il disco: mostra disco e contenuto e chiede di riscrivere l'indirizzo"></p>

4. Riavvia la VPS (`reboot` nel sistema di emergenza). Da qui si entra con le chiavi SSH e le password di prima.
5. Aggiorna i DNS dei tuoi domini e `HostName` in `~/.ssh/config`, poi:

   ```bash
   ./movemybox start vps
   ```

   ```bash
   ./movemybox verify vps
   ```

<p align="center"><img src="immagini/it/verifica.png" width="820" alt="Esito della verifica: pacchetti, servizi, container, siti e database corrispondono alla copia"></p>

**Non disdire la VPS vecchia finché la verifica non corrisponde**, e tieni una seconda copia della cartella delle copie fuori dal PC. Se la vecchia è ancora accesa, ferma i suoi servizi prima di `start`.

`verify` controlla che i container siano accesi, non che siano sani: guarda anche l'elenco stampato da `start`.

Tempi indicativi, per una VPS con circa un milione di file e 30 GB occupati (la metà, una volta cifrati):

| Passaggio | Durata |
| --- | --- |
| Prima copia, a servizi accesi | mezz'ora |
| Fermata dei servizi per la copia finale | meno di 3 minuti |
| Ripristino con rilettura | una decina di minuti sul PC; via internet dipende dalla velocità di invio del PC |

## Protezioni

- Il ripristino si rifiuta di partire se la macchina non è in emergenza, se ha l'indirizzo della VPS di partenza o se sul disco c'è già quella stessa VPS.
- Durante il salvataggio la VPS può aggiungere copie ma non cancellarle, e non conserva la chiave.
- `movemybox save` rilegge tutta la copia sul PC e solo allora la marca «buona»; il ripristino usa solo copie buone e rilegge ogni file scritto.
- Il ripristino non ricorda le chiavi SSH del sistema di emergenza: al riavvio, allo stesso indirizzo, risponde la VPS ripristinata con le sue.
- Se un ripristino si interrompe, basta rilanciarlo: la rete della macchina nuova è messa da parte sul disco prima di cominciare.
- Prima di dichiararsi riuscito, il ripristino controlla che ci siano tutti i dischi che il sistema aspetta all'avvio.

## Non ancora provato

Un PC Windows senza WSL: il programma se ne accorge e propone di installarlo, ma l'installazione da lì non è mai stata fatta.

Una VPS Contabo vera come destinazione: strumenti del suo Rescue System, avvio BIOS o UEFI, tipo di controller del disco. Il sistema di avvio è costruito sulla VPS di partenza e potrebbe non avere i driver di un controller diverso.

## Cosa cambia rispetto all'originale

- Indirizzo IP e configurazione di rete.
- cloud-init viene disattivato: al primo avvio rifarebbe nome, chiavi SSH e rete.
- Non si copiano `/tmp`, `/var/tmp`, i pacchetti scaricati da apt e il contenuto dello swap, che viene ricreato vuoto.
- I programmi che si aggiornano da soli, come Watchtower, scaricano le versioni nuove appena accesi: conviene fare `verify` subito dopo `start`.
- Tutto ciò che sta fuori dalla VPS, a cominciare dai DNS.

## Compilare il programma

Da WSL, con Rust (MSVC), Build Tools e Node su Windows. In `dist/` finiscono l'installer e il pacchetto dei soli comandi:

```bash
programma/compila.sh
```

Per pubblicare una versione vedi [programma/RILASCIO.md](programma/RILASCIO.md).

`programma/compila.sh comandi` prepara solo il secondo, senza bisogno di Windows. La cartella di lavoro è `%USERPROFILE%\movemybox-build`: si può cancellare quando si vuole.

## Banco di prova

Le prove usano finte VPS in macchine virtuali, dentro un container: sul PC non si installa nulla. Serve Docker con accesso a `/dev/kvm` e circa 2 GB di RAM libera. Il laboratorio ha un tetto di memoria e si spegne da solo se il PC resta senza.

```bash
laboratorio/lab.sh
```

Per lavorare sulla sola interfaccia basta un comando finto, che ripete scritte e domande senza fare nulla:

```bash
MOVEMYBOX_COMANDO=laboratorio/finto-comando.py ./movemybox ui
```

`lab.sh` senza argomenti elenca i comandi; `laboratorio/lab.sh spegni-tutto` chiude tutto.

| Prova | Cosa dimostra |
| --- | --- |
| `prova-lingue.js` | Ogni frase della finestra ha la sua traduzione, e i messaggi tradotti del motore esistono ancora (un secondo, senza laboratorio: `node laboratorio/prova-lingue.js`) |
| `prova-spazio.py` | La finestra si apre senza aspettare di sapere quanto occupano le copie (quattro secondi, senza laboratorio) |
| `prova-nomi.sh` | Un'installazione della 0.3.1 passa ai nomi nuovi con la stessa chiave, anche se lo spostamento si interrompe o un altro MoveMyBox sta lavorando (15 secondi) |
| `prova-versioni.sh` | Le copie e le VPS lasciate dalla 0.3.1 si accendono, si ripristinano, si verificano e si sfoltiscono con il motore di adesso (circa 10 minuti) |
| `prova-completa.sh` | Tutto il giro, da una VPS vuota alla verifica finale (circa 7 minuti) |
| `prova-interfaccia.sh` | Lo stesso giro dall'interfaccia, in un browser vero, con password e impronte SSH: errori, pagina ricaricata, «Stop» e programma ucciso a servizi spenti (circa 10 minuti) |
| `prova-programmata.sh` | Copie programmate e trasloco: il permesso vale solo per quel comando, restano solo le copie volute, i servizi lasciati spenti reggono a un riavvio e ripartono se il PC sparisce (circa 15 minuti) |
| `prova-installazione.sh` | La versione da terminale in un Ubuntu vuoto: installa, aggiorna, rimuove senza toccare copie e chiave (circa 40 secondi) |
| `programma/prova.sh` | La finestra vera su Windows, con un comando finto: chiusura a metà lavoro, programma ucciso, motore morto, copie all'ora prevista (circa due minuti) |
| `programma/prova-pc-nuovo.sh` | Il primo avvio su una Ubuntu appena creata, che poi elimina (circa due minuti) |
| `programma/prova-installer.sh` | L'installer vero su questo Windows: installa, trova le copie che ci sono già, disinstalla, copie e chiave identiche (circa 30 secondi) |
| `programma/prova-aggiornamento.sh` | Una versione più vecchia si aggiorna a quella in `dist/` premendo «Update»; un file con la firma sbagliata viene rifiutato |
| `differenze.sh` | Disco vecchio e disco ripristinato identici, file per file |
| `prova-confronto.sh` | `verify` si accorge di ciò che manca |
| `prova-guasti.sh`, `prova-terminale.py` | I servizi ripartono se il PC sparisce o si congela, con Ctrl+C, a finestra chiusa e se lo script muore |

### Provare la copia vera

Serve a sapere che la copia di oggi si avvia davvero. Occupa quanto la VPS finché non si cancella, e contiene tutta la VPS **in chiaro**: va eliminata appena finito. La macchina di prova non ha accesso a internet, altrimenti userebbe le credenziali vere.

```bash
laboratorio/lab.sh nuova 60G && RAM=1200 laboratorio/lab.sh emergenza
VERA=si laboratorio/lab.sh movemybox 2203 restore 127.0.0.1
laboratorio/lab.sh entra && laboratorio/lab.sh spegni emergenza
laboratorio/lab.sh avvia-nuova 2500
VERA=si laboratorio/lab.sh movemybox 2202 start root@127.0.0.1
VERA=si laboratorio/lab.sh movemybox 2202 verify root@127.0.0.1
laboratorio/lab.sh spegni-tutto; rm laboratorio/dati/nuova.*
```

I container che usano una VPN risultano non sani: senza internet è normale.

`laboratorio/schermate.sh CARTELLA` rifà le schermate (`LINGUA=it` per quelle in italiano), con dati inventati e senza guardare quelli di questo PC.

## Licenza

[MIT](LICENSE). Usa [restic](https://restic.net) e [rest-server](https://github.com/restic/rest-server) per le copie, [Tauri](https://tauri.app) per la finestra e il carattere [Onest](interfaccia/pagina/onest-licenza.txt). Non è un prodotto di Contabo e non ha legami con Contabo.
