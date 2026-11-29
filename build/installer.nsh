; Extra step for the MY SMART TV setup: install the Brave browser alongside the app.
; Streaming apps (Netflix, YouTube, Disney+ ...) open in Brave. A failure here never blocks the app install;
; the app offers the same step again under Settings -> Network.
!macro customInstall
  DetailPrint "Setting up the Brave browser for streaming apps..."
  InitPluginsDir
  File "/oname=$PLUGINSDIR\install-brave.ps1" "${BUILD_RESOURCES_DIR}\install-brave.ps1"
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\install-brave.ps1"'
  Pop $0
  ${If} $0 != "0"
    DetailPrint "Brave was not installed. You can install it later from MY SMART TV: Settings, Network."
  ${EndIf}
!macroend
