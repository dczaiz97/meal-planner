/* ===== UI: settings ===== */
(function () {
  var esc = UTIL.esc;
  var APP_VERSION = '1.0';
  var report = null;   // last import attempt {name, ok, errors[], warnings[]}

  function radios(name, legend, current, opts) {
    return '<fieldset><legend>' + esc(legend) + '</legend><div class="radio-group">' + opts.map(function (o) {
      return '<label class="check"><input type="radio" name="' + name + '" value="' + esc(o[0]) + '" data-action="set-' + name + '"' + (current === o[0] ? ' checked' : '') + '> ' + esc(o[1]) + '</label>';
    }).join('') + '</div></fieldset>';
  }

  function listHTML(items) { return '<ul>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; }

  function summarize(st) {
    var meals = 0;
    Object.keys(st.plan || {}).forEach(function (d) { ['breakfast', 'lunch', 'dinner'].forEach(function (m) { meals += ((st.plan[d] || {})[m] || []).length; }); });
    return Object.keys(st.recipes || {}).length + ' recipes, ' + meals + ' planned meals, ' + Object.keys(st.ingredients || {}).length + ' ingredients, ' + Object.keys(st.pantry || {}).length + ' pantry items';
  }

  function doImport(file) {
    var reader = new FileReader();
    reader.onerror = function () { report = { name: file.name, ok: false, errors: ['Could not read the file.'], warnings: [] }; UI.render({ force: true }); };
    reader.onload = function () {
      var text = String(reader.result), obj;
      try { obj = JSON.parse(text); } catch (e) {
        report = { name: file.name, ok: false, errors: ['File is not valid JSON.'], warnings: [] }; UI.render({ force: true }); return;
      }
      var v = ENGINE.validateImport(obj);
      if (!v.ok) { report = { name: file.name, ok: false, errors: v.errors, warnings: v.warnings }; UI.render({ force: true }); return; }
      var body = '<p>Importing <strong>' + esc(file.name) + '</strong> will <strong>replace all current data</strong> (' + esc(summarize(STORE.get())) + ').</p>' +
        '<p>The file contains: ' + esc(summarize(v.state)) + '.</p>' +
        (v.warnings.length ? '<p>Warnings:</p>' + listHTML(v.warnings) : '') +
        '<p class="muted small">You can undo right after importing.</p>';
      UI.dialog({ title: 'Replace all data?', bodyHTML: body, buttons: [
        { label: 'Cancel', value: false, kind: 'secondary' },
        { label: 'Replace data', value: true, kind: 'danger' }
      ] }).then(function (ok) {
        if (!ok) { report = { name: file.name, ok: false, errors: [], warnings: [], cancelled: true }; UI.render({ force: true }); return; }
        var res = STORE.importJSON(text);
        report = { name: file.name, ok: res.ok, errors: res.errors, warnings: res.warnings };
        if (res.ok) UI.toastUndo('Data imported');
        UI.render({ force: true });
      });
    };
    reader.readAsText(file);
  }

  function reportHTML() {
    if (!report) return '';
    if (report.cancelled) return '<div class="hint" role="status">Import of ' + esc(report.name) + ' cancelled. Nothing changed.</div>';
    var h = '<div role="status" class="card" style="margin-top:.75rem"><strong>' + (report.ok ? 'Imported ' : 'Could not import ') + esc(report.name) + '</strong>';
    if (report.errors.length) h += '<p class="error">Errors:</p>' + listHTML(report.errors);
    if (report.warnings.length) h += '<p>Warnings:</p>' + listHTML(report.warnings);
    if (report.ok && !report.warnings.length) h += '<p class="muted">No problems found.</p>';
    return h + '</div>';
  }

  function render(root) {
    var st = STORE.get(), se = st.settings;
    var bytes = 0; try { bytes = STORE.exportJSON().length; } catch (e) {}
    var kb = (bytes / 1024).toFixed(1) + ' KB';
    var storage = STORE.storageOk
      ? 'Saving to this browser (localStorage). Current data size: ' + kb + '.'
      : 'Browser storage is unavailable or full. Changes are kept in memory only and will be lost on reload. Export a backup now.';

    var h = '<div class="view-header"><h1>Settings</h1></div><div class="settings-form">';
    h += '<section class="settings-section"><h2>Preferences</h2>' +
      radios('weekStart', 'Week starts on', se.weekStart, [['mon', 'Monday'], ['sun', 'Sunday']]) +
      radios('unitSystem', 'Unit system for the grocery list', se.unitSystem, [['metric', 'Metric (g, kg, ml, l)'], ['imperial', 'Imperial (oz, lb, cups)']]) +
      '<div class="field"><label for="s-servings">Default servings for new recipes</label><input id="s-servings" type="number" min="1" max="100" step="1" value="' + esc(se.defaultServings) + '" data-action="set-servings"><span class="hint">Used when a recipe has no servings set.</span></div>' +
      radios('theme', 'Theme', se.theme, [['auto', 'Match system'], ['light', 'Light'], ['dark', 'Dark']]) +
      '</section>';

    h += '<section class="settings-section"><h2>Backup</h2>' +
      '<p>Your data lives only in this browser\'s localStorage. When you open the app from a <code>file://</code> page, each browser and profile has its own separate storage, so data does not follow you between browsers. Export a backup regularly.</p>' +
      '<div class="row"><button type="button" class="btn btn-primary" data-action="export">' + UI.icon('download') + ' Export all data (JSON)</button></div>' +
      '<div class="field" style="margin-top:1rem"><label for="s-import">Import from a backup file</label><input id="s-import" type="file" accept="application/json,.json" data-action="import"><span class="hint">Replaces all current data after you confirm. You can undo straight afterwards.</span></div>' +
      reportHTML() + '</section>';

    h += '<section class="settings-section"><h2>Storage status</h2><p role="status">' + esc(storage) + '</p>' +
      (STORE.corrupt ? '<p class="error">Stored data was unreadable and has been set aside. Importing a backup will clear this warning.</p>' : '') +
      '<p class="muted small">Currently: ' + esc(summarize(st)) + '.</p></section>';

    h += '<section class="settings-section danger-zone card"><h2>Reset</h2><p>Replace everything with the sample recipes and default settings, or start completely empty. You can undo straight afterwards.</p>' +
      '<div class="row"><button type="button" class="btn btn-danger" data-action="reset">Reset to sample data</button> ' +
      '<button type="button" class="btn btn-danger" data-action="reset-empty">Erase everything</button></div></section>';

    h += '<section class="settings-section"><h2>About</h2><p>Meal Planner version ' + esc(APP_VERSION) + ' (data format v' + esc(CONSTANTS.SCHEMA_VERSION) + '). Works offline; no data leaves your device.</p>' +
      '<p><a href="#tests">Run the self-tests</a></p></section></div>';
    root.innerHTML = h;

    UI.on(root, 'change', {
      'set-weekStart': function (el) { var had = STORE.get().settings.weekStart !== el.value; STORE.updateSettings({ weekStart: el.value }); if (had) UI.toastUndo('Week start changed; grocery ticks and manual items moved with it'); },
      'set-unitSystem': function (el) { STORE.updateSettings({ unitSystem: el.value }); },
      'set-theme': function (el) { STORE.updateSettings({ theme: el.value }); },
      'set-servings': function (el) {
        var n = parseInt(el.value, 10);
        if (n > 0 && n <= 100) STORE.updateSettings({ defaultServings: n });
        else { UI.toast('Enter a whole number from 1 to 100', { type: 'error' }); UI.render({ force: true }); }
      },
      'import': function (el) { if (el.files && el.files[0]) doImport(el.files[0]); }
    });
    UI.on(root, 'click', {
      'export': function () { UI.download(STORE.exportFilename(), STORE.exportJSON(), 'application/json'); UI.toast('Backup downloaded', { type: 'success' }); },
      'reset': function () { doReset(false); },
      'reset-empty': function () { doReset(true); }
    });
  }

  function doReset(empty) {
    UI.confirm(empty ? 'Erase ALL recipes, plans, pantry and settings? Consider exporting a backup first.' : 'Replace all data with the sample recipes and default settings? Consider exporting a backup first.',
      { title: empty ? 'Erase everything?' : 'Reset all data?', danger: true, confirmLabel: empty ? 'Erase everything' : 'Reset' }).then(function (ok) {
      if (!ok) return;
      STORE.resetAll({ empty: empty });
      report = null;
      UI.toastUndo(empty ? 'All data erased' : 'Data reset');
    });
  }

  UI.register('settings', { title: 'Settings', render: render, unmount: function () { report = null; } });
})();
