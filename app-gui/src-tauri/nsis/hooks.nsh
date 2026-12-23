!macro NSIS_HOOK_POSTUNINSTALL
  ; Remove ExifFlow per-user application data after uninstall.
  ; User media under Pictures\ExifFlow is intentionally NOT touched.
  RMDir /r "$APPDATA\com.exifflow.htl"
  RMDir /r "$LOCALAPPDATA\com.exifflow.htl"
  RMDir /r "$APPDATA\ExifFlow"
!macroend
