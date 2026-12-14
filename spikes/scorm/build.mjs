// Builds spikes/scorm/out/scorm12-spike.zip : a minimal SCORM 1.2 package whose
// only job is to show what your LMS does. Run: npm run spike:scorm
import JSZip from 'jszip';
import { mkdirSync, writeFileSync } from 'node:fs';

const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="fader-fluency-spike" version="1"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="org1">
    <organization identifier="org1">
      <title>Fader Fluency SCORM spike</title>
      <item identifier="item1" identifierref="res1">
        <title>Fader Fluency SCORM spike</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="res1" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html"/>
    </resource>
  </resources>
</manifest>
`;

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fader Fluency SCORM spike</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 46rem; margin: 1rem auto; padding: 0 1rem; }
  button { font: inherit; padding: .4rem .8rem; margin: .2rem .2rem .2rem 0; }
  pre { background: #f3f3f3; padding: .75rem; overflow: auto; max-height: 22rem; white-space: pre-wrap; }
  #status { font-weight: 600; }
</style>
</head>
<body>
<h1>SCORM 1.2 spike</h1>
<p id="status">Looking for the LMS API...</p>
<p>
  <button id="b-done">Mark completed</button>
  <button id="b-score">Set score 80</button>
  <button id="b-save">Save position (step 3)</button>
  <button id="b-commit">Commit</button>
  <button id="b-finish">Finish (LMSFinish)</button>
</p>
<p>Saved position from the LMS: <strong id="resume">(none)</strong></p>
<h2>Call log</h2>
<pre id="log"></pre>
<script>
(function () {
  var logEl = document.getElementById('log');
  function log(msg) { logEl.textContent += msg + '\\n'; }

  // SCORM 1.2 API discovery: walk up parent frames, then try the opener chain.
  function findAPI(win) {
    var tries = 0;
    while (win && !win.API && win.parent && win.parent !== win && tries < 500) { win = win.parent; tries++; }
    return win && win.API ? win.API : null;
  }
  var api = findAPI(window);
  if (!api && window.opener) api = findAPI(window.opener);

  var status = document.getElementById('status');
  if (!api) {
    status.textContent = 'No SCORM API found. The page works, but the LMS did not offer a SCORM 1.2 API.';
    log('API not found (checked parent frames and opener).');
    return;
  }
  status.textContent = 'SCORM 1.2 API found.';

  function call(name) {
    var args = Array.prototype.slice.call(arguments, 1);
    var result, err;
    try { result = api[name].apply(api, args); } catch (e) { err = e; }
    var code = api.LMSGetLastError ? api.LMSGetLastError() : '?';
    log(name + '(' + args.map(function (a) { return JSON.stringify(a); }).join(', ') + ') -> ' +
        JSON.stringify(result) + (err ? ' THREW ' + err : '') + '  [lastError ' + code + ']');
    return result;
  }

  var finished = false;
  call('LMSInitialize', '');
  var resume = call('LMSGetValue', 'cmi.core.lesson_status');
  call('LMSGetValue', 'cmi.core.student_name');
  call('LMSGetValue', 'cmi.core.entry');
  var suspend = call('LMSGetValue', 'cmi.suspend_data');
  document.getElementById('resume').textContent = suspend || '(none)';
  if (resume === 'not attempted') call('LMSSetValue', 'cmi.core.lesson_status', 'incomplete');
  call('LMSCommit', '');

  document.getElementById('b-done').onclick = function () {
    call('LMSSetValue', 'cmi.core.lesson_status', 'completed'); call('LMSCommit', '');
  };
  document.getElementById('b-score').onclick = function () {
    call('LMSSetValue', 'cmi.core.score.min', '0');
    call('LMSSetValue', 'cmi.core.score.max', '100');
    call('LMSSetValue', 'cmi.core.score.raw', '80'); call('LMSCommit', '');
  };
  document.getElementById('b-save').onclick = function () {
    call('LMSSetValue', 'cmi.suspend_data', JSON.stringify({ step: 3, savedAt: new Date().toISOString() }));
    call('LMSCommit', '');
  };
  document.getElementById('b-commit').onclick = function () { call('LMSCommit', ''); };
  document.getElementById('b-finish').onclick = function () {
    if (!finished) { finished = true; call('LMSFinish', ''); }
  };
  window.addEventListener('beforeunload', function () {
    if (!finished) { finished = true; api.LMSFinish(''); }
  });
})();
</script>
</body>
</html>
`;

const zip = new JSZip();
zip.file('imsmanifest.xml', manifest);
zip.file('index.html', page);
const out = new URL('./out/', import.meta.url);
mkdirSync(out, { recursive: true });
const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
const file = new URL('scorm12-spike.zip', out);
writeFileSync(file, buf);
console.log('Wrote', file.pathname.replace(/^\/([A-Za-z]:)/, '$1'), `(${buf.length} bytes)`);
