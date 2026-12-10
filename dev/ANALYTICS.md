# Analytics event dictionary

Kortext sends anonymous usage events to Google Analytics 4. The server uses the Measurement
Protocol (`server/telemetry.ts`); the panel uses gtag (`ui/src/analytics.ts`); the macOS menu bar
app uses Firebase Analytics and Crashlytics (`macos-app/Kortext/Telemetry.swift`). What users are
told is the README's [Telemetry](../README.md#telemetry) section (Turkish:
[docs/tr/README.md](../docs/tr/README.md#telemetri)) and [docs/MACOS.md](../docs/MACOS.md); keep
them in step with this file.

## Rules

- Event and parameter names: snake_case, at most 40 characters, no dots.
- Values are fixed sets or buckets: step names from the package's own workflows, engine ids from
  `ENGINES`, language codes, counts in buckets. Never a project name, a path, a document title, a
  file prime named, the brief, a prompt, model output, an error message or anything a user typed.
  At most 25 parameters per event, values at most 100 characters; user property values at most 36.
- Every event carries `app_version` and `release_channel` (`stable` | `beta`; a pre-release
  version is `beta`). Measurement Protocol events also carry `session_id` (one per server
  process), `engagement_time_msec: 1`, `platform` (`darwin` | `linux` | `win32` …) and
  `os_major`. Kortext has no `testflight` build; the menu bar app's debug build reports
  `internal` (only when launched with `-FIRDebugEnabled`).
- **Off** when the user opts out (`KORTEXT_TELEMETRY=0` | `false` | `off`, or `DO_NOT_TRACK=1`),
  in CI (`CI` set), under `NODE_ENV=test`, and when the package runs from a git checkout (`.git`
  beside `package.json`: development and `npm test`). On by default otherwise. Nothing is sent from
  the Vite dev server (`import.meta.env.DEV`).
- `KORTEXT_TELEMETRY_DEBUG=1` posts to `/debug/mp/collect` (records nothing) and prints Google's
  `validationMessages` to stderr. It also runs in a checkout and in CI; the opt-outs still win.
- The first run prints one notice to stderr and remembers it in `~/.kortext/telemetry.json`.
  `kortext` prints it in the terminal before the server detaches; every server start writes
  `telemetry: on …` or `telemetry: off` into its own log (`~/.kortext/kortext.db.log`).
- Sending never throws, never delays a request and gives up after 1.5 s. `POST /api/quit` waits at
  most 1.5 s for a send in flight.
- Measurement ID and API secret are the two constants at the top of `server/telemetry.ts`
  (`GA4_MEASUREMENT_ID = G-5GYNZ257M9`, `GA4_API_SECRET`). The panel gets the ID from the server.
- One user across panel and server: `GET /api/telemetry` hands the panel the server's
  `client_id` (a UUID in `~/.kortext/telemetry.json`), and gtag is configured with it,
  `client_storage: 'none'` (no cookies) and `send_page_view: false`. The route answers
  `{config: null}` while telemetry is off, and the panel then loads nothing from Google.
- The panel's address bar carries `?project=<id>&doc=<rel>`, and the `?token=` it was opened with
  is removed by a server redirect before the page loads. No analytics call reads the address:
  `page_location` is `<origin>/<screen>`, `page_title` a fixed name, `page_referrer` empty.
- **GA4 admin, web stream:** turn **Enhanced measurement off** (at least *page changes based on
  browser history events*, *outbound clicks*, *site search*, *form interactions* and *file
  downloads*). Those collect the real address and the links inside documents, which is project
  content; the panel sends its own page views.

## Server events (Measurement Protocol)

### `server_started` (`server/app.ts` `buildApp`)

Once per server process, ten seconds after start, so a menu bar app that started it has polled.

| Parameter | Values |
|---|---|
| `install` | `managed` (an npm install, under `node_modules`) \| `dev` (anything else) |
| `companion` | `true` \| `false`: the menu bar app polled in the last 30 s |

Serves: installs that actually run, and how many run beside the menu bar app. Funnel step 1.

### `engines_detected` (`server/app.ts` `buildApp`, with `server_started`)

| Parameter | Values |
|---|---|
| `count` | a number: how many agent CLIs are installed |
| `primary` | the CLI Kortext would use: an `ENGINES` id (`claude` \| `codex` \| `antigravity` \| `gemini` \| `cursor` \| `copilot` \| `opencode` \| `amp` \| `droid` \| `goose` \| `qwen` \| `cline`) \| `none` |

Serves: which CLIs people bring; how many start with none. Funnel step 2 (`count` ≥ 1).

### `project_added` (`server/projects.ts` `createProject`)

| Parameter | Values |
|---|---|
| `kind` | `new` \| `existing` |
| `doc_lang` | `none` (follow the brief) \| `en` \| `tr` \| `de` \| `fr` \| `es` \| `pt` \| `it` \| `other`; the typed text never leaves (`langBucket`) |

Serves: new against existing projects, and document languages. Funnel step 3.

### `readiness_result` (`server/readiness.ts` `check`)

A fresh verdict of the gate. A cached verdict is not counted; for an existing project, which is
re-judged on every chain pass, only a verdict that differs from the last one is.

| Parameter | Values |
|---|---|
| `result` | `pass` \| `fail_floor` (thin brief, or almost no code) \| `fail_judgment` (the CLI found the brief not enough) \| `error` (the check could not run) |
| `kind` | `new` \| `existing` |

Serves: how many briefs pass, and why the rest do not. Funnel step 4 (`result=pass`).

### `job_started` · `job_completed` · `job_failed` (`server/runner.ts` `meterJob`)

One CLI run, as a row in `jobs`: `job_started` when it starts, then exactly one of the other two.
Sent from `runStep` (write, revise), `runPlanning` (plan), `runRecheck` (recheck) and
`reviewHandEdit` (review). `job_failed` with `restart` comes from `failStaleJobs` at boot.

| Parameter | Values |
|---|---|
| `kind` | `write` (first draft) \| `revise` (rewrite with notes) \| `recheck` (a reader against a changed input) \| `review` (a hand edit read by its author) \| `plan` (the Kopeng split) |
| `step` | the document's workflow name, lower case: `brief` \| `product` \| `stack` \| `structure` \| `architecture` \| `security` \| `environment` \| `database` \| `api` \| `design` \| `growth` \| `legal` \| `content` \| `engineering` \| `test` \| `experience` \| `prompts` \| `kopeng_plan` \| `other` (a name no workflow gives; `stepLabel`) |
| `engine` | an `ENGINES` id; `unknown` on a `restart` failure (the row does not keep it) |
| `duration_bucket` | `job_completed` only: `lt1m` \| `1_5m` \| `5_15m` \| `15_60m` \| `gt60m` |
| `reason` | `job_failed` only: `timeout` (its own clock) \| `exit_code` (the CLI exited non-zero) \| `no_output` (no file, an unchanged file, a wrong status, a skeleton left, an unreadable verdict) \| `stopped` (pause, restart or cancel) \| `restart` (the server went down mid-run) |

Serves: **`job_completed` is the key event** — the first one is funnel step 5. Success rate and
duration per step and engine; why runs fail.

### `doc_approved` (`server/app.ts` `POST …/docs/approve`)

| Parameter | Values |
|---|---|
| `step` | as in `job_started` |
| `result` | `approved` \| `not_applicable` (prime agreed the document does not apply) |

Serves: review throughput. Funnel step 6.

### `doc_revised` (`server/app.ts`)

Prime sent a document back to be rewritten.

| Parameter | Values |
|---|---|
| `step` | as in `job_started` |
| `via` | `notes` (`POST …/docs/revise`) \| `requests` (`POST …/docs/settle-requests` with answers or accepted requests) \| `hand_edit` (`PUT …/docs/content` changed a document an agent writes) |

Serves: how often a draft is not accepted as written, per step.

### `analysis_complete` (`server/app.ts` `POST …/docs/approve`)

The approval that settled the last owed document (`analysisComplete` false before, true after).

| Parameter | Values |
|---|---|
| `kind` | `new` \| `existing` |

Serves: finished analyses — the handshake.

### `transfer_started` (`server/app.ts` `POST …/transfer`)

| Parameter | Values |
|---|---|
| `revision` | `true` (a rewrite of the plan with notes) \| `false` |

Serves: hand-over to Kopeng. Funnel step 7.

### `kopeng_approved` (`server/app.ts` `POST …/kopeng/approve`)

No parameters. Serves: plans accepted after the split.

### `update_installed` (`server/update.ts` `selfUpdate`)

| Parameter | Values |
|---|---|
| `channel` | `stable` \| `beta`: what the installed version is, never the version string npm returned |

Serves: how updates spread through the panel and the menu bar app.

## Panel events (gtag, `ui/src/analytics.ts`)

### `page_view` (`pageView`, called from `ui/src/App.tsx`)

Sent by hand on each change of screen; the same screen twice in a row is one view.

| Parameter | Values |
|---|---|
| `page_location` | `<origin>/list` \| `/project` \| `/docs` \| `/readiness` \| `/transfer` |
| `page_title` | `Kortext · Projects` \| `· Project` \| `· Document` \| `· Readiness` \| `· Transfer` |

Screens: `list` the project list; `project` a project's documents; `docs` a document open in the
drawer; `readiness` the gate's questions on view; `transfer` every owed document settled (the
handshake card).

