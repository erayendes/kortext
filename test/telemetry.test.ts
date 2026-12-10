/**
 * Usage statistics: what makes them stay silent, what the one request looks
 * like, that every value the server sends comes from a fixed set, and that the
 * panel's page views carry no project id. Nothing here touches the network:
 * fetch is a stand-in, and every instance writes its state into a directory of its own.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createTelemetry,
  optedOut,
  SEND_TIMEOUT_MS,
  type TelemetryOptions,
} from '../server/telemetry.js';
import { jobDurationBucket } from '../server/runner.js';
import { countBucket, langBucket } from '../server/projects.js';
import { stepLabel } from '../server/docs.js';
import { readinessResult } from '../server/readiness.js';
import { buildApp } from '../server/app.js';
import { openDb } from '../server/db.js';
import { TOKEN_HEADER, ensureToken } from '../server/token.js';
import { gtagSettings, screenPage } from '../ui/src/analytics.js';

const pkgRoot = process.cwd();

interface Sent {
  url: string;
  body: any;
}

/** A telemetry instance on a user's machine: no CI, no checkout, a fetch that records. */
function fixture(extra: Partial<TelemetryOptions> = {}) {
  const sent: Sent[] = [];
  const lines: string[] = [];
  const dir = extra.dir ?? mkdtempSync(join(tmpdir(), 'kortext-telemetry-'));
  const telemetry = createTelemetry({
    env: {},
    dir,
    checkout: false,
    version: '3.4.4',
    releaseChannel: 'stable',
    installChannel: 'managed',
    stderr: (line) => lines.push(line),
    fetch: (async (url: string, init: { body: string }) => {
      sent.push({ url, body: JSON.parse(init.body) });
      return { json: async () => ({ validationMessages: [] }) };
    }) as unknown as typeof fetch,
    ...extra,
  });
  return { telemetry, sent, lines, dir };
}

const silent: [string, Partial<TelemetryOptions>][] = [
  ['KORTEXT_TELEMETRY=0', { env: { KORTEXT_TELEMETRY: '0' } }],
  ['KORTEXT_TELEMETRY=off', { env: { KORTEXT_TELEMETRY: 'off' } }],
  ['DO_NOT_TRACK=1', { env: { DO_NOT_TRACK: '1' } }],
  ['CI is set', { env: { CI: 'true' } }],
  ['NODE_ENV is test', { env: { NODE_ENV: 'test' } }],
  ['it runs from a git checkout', { checkout: true }],
];
for (const [name, extra] of silent) {
  test(`telemetry sends nothing, writes nothing and says nothing when ${name}`, async () => {
    const { telemetry, sent, lines, dir } = fixture(extra);
    telemetry.track('job_started', { kind: 'write', step: 'stack', engine: 'claude' });
    await telemetry.flush();
    assert.deepEqual(sent, []);
    assert.deepEqual(lines, []);
    assert.equal(existsSync(join(dir, 'telemetry.json')), false);
    assert.equal(telemetry.pageConfig(), undefined);
    assert.equal(telemetry.enabled(), false);
    rmSync(dir, { recursive: true, force: true });
  });
}

test('the user can switch it off even in debug mode', async () => {
  const { telemetry, sent } = fixture({
    env: { KORTEXT_TELEMETRY: '0', KORTEXT_TELEMETRY_DEBUG: '1' },
  });
  telemetry.track('server_started', {});
  await telemetry.flush();
  assert.deepEqual(sent, []);
  assert.equal(optedOut({ DO_NOT_TRACK: '1' }), true);
  assert.equal(optedOut({ KORTEXT_TELEMETRY: 'false' }), true);
  assert.equal(optedOut({}), false);
});

test('it is on by default on a user machine', async () => {
  const { telemetry, sent } = fixture();
  telemetry.track('server_started', { install: 'managed', companion: 'false' });
  await telemetry.flush();
  assert.equal(sent.length, 1);
});

test('this very run is off, through the real switches', () => {
  // The module-level instance every other test file imports: this is a git checkout.
  assert.equal(createTelemetry().enabled(), false);
});

