// node tests/run.js [name ...]   Runs each tests/*.test.js, a few at a time.
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const names = process.argv.slice(2), files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js') && (!names.length || names.some(n => f.startsWith(n))));
let failed = 0;
const one = f => new Promise(done => {
  const t = Date.now(), p = spawn(process.execPath, ['-e', `
    const tests = require(${JSON.stringify(path.join(__dirname, f))});
    (async () => { let bad = 0; for (const [name, run] of Object.entries(tests)) { const t = Date.now();
      try { const extra = await run(); console.log('  pass', name, ((Date.now() - t) / 1000).toFixed(1) + 's', extra || ''); } catch (e) { bad++; console.log('  FAIL', name, '\\n      ', e.stack.split('\\n').slice(0, 6).join('\\n       ')); } }
      process.exit(bad ? 1 : 0); })()`]);
  let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', c => { if (c) failed++; console.log(`${f} (${((Date.now() - t) / 1000).toFixed(0)}s)\n${out}`); done(); });
});
(async () => {
  const queue = files.slice();
  await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await one(queue.shift()); }));
  console.log(failed ? `${failed} file(s) failed` : 'All passed'); process.exit(failed ? 1 : 0);
})();