### `sibling_clicked` (`siblingClicked`, `ui/src/App.tsx` `Siblings` and `SiblingsSlider`)

A press on a sibling product's card or slide. Its link carries
`?utm_source=kortext&utm_medium=app&utm_campaign=siblings`.

| Parameter | Values |
|---|---|
| `target` | the product's name from `SIBLINGS`, lower case: `heimdall` \| `mogut` \| `kopeng` \| `oduncu` \| `mimir` \| `themeswitcher` — only those with a link can be pressed (today `heimdall`, `oduncu`, `mimir`, `themeswitcher`; `mogut` once it has one) |

Serves: cross-promotion between the developer's products.

## Menu bar app (Firebase)

No custom events: Firebase's automatic ones (`first_open`, `session_start`, `app_update`,
`user_engagement`, `os_update` …) and Crashlytics crash reports. Off unless
`GoogleService-Info.plist` is in the bundle; never in a debug build unless launched with
`-FIRDebugEnabled`. Collection follows the server: Firebase starts only after `GET /api/telemetry`
answers that the server's telemetry is on, so with `KORTEXT_TELEMETRY=0` or `DO_NOT_TRACK=1` the
app sends nothing, launch events included, and a crash before that answer is not reported. A later
`null` answer switches Analytics and Crashlytics collection off (`setAnalyticsCollectionEnabled`,
`setCrashlyticsCollectionEnabled`), and the answer is read again whenever the server comes back.
The app's own `telemetry` default (on) can switch it off alone. `release_channel` (`stable` \|
`beta` from the Sparkle channel; `internal` for a debug build) is a user property and a default
parameter of every event.

