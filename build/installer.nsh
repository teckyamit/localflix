!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

; Delete only files in this build. Leave unrelated files and nonempty directories alone.
!macro customRemoveFiles
  !include "${PROJECT_DIR}\build\installed-files.nsh"
  Delete "$INSTDIR\${UNINSTALL_FILENAME}"
  RMDir "$INSTDIR"
!macroend
