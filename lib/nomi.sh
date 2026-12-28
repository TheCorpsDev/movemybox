# shellcheck shell=bash
# Dove stanno le cose sul PC. Fino alla 0.3.1 cartelle e file avevano nomi italiani: chi li ha
# ancora deve continuare a usarli, finché l'installazione non li cambia. La stessa ricerca sta
# in interfaccia/server.py.
DATI=${XDG_DATA_HOME:-$HOME/.local/share}/movemybox
CONF_NUOVA=$HOME/.config/movemybox; CONF_PRIMA=$HOME/.config/vps-trasloco
NOMI=(key:chiave folder:cartella keep:tieni schedule.json:programmate.json move.json:trasloco.json space.json:spazio.json)

dove_conf() { # la cartella con la chiave; se non c'è ancora una chiave, quella che esiste
  local d
  for d in "$CONF_NUOVA" "$CONF_PRIMA"; do if [ -s "$d/key" ] || [ -s "$d/chiave" ]; then echo "$d"; return; fi; done
  if [ -d "$CONF_PRIMA" ] && [ ! -d "$CONF_NUOVA" ]; then echo "$CONF_PRIMA"; else echo "$CONF_NUOVA"; fi
}
trova() { # trova CARTELLA NOME: il file con il nome di adesso o, se c'è solo quello, con il nome di prima
  local n
  for n in "${NOMI[@]}"; do
    if [ "${n%%:*}" = "$2" ] && [ ! -e "$1/$2" ] && [ -e "$1/${n#*:}" ]; then echo "$1/${n#*:}"; return; fi
  done
  echo "$1/$2"
}
annota() { # annota CARTELLA NOME VALORE: tutto o niente, e del nome di prima non resta nulla
  local prima; prima=$(trova "$1" "$2")
  mkdir -p "$1"; printf '%s\n' "$3" > "$1/.$2"; mv "$1/.$2" "$1/$2"
  [ "$prima" = "$1/$2" ] || rm -f "$prima"
}
dove_copie() { # dove_copie CARTELLA: quella scelta o, senza una scelta, quella predefinita
  local scelta; scelta=$(cat "$(trova "$1" folder)" 2>/dev/null || true)
  if [ -n "$scelta" ]; then echo "$scelta"
  elif [ -e "$HOME/vps-copie/vps/config" ] && [ ! -e "$HOME/movemybox-copies/vps/config" ]; then echo "$HOME/vps-copie"
  else echo "$HOME/movemybox-copies"; fi
}

al_lavoro() { # c'è un MoveMyBox aperto, di qualsiasi versione? Mentre esegue uno script, bash lo tiene aperto sul 255
  [ -n "$(find /proc/[0-9]*/fd/255 -maxdepth 0 \( -lname '*/movemybox' -o -lname '*/movemybox (deleted)' \) 2>/dev/null
    grep -lsaE 'interfaccia/server\.py' /proc/[0-9]*/cmdline 2>/dev/null)" ]
}
passa_ai_nomi_nuovi() { # si può interrompere ovunque: ogni passo è uno spostamento solo, e «trova» vede il prima e il dopo
  local d n
  if [ -d "$DATI/strumenti" ] && [ ! -e "$DATI/tools" ]; then mv "$DATI/strumenti" "$DATI/tools"; fi
  rm -rf "$DATI/versioni" "$DATI/attuale"
  # Chi sceglie da sé il file della chiave sa anche come si chiama.
  [ -z "${MOVEMYBOX_KEY:-${MOVEMYBOX_CHIAVE:-}}" ] || return 0
  if [ -d "$CONF_PRIMA" ]; then
    rmdir "$CONF_NUOVA" 2>/dev/null || true
    # Se ci sono tutte e due non si mescolano: potrebbero avere due chiavi diverse.
    [ -e "$CONF_NUOVA" ] || mv "$CONF_PRIMA" "$CONF_NUOVA"
  fi
  d=$(dove_conf)
  for n in "${NOMI[@]}"; do
    if [ -e "$d/${n#*:}" ] && [ ! -e "$d/${n%%:*}" ]; then mv "$d/${n#*:}" "$d/${n%%:*}"; fi
  done
}
