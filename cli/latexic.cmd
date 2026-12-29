@echo off
rem Command line version of Latexic. Run "latexic-cli --help" to see what it can do.
setlocal
set ELECTRON_RUN_AS_NODE=1
"%~dp0Latexic.exe" "%~dp0resources\app.asar\node_modules\latexic-engine\cli\cli.mjs" %*
