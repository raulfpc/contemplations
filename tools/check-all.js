// Runs every check, several at a time (three per processor: they mostly wait for animations), each with its own preview
// folder so they cannot interfere. Same checks as running the files one by one; exits 1 if any fails.
//   node tools/check-all.js            JOBS=1 to run them in order
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');
const SHARDS = 9; // the affordance audit: discovery + eight parts
const SUITES = [ // the longest first
  ...['BC', 'AE', 'FGH', 'IJD'].map(PART => ({ name: `library ${PART}`, file: 'check-library.js', env: { PART } })),
  ...Array.from({ length: SHARDS }, (_, k) => ({ name: `affordances ${k}/${SHARDS}`, file: 'check-affordances.js', env: { SHARD: `${k}/${SHARDS}` } })),
  { name: 'geometry', file: 'check-geometry.js' },
  { name: 'interactions', file: 'check-interactions.js' }, { name: 'text', file: 'check-text.js' },
];
const jobs = Number(process.env.JOBS) || Math.max(2, Math.min(SUITES.length, os.cpus().length * 3));
let failed = 0;
const run = s => new Promise(done => {
  const t0 = Date.now(); let out = '';
  const p = spawn(process.execPath, [path.join(__dirname, s.file)], { env: { ...process.env, ...s.env, OUT_DIR: path.join(__dirname, '..', 'out', 'run-' + s.name.replace(/\W+/g, '-')) } });
  p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (out += d));
  p.on('close', code => {
    const pass = (out.match(/^PASS /gm) || []).length;
    if (code) { failed++; console.log(`FAILED ${s.name} (${pass} passed)\n` + out.split('\n').filter(l => !/^PASS |^$/.test(l)).join('\n')); }
    else console.log(`ok ${s.name}: ${pass} checks, ${Math.round((Date.now() - t0) / 1000)} s`);
    done();
  });
});
(async () => {
  const queue = [...SUITES];
  await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await run(queue.shift()); }));
  console.log(failed ? `\n${failed} suite(s) failed` : '\nAll suites passed');
  process.exit(failed ? 1 : 0);
})();
