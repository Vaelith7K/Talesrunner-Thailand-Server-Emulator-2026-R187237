@echo off
setlocal EnableExtensions

rem Keep runtime dependencies beside the server executables.
set "target=%~1"
set "source=%~dp0..\packages"

if not defined target (
  echo [move_deps] ERROR: No target directory was supplied.
  exit /b 2
)

if not exist "%target%\" (
  echo [move_deps] ERROR: Target directory does not exist: "%target%"
  exit /b 2
)

if not exist "%source%\*.dll" (
  echo [move_deps] ERROR: No package DLL files found in: "%source%"
  exit /b 2
)

for %%F in ("%source%\*.dll") do (
  if not exist "%target%\%%~nxF" (
    echo [move_deps] Copying %%~nxF
    copy /y "%%~fF" "%target%\%%~nxF"
    if errorlevel 1 (
      echo [move_deps] ERROR: Failed to copy "%%~fF" to "%target%\%%~nxF".
      echo [move_deps] Check file permissions, disk space, and whether the destination file is locked.
      exit /b 1
    )
  )
)

echo [move_deps] Runtime dependencies are ready in "%target%".
exit /b 0