## User properties (Measurement Protocol)

Set on every server event after they are known.

| Property | Values | Set in |
|---|---|---|
| `os` | the Node platform: `darwin` \| `linux` \| `win32` … | `server/telemetry.ts` |
| `node_major` | the Node major version, e.g. `22` | `server/telemetry.ts` |
| `install_channel` | `managed` \| `dev` | `server/telemetry.ts` |
| `engine_primary` | an `ENGINES` id \| `none` | `server/app.ts` (at `server_started`, and on `PUT /api/engines`) |
| `project_count` | `0` \| `1` \| `2_5` \| `6_20` \| `gt20` | `server/app.ts` (at `server_started`, after a remove or cancel), `server/projects.ts` (after an add) |
| `companion_app` | `true` \| `false` | `server/app.ts` (at `server_started`) |

## The funnel

`server_started` → `engines_detected` (`count` ≥ 1) → `project_added` → `readiness_result`
(`result=pass`) → the first `job_completed` → `doc_approved` → `transfer_started`.

Panel events come from gtag and server events from the Measurement Protocol, joined by the same
`client_id`. Mark `job_completed` as a key event. In GA4, register `install`, `companion`,
`count`, `primary`, `kind`, `doc_lang`, `result`, `step`, `engine`, `duration_bucket`, `reason`,
`via`, `revision`, `channel` and `target` as event-scoped custom dimensions, and the user
properties above (with `release_channel`) as user-scoped ones.

## Known gaps

- `server_started` and `engines_detected` go out ten seconds after start; a server stopped sooner
  sends neither.
- `analysis_complete` is counted at the approval that completes the analysis. An analysis that
  completes later, when a queued recheck finishes without asking for a change, is not counted.
- A person with an ad blocker loses the panel's events; the server's still arrive.
- The menu bar app reads the server's switch only while the server answers; until then its own
  `telemetry` default decides, and Firebase keeps the last switch it was given.
- The first-run notice is the module's shared wording ("version, tool names and error types");
  for Kortext the "tools" are the analysis steps and the agent CLIs.
