import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { openDb, logPathFor, logRootDir } from '../server/db.js';
import { buildApp } from '../server/app.js';
import { createProject } from '../server/projects.js';
import { analysisComplete, docPath, docVersion, listDocs } from '../server/docs.js';
import {
  abortRuns,
  advance,
  failStaleJobs,
  listJobs,
  recheckDependents,
  removeRunLogs,
} from '../server/runner.js';
import { forgetDetectedEngines } from '../server/engines.js';
import { TOKEN_HEADER, ensureToken } from '../server/token.js';

const pkgRoot = process.cwd();
const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check: () => boolean) {
  for (let i = 0; i < 250; i++) {
    if (check()) return;
    await wait();
  }
  assert.fail('timed out waiting for the stand-in');
}

async function fixture(t: TestContext) {
  const work = mkdtempSync(join(tmpdir(), 'kortext-release-'));
  const path = join(work, 'db.sqlite');
  const db = openDb(path);
  const p = createProject(
    db,
    { name: 'Release', code: 'REL', repoPath: join(work, 'repo') },
    pkgRoot,
  );
  for (const d of listDocs(db, p, pkgRoot)) {
    writeFileSync(
      docPath(p, d.rel),
      '---\nstatus: approved\n---\n\n' +
        'A shared shopping list for households. '.repeat(15) +
        '\n\n## Revision Requests\n',
    );
  }
  db.prepare('UPDATE projects SET paused = 1 WHERE id = ?').run(p.id);
  const bin = join(work, 'bin');
  mkdirSync(bin);
  const script = join(bin, 'claude');
  writeFileSync(
    script,
    `#!${process.execPath}
const fs = require('node:fs');
let prompt = '';
process.stdin.on('data', chunk => prompt += chunk);
process.stdin.on('end', async () => {
  fs.appendFileSync('prompts.txt', prompt + '\\n=====\\n');
  const mode = fs.existsSync('mode.json') ? JSON.parse(fs.readFileSync('mode.json')) : {};
  if (mode.delay) await new Promise(r => setTimeout(r, mode.delay));
  if (mode.fail) process.exit(12);
  if (prompt.includes('by hand')) {
    const path = prompt.match(/Write your verdict to (\\S+) and NOTHING/)[1];
    fs.writeFileSync(path, JSON.stringify({carried: [1], questions: ['Kaç üye olabilir?']}));
  } else if (prompt.includes('readiness gate')) {
    fs.writeFileSync('.kortext/.readiness.json', JSON.stringify({ready: true}));
  } else if (prompt.includes('Write your verdict to')) {
    const path = prompt.match(/Write your verdict to (\\S+) and NOTHING/)[1];
    fs.writeFileSync(path, JSON.stringify({needsChange: false}));
  } else {
    const rel = prompt.match(/Produce EXACTLY this file and nothing else: \\.kortext\\/([^\\n]+)/)[1];
    fs.writeFileSync('.kortext/' + rel, '---\\nstatus: draft\\n---\\n\\nRevision ' + Date.now());
  }
});
`,
  );
  chmodSync(script, 0o755);
  for (const name of ['codex', 'gemini']) {
    const other = join(bin, name);
    writeFileSync(other, `#!${process.execPath}\nprocess.exit(97);\n`);
    chmodSync(other, 0o755);
  }
  const oldPath = process.env.PATH;
  process.env.PATH = bin + delimiter + oldPath;
  forgetDetectedEngines();
  const server = buildApp(db, pkgRoot, path).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const port = (server.address() as { port: number }).port;
  t.after(async () => {
    db.prepare('UPDATE projects SET paused = 1').run();
    abortRuns(p.id);
    await until(() => !listJobs(db, p.id).some((j) => j.status === 'running'));
    await wait(50);
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    process.env.PATH = oldPath;
    forgetDetectedEngines();
    rmSync(work, { recursive: true, force: true });
  });
  const request = (suffix: string, body: unknown, method = 'POST') =>
    fetch(`http://127.0.0.1:${port}/api/projects/${p.id}/${suffix}`, {
      method,
      headers: { 'Content-Type': 'application/json', [TOKEN_HEADER]: ensureToken(path) },
      body: JSON.stringify(body),
    });
  const engine = { id: 'stand-in', binary: script, args: [], installHint: '' };
  return { work, db, p, request, engine };
}

