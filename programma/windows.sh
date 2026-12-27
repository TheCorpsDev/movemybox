# shellcheck shell=bash
# Ciò che serve agli script per lavorare su Windows da WSL. Si include con «source».
# Da /init: a volte WSL perde la registrazione dei programmi di Windows.
windows() { (cd /mnt/c && /init "$1" "$(basename "$1")" "${@:2}"); }
ps1() { windows /mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$1"; }
casa=$(windows /mnt/c/Windows/System32/cmd.exe /c 'echo %USERPROFILE%' | tr -d '\r')
casa_wsl=$(wslpath "$casa")
lavori=$casa\\movemybox-build; base=$casa_wsl/movemybox-build

# Da mettere prima di ogni compilazione. Senza RUSTFLAGS nell'eseguibile restano i percorsi di chi
# compila, con il suo nome.
# shellcheck disable=SC2034
prepara_rust="\$env:Path += ';' + \$env:USERPROFILE + '\\.cargo\\bin'
  \$env:RUSTFLAGS = '--remap-path-prefix=' + \$env:USERPROFILE + '=casa'
  Set-Location '$lavori'"

fuori() { # una riga di cmd, lanciata da Windows e non da qui
  # Se il terminale sta dentro un'app in pacchetto, Windows devia in una cartella
  # sua ciò che i figli scrivono in AppData: un'installazione finirebbe lì.
  rm -f "$base"/fuori.*
  printf '@echo off\r\nchcp 65001 > nul\r\n%s > "%s\\fuori.log" 2>&1\r\n> "%s\\fuori.fine" echo %%errorlevel%%\r\n' "$1" "$lavori" "$lavori" > "$base/fuori.cmd"
  ps1 "\$s = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ShowWindow = [uint16]0}
    \$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine = 'cmd.exe /c \"$lavori\\fuori.cmd\"'; ProcessStartupInformation = \$s}; if (-not \$r) { exit 1 }; exit \$r.ReturnValue"
  local esito
  for _ in $(seq 600); do [ -s "$base/fuori.fine" ] && break; sleep 0.5; done
  esito=$(tr -dc 0-9 < "$base/fuori.fine"); tr -d '\r' < "$base/fuori.log"; rm -f "$base"/fuori.*
  return "$esito"
}
