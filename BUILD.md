# Build

No Node on this machine: use PowerShell 5.1 (built in).

    powershell -ExecutionPolicy Bypass -File build.ps1          # writes index.html from src/
    powershell -ExecutionPolicy Bypass -File build.ps1 -Check   # verifies index.html has no unresolved placeholders

`build.ps1` inlines `src/style.css` into `src/shell.html` (`/*__CSS__*/`) and concatenates JS in this order
(missing files are skipped and reported): constants, seed, util, units, engine, store, tests, ui-common,
ui-recipes, ui-planner, ui-grocery, ui-pantry, ui-settings, boot. `</script` inside JS is escaped. Output is UTF-8 without BOM.
(`build.js` is the equivalent for machines with Node: `node build.js [--check]`.)

All JS shares one global script scope (no modules). Open `index.html` directly (file://); `index.html#tests` runs self-tests.

See also: [README.md](README.md), [ARCHITECTURE.md](ARCHITECTURE.md), [USER-GUIDE.md](USER-GUIDE.md).