test('restart preserves the brief verbatim and Kopeng, clears analysis and stays paused', async (t) => {
  const { db, p, request } = await fixture(t);
  const brief = docPath(p, 'BRIEF.md');
  const product = docPath(p, 'PRODUCT.md');
  const kopeng = join(p.repo_path, '.kopeng', 'tasks');
  mkdirSync(kopeng, { recursive: true });
  writeFileSync(join(kopeng, 'KEEP.md'), 'Independent Kopeng work');
  for (const status of ['draft', 'approved', null]) {
    const original = `---\nstatus: ${status}\n---\n\n# Brief\nİlk fikrim — keep every byte.\n`;
    db.prepare('UPDATE projects SET kind = ?, paused = 0 WHERE id = ?').run(
      status ? 'new' : 'existing',
      p.id,
    );
    if (status) writeFileSync(brief, original);
    else rmSync(brief);
    writeFileSync(product, '---\nstatus: approved\n---\nOld analysis');
    writeFileSync(join(p.repo_path, '.kortext', '.readiness.json'), '{"ready":true}');
    db.prepare(
      "INSERT INTO jobs (project_id, doc_rel, status) VALUES (?, 'PRODUCT.md', 'done')",
    ).run(p.id);
    db.prepare(
      "INSERT INTO pending_rechecks (project_id, source_rel, reader_rel) VALUES (?, 'PRODUCT.md', 'STACK.md')",
    ).run(p.id);

    const response = await request('restart', {});
    assert.equal(response.status, 200, await response.text());
    if (status) assert.equal(readFileSync(brief, 'utf8'), original);
    else assert.equal(existsSync(brief), false, 'existing projects do not gain a brief');
    assert.equal(readFileSync(join(kopeng, 'KEEP.md'), 'utf8'), 'Independent Kopeng work');
    assert.doesNotMatch(readFileSync(product, 'utf8'), /Old analysis/);
    assert.equal(existsSync(join(p.repo_path, '.kortext', '.readiness.json')), false);
    assert.equal(listJobs(db, p.id).length, 0);
    assert.equal(db.prepare('SELECT 1 FROM pending_rechecks').get(), undefined);
    assert.equal(
      (db.prepare('SELECT paused FROM projects WHERE id = ?').get(p.id) as { paused: number })
        .paused,
      1,
    );
  }
});

test('cancel removes Kortext only and preserves Kopeng and user-owned project files', async (t) => {
  const { db, p, request } = await fixture(t);
  const kopeng = join(p.repo_path, '.kopeng', 'tasks');
  mkdirSync(kopeng, { recursive: true });
  writeFileSync(join(kopeng, 'KEEP.md'), 'Independent task');
  const agents = join(p.repo_path, 'AGENTS.md');
  writeFileSync(agents, '# My rules\n\n' + readFileSync(agents, 'utf8'));
  writeFileSync(
    join(p.repo_path, 'CLAUDE.md'),
    '# My instructions\n<!-- kortext --> Read AGENTS.md and the .kortext/ docs before any work.\n',
  );
  writeFileSync(join(p.repo_path, 'app.txt'), 'My source');
  const log = logPathFor(db, `p${p.id}-PRODUCT.md.log`);
  mkdirSync(logRootDir(db), { recursive: true });
  writeFileSync(log, 'Kortext run');

  const response = await request('cancel', {});
  assert.equal(response.status, 200, await response.text());
  assert.equal(existsSync(join(p.repo_path, '.kortext')), false);
  assert.equal(existsSync(log), false);
  assert.equal(db.prepare('SELECT 1 FROM projects WHERE id = ?').get(p.id), undefined);
  assert.equal(readFileSync(join(kopeng, 'KEEP.md'), 'utf8'), 'Independent task');
  assert.equal(readFileSync(agents, 'utf8'), '# My rules\n');
  assert.equal(readFileSync(join(p.repo_path, 'CLAUDE.md'), 'utf8'), '# My instructions\n');
  assert.equal(readFileSync(join(p.repo_path, 'app.txt'), 'utf8'), 'My source');
});

