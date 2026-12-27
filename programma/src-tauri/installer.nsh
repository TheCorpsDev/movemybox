; Disinstallando si toglie anche l'orario delle copie programmate. Durante un aggiornamento no.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    nsExec::Exec 'schtasks.exe /Delete /TN MoveMyBox /F'
    Pop $0
  ${EndIf}
!macroend