test('one event goes out in the Measurement Protocol shape', async () => {
  const { telemetry, sent } = fixture();
  telemetry.setUserProperties({ engine_primary: 'claude', project_count: '2_5' });
  telemetry.track('job_completed', {
    kind: 'write',
    step: 'stack',
    engine: 'claude',
    duration_bucket: '1_5m',
  });
  await telemetry.flush();

  const { url, body } = sent[0]!;
  assert.match(
    url,
    /^https:\/\/www\.google-analytics\.com\/mp\/collect\?measurement_id=G-5GYNZ257M9&api_secret=DNu7oHGQQgqKaJmTyplgnA$/,
  );
  assert.match(body.client_id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.equal(body.events.length, 1);
  const [event] = body.events;
  assert.equal(event.name, 'job_completed');
  assert.equal(event.params.step, 'stack');
  assert.equal(event.params.duration_bucket, '1_5m');
  assert.equal(event.params.app_version, '3.4.4');
  assert.equal(event.params.release_channel, 'stable');
  assert.equal(event.params.engagement_time_msec, 1);
  assert.match(event.params.session_id, /^\d+$/);
  assert.equal(body.user_properties.engine_primary.value, 'claude');
  assert.equal(body.user_properties.project_count.value, '2_5');
  assert.equal(body.user_properties.install_channel.value, 'managed');
});

test('one session per process, one client_id per install, kept in the state file', async () => {
  const first = fixture();
  first.telemetry.track('a_event');
  first.telemetry.track('b_event');
  await first.telemetry.flush();
  assert.equal(
    first.sent[0]!.body.events[0].params.session_id,
    first.sent[1]!.body.events[0].params.session_id,
  );
  assert.equal(first.sent[0]!.body.client_id, first.sent[1]!.body.client_id);

  const again = fixture({ dir: first.dir });
  again.telemetry.track('c_event');
  await again.telemetry.flush();
  assert.equal(again.sent[0]!.body.client_id, first.sent[0]!.body.client_id);
  const state = JSON.parse(readFileSync(join(first.dir, 'telemetry.json'), 'utf8'));
  assert.equal(state.clientId, first.sent[0]!.body.client_id);
  // The panel joins the same user: pageConfig hands over this very id.
  assert.equal(again.telemetry.pageConfig()?.clientId, state.clientId);
  assert.equal(again.telemetry.pageConfig()?.id, 'G-5GYNZ257M9');
});

test('GA4 limits hold: 25 parameters, 100 characters, snake_case names', async () => {
  const { telemetry, sent } = fixture();
  const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`p_${i}`, 'v']));
  telemetry.track('many_params', many);
  telemetry.track('odd_params', {
    'bad.name': 'x',
    BadName: 'x',
    long_value: 'x'.repeat(300),
    nothing: undefined,
    count: 3,
  });
  telemetry.track('bad.event');
  telemetry.track('x'.repeat(41));
  await telemetry.flush();
  assert.deepEqual(
    sent.map((s) => s.body.events[0].name),
    ['many_params', 'odd_params'],
  );
  assert.equal(Object.keys(sent[0]!.body.events[0].params).length, 25);
  const odd = sent[1]!.body.events[0].params;
  assert.equal('bad.name' in odd, false);
  assert.equal('BadName' in odd, false);
  assert.equal('nothing' in odd, false);
  assert.equal(odd.long_value.length, 100);
  assert.equal(odd.count, 3);
});

test('a caller cannot overwrite the version or the channel', async () => {
  const { telemetry, sent } = fixture();
  telemetry.track('x_event', { app_version: 'evil', release_channel: 'evil' });
  await telemetry.flush();
  assert.equal(sent[0]!.body.events[0].params.app_version, '3.4.4');
  assert.equal(sent[0]!.body.events[0].params.release_channel, 'stable');
});

test('it never throws and never waits, even when fetch fails or hangs', async () => {
  const failing = fixture({
    fetch: (() => {
      throw new Error('boom');
    }) as unknown as typeof fetch,
  });
  assert.doesNotThrow(() => failing.telemetry.track('x_event'));
  await failing.telemetry.flush();

  const hanging = fixture({ fetch: (() => new Promise(() => {})) as unknown as typeof fetch });
  const t0 = Date.now();
  hanging.telemetry.track('x_event');
  assert.ok(Date.now() - t0 < 100);
  await hanging.telemetry.flush(60);
  assert.ok(Date.now() - t0 < SEND_TIMEOUT_MS);
});

test('debug mode posts to the validation endpoint and prints what Google says', async () => {
  const urls: string[] = [];
  const { telemetry, lines } = fixture({
    env: { KORTEXT_TELEMETRY_DEBUG: '1' },
    checkout: true,
    fetch: (async (url: string) => {
      urls.push(url);
      return {
        json: async () => ({
          validationMessages: [{ fieldPath: 'events[0].name', description: 'reserved' }],
        }),
      };
    }) as unknown as typeof fetch,
  });
  telemetry.track('x_event');
  await telemetry.flush();
  assert.ok(urls[0]!.startsWith('https://www.google-analytics.com/debug/mp/collect?'));
  assert.ok(lines.some((l) => l.includes('events[0].name') && l.includes('reserved')));
});