test('one press settles the whole list: the accepted share a rewrite, the refused enter the ledger', async (t) => {
  const { p, request } = await fixture(t);
  writeFileSync(
    docPath(p, 'STACK.md'),
    '---\nstatus: approved\n---\n\n## Revision Requests\n\n- `PRODUCT.md` — fix the Plausible line\n',
  );
  writeFileSync(
    docPath(p, 'SECURITY.md'),
    '---\nstatus: approved\n---\n\n## Revision Requests\n\n- `PRODUCT.md` — list the personal data\n',
  );
  writeFileSync(docPath(p, 'PRODUCT.md'), '---\nstatus: approved\n---\n\n# Product\n');

  const res = await request('docs/settle-requests', {
    rel: 'PRODUCT.md',
    apply: [{ from: 'STACK.md', reason: 'fix the Plausible line' }],
    deny: [{ from: 'SECURITY.md', reason: 'list the personal data' }],
  });
  assert.equal(res.status, 202);
  assert.deepEqual(await res.json(), {
    applied: 1,
    denied: 1,
    answered: 0,
    sent: 0,
    discarded: 0,
  });

  // Both requests travelled to PRODUCT.md when their authors were approved,
  // and both are settled there: the denial ticked with prime's reason under
  // it, where the next writer reads, and nothing left behind in SECURITY.md.
  const product = readFileSync(docPath(p, 'PRODUCT.md'), 'utf8');
  assert.match(
    product,
    /## Decisions\n\n- `SECURITY.md` — list the personal data\n {2}- no change made/,
  );
  assert.doesNotMatch(product, /from `SECURITY.md`/);
  assert.doesNotMatch(product, /## Conflicts/);
  assert.doesNotMatch(readFileSync(docPath(p, 'SECURITY.md'), 'utf8'), /list the personal data/);
  // The applied one is a single revision, not one run per demand.
  assert.match(product, /status: draft/);

  // Nothing is left to settle twice.
  assert.equal(
    (
      await request('docs/settle-requests', {
        rel: 'PRODUCT.md',
        apply: [],
        deny: [{ from: 'SECURITY.md', reason: 'list the personal data' }],
      })
    ).status,
    409,
  );
});

test('approving records a version, and the body it records is the same document', async (t) => {
  const { p, db, request } = await fixture(t);
  const path = docPath(p, 'PRODUCT.md');
  const drafted = '---\nstatus: draft\n---\n\n# Product\n\nOne paragraph.\n';
  writeFileSync(path, drafted);
  const { recordVersion, listVersions } = await import('../server/docs.js');
  recordVersion(db, p, 'PRODUCT.md', drafted, 'agent', null);

  assert.equal(
    (await request('docs/approve', { rel: 'PRODUCT.md', expectedVersion: docVersion(drafted) }))
      .status,
    200,
  );

  // Without this the file on disk no longer matches the recorded head and the
  // panel refuses to diff — the diff would vanish the moment prime approved.
  const [head, agent] = listVersions(db, p, 'PRODUCT.md');
  assert.equal(head!.source, 'prime');
  assert.equal(head!.sha, docVersion(readFileSync(path, 'utf8')));
  // Approving rewrites `status:` and nothing else, so the two versions differ as
  // files and are the same document. The diff reads the body, so it walks past
  // this one rather than reporting that nothing changed.
  assert.notEqual(head!.sha, agent!.sha);
  assert.equal(head!.bodySha, agent!.bodySha);
});

test('an outgoing request is sent or discarded by prime, and holds approval until then', async (t) => {
  const { p, db, request } = await fixture(t);
  const draft = [
    '---',
    'status: draft',
    '---',
    '',
    '# Stack',
    '',
    '## Change Requests',
    '',
    '- `PRODUCT.md` — name the region',
    '- `PRODUCT.md` — drop the free tier',
    '',
  ].join('\n');
  writeFileSync(docPath(p, 'STACK.md'), draft);
  writeFileSync(docPath(p, 'PRODUCT.md'), '---\nstatus: approved\n---\n\n# Product\n');

  // Undecided outgoing requests hold approval, like an open question does.
  assert.equal(
    (await request('docs/approve', { rel: 'STACK.md', expectedVersion: docVersion(draft) })).status,
    409,
  );

  const res = await request('docs/settle-requests', {
    rel: 'STACK.md',
    apply: [],
    deny: [],
    answers: [],
    send: [{ target: 'PRODUCT.md', reason: 'name the region' }],
    discard: [{ target: 'PRODUCT.md', reason: 'drop the free tier' }],
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { applied: 0, denied: 0, sent: 1, discarded: 1 });

  // Both leave STACK.md at once; the discarded one lives nowhere. The
  // accepted one lands at PRODUCT.md with the decision written under it, so
  // the target opens with it ticked — prime decided once — and nothing is
  // rewritten until PRODUCT's own Apply carries it with everything else owed.
  const stack = readFileSync(docPath(p, 'STACK.md'), 'utf8');
  assert.doesNotMatch(stack, /name the region|drop the free tier/);
  const product = readFileSync(docPath(p, 'PRODUCT.md'), 'utf8');
  assert.match(product, /- \[ \] from `STACK\.md` — name the region\n  - accepted on STACK\.md/);
  assert.doesNotMatch(product, /drop the free tier/);
  assert.equal(
    listJobs(db, p.id).find((j) => j.doc_rel === 'PRODUCT.md'),
    undefined,
  );
  assert.deepEqual(listDocs(db, p, pkgRoot).find((d) => d.rel === 'PRODUCT.md')!.revisionRequests, [
    { from: 'STACK.md', reason: 'name the region', presumed: 'accept' },
  ]);

  // Nothing left to decide — approval passes.
  assert.equal(
    (
      await request('docs/approve', {
        rel: 'STACK.md',
        expectedVersion: docVersion(stack),
        force: true,
      })
    ).status,
    200,
  );
});

test('a document still wearing the template cannot be approved without insisting', async (t) => {
  const { p, request } = await fixture(t);
  const path = docPath(p, 'DATABASE.md');
  // What the real test produced: the pattern heading kept, the body answered.
  const written = [
    '---',
    'status: draft',
    '---',
    '',
    '# Database Schema',
    '',
    '## Database Overview',
    '',
    'This project carries no persistence layer.',
    '',
    '### Table: `[table_name]`',
    '',
  ].join('\n');
  writeFileSync(path, written);

  const refused = await request('docs/approve', {
    rel: 'DATABASE.md',
    expectedVersion: docVersion(written),
  });
  assert.equal(refused.status, 409);
  const said = (await refused.json()) as { placeholders?: string[] };
  assert.ok(
    said.placeholders?.some((l) => l.includes('[table_name]')),
    'the refusal names the line to fill',
  );
  assert.match(readFileSync(path, 'utf8'), /status: draft/);

  // Prime can still say it is fine.
  assert.equal(
    (
      await request('docs/approve', {
        rel: 'DATABASE.md',
        expectedVersion: docVersion(written),
        force: true,
      })
    ).status,
    200,
  );
  assert.match(readFileSync(path, 'utf8'), /status: approved/);
});

test('approval and saving reject stale text and a writer in flight', async (t) => {
  const { db, p, request } = await fixture(t);
  const path = docPath(p, 'PRODUCT.md');
  const original = '---\nstatus: draft\n---\n\nOriginal';
  writeFileSync(path, original);
  assert.equal(
    (
      await request(
        'docs/content',
        { rel: 'PRODUCT.md', content: original + '\nA', expectedVersion: docVersion(original) },
        'PUT',
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await request(
        'docs/content',
        { rel: 'PRODUCT.md', content: original + '\nB', expectedVersion: docVersion(original) },
        'PUT',
      )
    ).status,
    409,
  );
  assert.equal(
    (await request('docs/approve', { rel: 'PRODUCT.md', expectedVersion: docVersion(original) }))
      .status,
    409,
  );
  assert.equal((await request('docs/approve', { rel: 'PRODUCT.md' })).status, 428);
  const current = readFileSync(path, 'utf8');
  db.prepare("INSERT INTO jobs (project_id, doc_rel) VALUES (?, 'PRODUCT.md')").run(p.id);
  assert.equal(
    (await request('docs/approve', { rel: 'PRODUCT.md', expectedVersion: docVersion(current) }))
      .status,
    409,
  );
  assert.equal(readFileSync(path, 'utf8'), current);
  db.prepare("UPDATE jobs SET status = 'done'").run();
  assert.equal(
    (await request('docs/approve', { rel: 'PRODUCT.md', expectedVersion: docVersion(current) }))
      .status,
    200,
  );
});

test('a hand edit goes back to draft and its author reviews it', async (t) => {
  const { db, p, request } = await fixture(t);
  db.prepare('UPDATE projects SET paused = 0').run();
  const path = docPath(p, 'PRODUCT.md');
  writeFileSync(
    path,
    readFileSync(path, 'utf8') + '- [ ] from `STACK.md` — say which SMS provider sends the code\n',
  );
  const original = readFileSync(path, 'utf8');
  const res = await request(
    'docs/content',
    {
      rel: 'PRODUCT.md',
      expectedVersion: docVersion(original),
      content: original + '\nTwilio sends it.\n',
    },
    'PUT',
  );
  assert.equal(res.status, 200);
  assert.match(readFileSync(path, 'utf8'), /status: draft/);
  // Nothing checks a hand edit for its readers until prime approves it again.
  const rechecks = db.prepare('SELECT count(*) n FROM pending_rechecks').get() as { n: number };
  assert.equal(rechecks.n, 0);
  await until(() => listJobs(db, p.id).some((j) => j.kind === 'review' && j.status !== 'running'));
  assert.equal(listJobs(db, p.id).find((j) => j.kind === 'review')?.status, 'done');
  const after = readFileSync(path, 'utf8');
  assert.doesNotMatch(after, /from `STACK.md`/, 'the carried request is removed');
  assert.match(after, /## Questions for Prime\n\n- Kaç üye olabilir\?/, 'the gap is a question');
});

test('a brief rewritten outside the panel has its readers read against it again', async (t) => {
  const { work, db, p, engine } = await fixture(t);
  db.prepare('UPDATE projects SET paused = 0').run();
  const brief = docPath(p, 'BRIEF.md');
  writeFileSync(
    join(p.repo_path, '.kortext', '.readiness.json'),
    JSON.stringify({ ready: true, stage: 'judgment', questions: [], briefHash: 'judged-before' }),
  );
  // An editor saved it: no route ran, nothing was queued.
  writeFileSync(brief, readFileSync(brief, 'utf8') + '\nPayments go through Paddle.\n');
  await advance(db, p, engine, pkgRoot);
  const checked = listJobs(db, p.id)
    .filter((j) => j.kind === 'recheck')
    .map((j) => j.doc_rel);
  assert.ok(checked.includes('PRODUCT.md'), 'PRODUCT reads the brief');
  assert.ok(checked.includes('STACK.md'), 'so does STACK');
  assert.ok(existsSync(join(work, 'repo')));
});

test('interrupted rechecks survive reopening the database and retry once', async (t) => {
  const { db, p, engine, work } = await fixture(t);
  writeFileSync(join(p.repo_path, 'mode.json'), JSON.stringify({ delay: 300 }));
  db.prepare('UPDATE projects SET paused = 0').run();
  recheckDependents(db, p, 'PRODUCT.md', engine, pkgRoot);
  await until(() => listJobs(db, p.id).some((j) => j.kind === 'recheck' && j.status === 'running'));
  db.prepare('UPDATE projects SET paused = 1').run();
  abortRuns(p.id);
  await until(() => !listJobs(db, p.id).some((j) => j.status === 'running'));
  await wait(50);
  const resumed = openDb(join(work, 'db.sqlite'));
  try {
    failStaleJobs(resumed, pkgRoot);
    assert.ok(resumed.prepare('SELECT 1 FROM pending_rechecks').get());
    writeFileSync(join(p.repo_path, 'mode.json'), '{}');
    resumed.prepare('UPDATE projects SET paused = 0').run();
    await advance(resumed, p, engine, pkgRoot);
    assert.equal(resumed.prepare('SELECT 1 FROM pending_rechecks').get(), undefined);
    assert.equal(analysisComplete(resumed, p, pkgRoot), true);
  } finally {
    resumed.close();
  }
});

test('Retry repeats the failed revision notes and settles its matching demand', async (t) => {
  const { db, p, request } = await fixture(t);
  writeFileSync(join(p.repo_path, 'mode.json'), JSON.stringify({ fail: true }));
  db.prepare('UPDATE projects SET paused = 0').run();
  const source = docPath(p, 'STACK.md');
  writeFileSync(
    source,
    readFileSync(source, 'utf8') + '\n- `PRODUCT.md` — Keep the household rule.\n',
  );
  const notes = [
    '[STACK.md asks] Keep the household rule.',
    '[prime decides] Preserve offline access.',
  ];
  assert.equal((await request('docs/revise', { rel: 'PRODUCT.md', notes })).status, 202);
  await until(() => listJobs(db, p.id)[0]?.status === 'failed');
  assert.deepEqual(JSON.parse(listJobs(db, p.id)[0].notes), notes);
  writeFileSync(join(p.repo_path, 'mode.json'), '{}');
  assert.equal((await request('docs/retry', { rel: 'PRODUCT.md' })).status, 202);
  await until(() => listJobs(db, p.id)[0]?.status === 'done');
  assert.deepEqual(JSON.parse(listJobs(db, p.id)[0].notes), notes);
  assert.match(readFileSync(docPath(p, 'PRODUCT.md'), 'utf8'), /Revision/);
  assert.equal(
    listDocs(db, p, pkgRoot).find((d) => d.rel === 'PRODUCT.md')!.revisionRequests.length,
    0,
  );
});

test('symlink aliases and new folders below them cannot register twice', async (t) => {
  const { db, p, work } = await fixture(t);
  const alias = join(work, 'alias');
  symlinkSync(p.repo_path, alias, 'dir');
  assert.throws(
    () => createProject(db, { name: 'Alias', code: 'ALI', repoPath: alias }, pkgRoot),
    /already the project/,
  );
  createProject(db, { name: 'Child', code: 'CHI', repoPath: join(alias, 'child') }, pkgRoot);
  assert.throws(
    () =>
      createProject(
        db,
        { name: 'Again', code: 'AGA', repoPath: join(p.repo_path, 'child') },
        pkgRoot,
      ),
    /already the project/,
  );
});

test('sibling databases retain separate logs after both are opened', () => {
  const work = mkdtempSync(join(tmpdir(), 'kortext-logs-'));
  const a = openDb(join(work, 'a.sqlite'));
  const b = openDb(join(work, 'b.sqlite'));
  try {
    assert.notEqual(logRootDir(a), logRootDir(b));
    for (const db of [a, b]) {
      mkdirSync(logRootDir(db));
      writeFileSync(logPathFor(db, 'p1-plan.log'), 'log');
    }
    removeRunLogs(1, logRootDir(a));
    assert.equal(existsSync(logPathFor(a, 'p1-plan.log')), false);
    assert.equal(existsSync(logPathFor(b, 'p1-plan.log')), true);
  } finally {
    a.close();
    b.close();
    rmSync(work, { recursive: true, force: true });
  }
});

test('Continue with an unapproved brief says so instead of starting nothing', async (t) => {
  const { db, p, request } = await fixture(t);
  db.prepare('UPDATE projects SET paused = 0').run();
  // A brief edited outside the panel can lose its frontmatter: no status at all.
  writeFileSync(docPath(p, 'BRIEF.md'), '# Brief\n\nRewritten by hand.\n');
  const res = await request('run-next', {});
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /brief is not approved/);
  assert.equal(listJobs(db, p.id).length, 0);
});
