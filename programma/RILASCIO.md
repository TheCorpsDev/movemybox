# Pubblicare una versione

Le copie installate leggono `latest.json` dall'ultima versione pubblicata su GitHub e installano solo file firmati con la chiave del progetto.

**La chiave privata** sta in `%USERPROFILE%\.tauri\movemybox.key`, fuori dal repository. Va tenuta una copia al sicuro: persa quella, i programmi già installati non possono più aggiornarsi e vanno reinstallati a mano.

1. Cambia il numero in `versione`, `programma/package.json` e `programma/src-tauri/Cargo.toml`: se non coincidono `compila.sh` si ferma.
2. `programma/compila.sh` prepara in `dist/` l'installer, `latest.json` e il pacchetto dei soli comandi.
3. Fai girare le prove, compresa `programma/prova-aggiornamento.sh`.
4. Dopo il merge in `main`, pubblica i tre file senza cambiarne i nomi:

   ```bash
   gh release create vX.Y.Z dist/MoveMyBox-installa.exe dist/latest.json dist/movemybox-comandi.tar.gz --title "MoveMyBox X.Y.Z" --notes "Cosa cambia"
   ```

Non va segnata come «pre-release» né lasciata in bozza, altrimenti i programmi installati non la vedono.