test('the first-run notice prints once, on stderr, and names the switch', async () => {
  const first = fixture();
  first.telemetry.track('a_event');
  first.telemetry.track('b_event');
  await first.telemetry.flush();
  assert.equal(first.lines.length, 1);
  assert.match(first.lines[0]!, /Kortext collects anonymous usage data/);
  assert.match(first.lines[0]!, /KORTEXT_TELEMETRY=0/);
  assert.match(first.lines[0]!, /github\.com\/erayendes\/kortext/);

  const next = fixture({ dir: first.dir });
  next.telemetry.track('c_event');
  await next.telemetry.flush();
  assert.deepEqual(next.lines, []);
});

test('job durations fall into five buckets', () => {
  assert.equal(jobDurationBucket(0), 'lt1m');
  assert.equal(jobDurationBucket(59_999), 'lt1m');
  assert.equal(jobDurationBucket(60_000), '1_5m');
  assert.equal(jobDurationBucket(5 * 60_000), '5_15m');
  assert.equal(jobDurationBucket(15 * 60_000), '15_60m');
  assert.equal(jobDurationBucket(60 * 60_000), 'gt60m');
});

test('a step is a workflow name, never a file prime named', () => {
  assert.equal(stepLabel(pkgRoot, 'BRIEF.md'), 'brief');
  assert.equal(stepLabel(pkgRoot, 'STACK.md'), 'stack');
  assert.equal(stepLabel(pkgRoot, '.kopeng/'), 'kopeng_plan');
  assert.equal(stepLabel(pkgRoot, 'ACME-SECRET-ROADMAP.md'), 'other');
  assert.equal(stepLabel(pkgRoot, '../../etc/passwd'), 'other');
  for (const label of ['brief', 'stack', 'kopeng_plan']) assert.match(label, /^[a-z0-9_]{1,40}$/);
});

test('the document language is a code from a short list, never the text', () => {
  assert.equal(langBucket(''), 'none');
  assert.equal(langBucket('  '), 'none');
  assert.equal(langBucket('Türkçe'), 'tr');
  assert.equal(langBucket('Turkish'), 'tr');
  assert.equal(langBucket('tr-TR'), 'tr');
  assert.equal(langBucket('English'), 'en');
  assert.equal(langBucket('en-GB'), 'en');
  assert.equal(langBucket('Deutsch'), 'de');
  assert.equal(langBucket('español'), 'es');
  assert.equal(langBucket('Klingon, like our CEO Jane wants'), 'other');
});

test('project counts and readiness verdicts are fixed sets', () => {
  assert.deepEqual([0, 1, 2, 5, 6, 20, 21, 400].map(countBucket), [
    '0',
    '1',
    '2_5',
    '2_5',
    '6_20',
    '6_20',
    'gt20',
    'gt20',
  ]);
  assert.equal(readinessResult({ ready: true, stage: 'judgment' }), 'pass');
  assert.equal(readinessResult({ ready: true, stage: 'floor' }), 'pass');
  assert.equal(readinessResult({ ready: false, stage: 'floor' }), 'fail_floor');
  assert.equal(readinessResult({ ready: false, stage: 'judgment' }), 'fail_judgment');
  assert.equal(readinessResult({ ready: false, stage: 'error' }), 'error');
});

test('the panel gets no analytics config while telemetry is off', async () => {
  const work = mkdtempSync(join(tmpdir(), 'kortext-telemetry-app-'));
  const dbPath = join(work, 'db.sqlite');
  const db = openDb(dbPath);
  const server = buildApp(db, pkgRoot, dbPath).listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  try {
    const port = (server.address() as { port: number }).port;
    const res = await fetch(`http://127.0.0.1:${port}/api/telemetry`, {
      headers: { [TOKEN_HEADER]: ensureToken(dbPath) },
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { config: null });
    // Behind the key like every other route.
    const locked = await fetch(`http://127.0.0.1:${port}/api/telemetry`);
    assert.equal(locked.status, 401);
  } finally {
    server.close();
    db.close();
    rmSync(work, { recursive: true, force: true });
  }
});

test('a page view names the screen, never the project in the address bar', () => {
  for (const screen of ['list', 'project', 'docs', 'readiness', 'transfer'] as const) {
    const page = screenPage('http://localhost:3441', screen);
    assert.equal(page.page_location, `http://localhost:3441/${screen}`);
    assert.match(page.page_title, /^Kortext · [A-Z][a-z]+$/);
  }
  const settings = gtagSettings(
    {
      id: 'G-TEST000000',
      clientId: '11111111-2222-3333-4444-555555555555',
      appVersion: '3.4.4',
      releaseChannel: 'stable',
      debug: false,
    },
    'http://localhost:3441',
  );
  assert.deepEqual(settings, {
    client_id: '11111111-2222-3333-4444-555555555555',
    send_page_view: false,
    page_location: 'http://localhost:3441/',
    page_referrer: '',
    client_storage: 'none',
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    app_version: '3.4.4',
    release_channel: 'stable',
  });
});
