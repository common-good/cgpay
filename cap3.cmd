@rem Double-click to deploy main of cg and cgpay to every stage. Arguments and rules: see cap3.sh
@"%ProgramFiles%\Git\bin\bash.exe" "%~dp0cap3.sh" %* & call exit /b %%errorlevel%%
