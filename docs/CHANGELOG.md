# Changelog

🇹🇷 [For Turkish press 1](tr/CHANGELOG.md)

## [Unreleased]

## [3.5.2] — 2026-12-15

- **No telemetry notice on first run.** Kortext no longer prints a notice the first time it runs.
  The README explains what is collected and how to turn it off.

## [3.5.1] — 2026-12-11

- **The menu bar app is back.** 3.5.0 was released without the app. Version 3.5.1 is 3.5.0 with the
  app included. The app now sends crash reports to Firebase and follows the same telemetry setting
  as Kortext.

## [3.5.0] — 2026-12-11

- **Kortext now collects anonymous usage data.** It records the version, which agent CLI runs,
  each analysis step's name, how long it took (in ranges) and why it failed, approvals and which
  panel screens are opened. It never records project names, paths, your brief, the documents or
  what the agent writes. The first run prints a one-line notice. To turn it off, start Kortext
  with `KORTEXT_TELEMETRY=0` or `DO_NOT_TRACK=1`; it is also off in CI and in a git checkout. The
  panel loads Google's script only when telemetry is on. The menu bar app reports crashes through
  Firebase and follows the same setting.
  [Telemetry](https://github.com/erayendes/kortext#telemetry) has the full list.

## [3.4.4] — 2026-11-20

- **Notes on the brief can be applied.** No agent writes the brief, so a note on one of its lines
  went nowhere and **Apply** stayed grey. Apply now has the agent draft the change your notes ask
  for; it opens in the editor, and nothing changes until you save it.
- **Antigravity offers Orchestrator (Argon).** It is in the Google AI Pro plan's picker now:
  Gemini 4 Argon plans and reviews, Gemini 4 Hydrogen does the work. It takes no effort level,
  so the panel offers none for it.
- **Antigravity offers Gemini 4 Carbon and Orchestrator (Carbon).** They are Google AI Ultra's;
  the panel lists them before Antigravity has answered too, and a Pro account's own answer
  drops them.

## [3.4.3] — 2026-11-13

- **Antigravity offers Gemini 4 Hydrogen.** It is in the Google AI Pro plan's picker now, with
  its fourth level, Extra (`xhigh`), so the panel lists it before Antigravity has answered too.
- **Codex offers GPT-6.1 Terra.** `gpt-6.1-terra` is in Codex's own picker now, so the panel
  lists it before Codex has answered too.
- **Claude's `fable` is Fable 5.2.** The panel names the model the alias runs now, and shows
  `medium` as the CLI's default effort on every Claude model, Fable included.

## [3.4.2] — 2026-10-20

- **The prompts have a file of their own.** `EXPERIENCE.md` is now the brief alone; the prompts are
  in `PROMPTS.md`, which the chain writes on its own once you approve `EXPERIENCE.md` — still one
  press. The master prompt tells the design AI that the section prompts come one at a time, and to
  say when it has finished each and ask for the next. *Prompts* in the drawer now sits on
  `PROMPTS.md`.
- **Diagrams with SQL in them draw.** A semicolon in a sequence-diagram message (`BEGIN; COMMIT;`)
  broke the whole diagram, which then showed as code — and Mermaid's error picture piled up at the
  foot of the page. Such diagrams now draw; one that still cannot says why under its code, and
  leaves nothing behind.
- **A warning written on one line is a warning.** `> [!WARNING] Text` shows as the callout, not as a
  quote with the marker in it.
- **Editing uses the whole drawer**, not a fixed part of the window.
- **What nobody can know yet is said so.** The repository, domain, production URL and database
  instances in `ENVIRONMENT.md` used to stay as *[to be filled by prime]*, and Approve refused the
  document over them. The agent now writes the value if the inputs name it, or *Not decided yet —
  set during the build*; `AGENTS.md` tells the coding agent to fill those lines once they exist.

- **Your own model list.** Codex and Antigravity are asked which models they offer, so the picker
  shows what your plan has — Gemini 3.1 Pro on Enterprise, and
  whatever is added later — instead of a list written into Kortext.
- **Claude: Opus is plain Opus.** Opus 5.5 has a 1M context of its own, so *Opus (1M context)* is
  now *Opus*. The picker no longer calls `high` the default: Opus, Sonnet and Haiku 5.5 default to
  `medium`, Fable to `high`.
- **Antigravity: Gemini 4 Argon on Google AI Pro.** Google now gives it to Pro (not on a trial) as
  well as Ultra, so the picker lists it first even before Antigravity answers.

- **Prices read as prices.** Two dollar amounts in one line (`$0,10 … $0,50`) turned the words
  between them into a formula: the dollar signs disappeared and the text went monospace. It now
  stays prose.
- **The brief gate and the head say the same thing.** While the brief has open questions, the head
  says it needs answers and the button reads **Check again** instead of **Start**. The brief's
  **Edit** is in view, no longer under ⋯.
- **An unwritten document says why.** Opening one that is queued, being written or on request
  showed an empty panel; it now says what it is waiting for.
- **Easier to read and to reach.** Grey text is darker in both themes; the small controls (the
  slider dots, *Hide this*, the power button) have bigger targets; **Add project**'s fields have
  labels; the document drawer and the engine picker take the keyboard focus and give it back.
- **Clearer states.** *waiting* reads **your turn** when the document waits on you and **queued**
  when it waits its turn. A failed write is red in the drawer too. A paused project whose
  documents are under way says **Continue**, not **Start**.
- **No flash on load.** Opening a project from a link no longer shows the project list first, and
  on a narrow screen the status bar no longer runs off the edge.

## [3.4.1] — 2026-10-13

- **A fence around the agent.** Claude no longer runs with every permission skipped: it cannot
  write outside the project folder or reach the network (web search stays). Antigravity's commands
  can no longer change files; it writes the document with its own tool. Codex already wrote only
  inside the project. The guide's section is now *Add projects you trust*, and **Add project**
  says the same where you pick the folder.

## [3.4.0] — 2026-10-13

- **Kortext answers only to you.** The panel now has a key, kept in a file only your user can
  read. `kortext` and the menu bar app hand it to your browser when they open the panel; another
  account on the same Mac, or an app that has the network but not your files, can no longer start
  an agent. Typing the address by hand in a browser that has never had the key shows where to
  open Kortext from. **Update the menu bar app together with Kortext** — an older app cannot talk
  to the new server.
- **Current models.** Claude: Opus 5.5, Sonnet 5.5, Haiku 5.5. Codex: GPT-6.1-Sol, GPT-6-Sol and
  GPT-6-Luna join the list. Antigravity: Gemini 3.8 Flash, Claude Opus 5.5, Claude Sonnet 5.5 and
  GPT-OSS 120B; the older ones it no longer offers are gone.
- **The guide says what the agent can touch** during an analysis, and why to register only repos
  you trust.
- **Chat answers read better.** Tables in an answer show as tables; links open in a new tab;
  the answer box grows as you type; **Use this** puts the answer into your notes instead of
  back into the box. Ask about the whole document from the footer, no line needed.
- **Ask about the design preview.** The preview button sits in the document's header. Click a
  section in the preview and an ask box opens under it, like a picked line in the document.
  Colours written as `#fff` (Light) / `#000` (Dark) are read too.
- **EXPERIENCE.md's prompts, ready to copy** — one card per prompt. An on-request document nobody
  asked for no longer shows in the list.
- **Menu bar notifications name the project**, not its three-letter code.

## [3.3.2] — 2026-09-28

- **Menu bar app: no stale beta against an older server.** Talking to a 3.3.0 server, the
  app showed *Beta 3.2-beta9*; it now shows a beta only when the server says it is ahead of the
  release.

## [3.3.1] — 2026-09-28

- **Pick your channel.** Click the version at the bottom left: it lists *Stable* and, when there
  is one newer than the stable release, *Beta*. Pick one and Kortext installs it and keeps
  following that channel. On beta you also get every stable release, and stay on beta for the
  next one. Going back to stable never downgrades: it waits for the next stable release. The
  menu bar app's settings show the same two rows; a pick in either is a pick in both.
- **No stale beta.** A beta older than the stable release is no longer offered (3.3.0 showed
  *Try beta version 3.2-beta9*).

## [3.3.0] — 2026-09-28

- **The document drawer, rebuilt.** At the top, the document's name and state; on the right
  **⋯**, **Approve** and **Close**. Edit and Export live in the ⋯ menu. Click the document's name
  and its earlier versions open; pick a date and the text shows what changed since that version.
- **Asking on the left, deciding on the right.** In the box under a row, **Ask** and **Get a
  suggestion** are always on the left, the decisions on the right: **Add answer** on a question,
  **Add note** on a line, **Reject · Accept** on a request. Deny and Discard became one word:
  *Reject*. Enter starts a new line everywhere; a button sends. The checkboxes are gone.
- **Requests show their direction with an arrow.** An incoming request reads `→ STACK`, an
  outgoing one `← BRIEF`.
- **Tags.** A decided row says **ANSWERED**, **ACCEPTED** or **REJECTED**; in the text, a line ends
  with **NOTE #1**, **CHANGED**, **NEW** or **SUGGESTION**. Capitals belong to tags, not to
  buttons. **SUGGESTION** marks a line the persona did not find in the inputs but proposes itself.
- **Apply opens once everything is decided.** Until then it says how many are (`2 of 3
  decided`), so the document is rewritten once. While it is written, it reads **Writing…**.
- **Apply on the brief really works.** The brief with the accepted requests worked in opens as a
  draft in the editor; **Save** updates the brief and closes the requests. Before, the button
  either stayed grey or the draft closed as soon as it opened.
- **A hand edit is reviewed.** Correct a document an agent writes and save it, and it goes back to
  draft while its author reads your change: it closes the requests the change carries and asks
  you, as a question, about anything left open or contradicted. *Save, requests done* is gone.
- **However the brief changes.** Change the brief outside the panel, in an editor, and the
  documents that read it are still checked again against the new brief.
- **Continue says why.** With the brief unapproved, Continue no longer answers "started" and does
  nothing; it says the brief needs approving.
- **Effort on Antigravity.** An effort level a model does not take never reaches the command; on
  a model switch an unfit level falls back to the default, and the picker offers only that
  model's levels. Before, the brief check failed on it and the chain stood still.
- **The handshake card, simpler.** Title and document count on the left, an **Export documents**
  button on the right; no need to open the gear. The EXPERIENCE offer sits first, at the command
  cards' own weight — the one thing still to decide, above the three ways to start. The prose
  is gone.
- **A project code is exactly three letters or digits.**

## [3.2.0] — 2026-09-20

- **EXPERIENCE.md, on request.** One more document, offered at the handshake rather than
  queued by the chain: the brief a design AI needs — journeys, every screen with its states,
  the copy word for word — and the prompts to paste, one master and one per journey, for any
  design tool. Press *Write EXPERIENCE.md* on the handshake card, with the engine and model of
  your choice above it; skip it if the design is already in hand. `DESIGN.md` documents a
  design the project folder already holds instead of inventing one. After the handshake the
  document is the project owner's to update.
- **n/a is prime's call.** A document the author judges not to apply no longer settles on its
  own: it arrives as `n/a?` under Action Needed, and *Approve n/a* is what settles it. A note
  and a revision send the author back to write it after all.
- **Export.** A document leaves the panel as a file: **Export** in the drawer saves the open
  one, **Export documents** under the project's gear lists every written document — All, None,
  or pick — and downloads the chosen ones as one zip. `.kortext/` is a hidden folder a file
  picker will not show; this is how `EXPERIENCE.md` reaches a design AI.
- **The thread stays where the answer is.** A click elsewhere folds a line's question box; a
  click on the answer reopens it for the follow-up; × on the thread closes it. *Suggest* shows
  only where the author has something to suggest — a question or a request — not on a plain
  line.

- **A menu bar app for macOS.** `Kortext.zip` on the release, notarized, updating itself. One
  card per project with the documents that wait on you — `approve`, `review`, `failed` — and
  the ones being written, grey; a row opens the panel on that document. ⏻ starts the server
  or, pressed twice, stops it; the app stays. Opening the app brings the server up with it. A
  notification when a document lands, a step fails, a brief is sent back or a chain settles,
  in the project's language, opening the panel where it happened. On a Mac without it, the
  panel offers it in the update strip's slot — one strip at a time.
- **The engine line is the control.** `codex · default · high ›` beside Start opens the
  picker; *Change model* is gone. Add project carries the same line and the same picker, the
  effort always named.
- **⚙ beside the project's name** unfolds Restart, Archive and Remove under the path, each
  arming in place; the page's foot is empty. Restart wears amber. After the handshake the
  engine line and its controls go — kortext has retired from that project.
- **Approve anyway.** A draft that still carries a template line verbatim is refused as
  before, but the panel now names the line — a click jumps to it — and the way to insist
  waits at the foot of the drawer, beside Request revision, until you are done reading.
- **Stable version / Try beta version.** Two rows in the app's settings, each showing the
  newest of its kind and whether it is what you run. Press one to install it — the server
  restarts and the app follows to the same channel; press the other to go back. The panel's
  status bar carries the same pair: the running channel, a press away from a check, and the
  other, a press away from installing it. The update strip follows your channel.
- **Short versions** everywhere: `3.2-beta3`, `3.2`, `3.1.2`.
- **Continue holds** until the step is seen running; a second press no longer pauses it
  again. A pause made elsewhere — the menu bar app, another tab — reaches the panel.
- Two URLs reach in: `/?project=<id>` and `/?project=<id>&doc=<rel>`. The other tools sit
  under the documents, not above them. Remove's warning no longer mentions Kopeng.

## [3.1.2] — 2026-09-14

- **The update strip shows.** Under the heading of either screen, blue, the button at the
  right, instead of a grey line under the header that read like any other card. After the
  install it offers **Quit**, so the restart is one press and a `kortext`. The panel checks for a release when opened and then every hour, and
  the server asks npm at most hourly instead of every six — a release lands on a panel that
  has been open all day.

## [3.1.1] — 2026-09-14

- **Change model.** The CLI, model and effort read as one line under the buttons, at the
  right of the project's name — `claude · sonnet · high` — and are changed in a picker that reads like the CLIs' own: chips,
  a model list with a line about each, an effort segment. Every pick saves at once.
- **Effort, per project.** A third pick in the same dialog, for the CLIs that have the
  notion: `claude --effort`, codex's `model_reasoning_effort`, `agy --effort` — with the levels
  and models each CLI's own picker offers.
- The failure reason sits on its own line under the document's name, two lines before it is
  cut; prose in the drawer runs to 100 characters.
- **The mark.** New wordmark and icon: outlines over sketch guides in light, solid in dark,
  the `x` alone as the favicon. Panel header, README and favicon use them.
- **A wider drawer.** 880px, up from 720, for the bands, tables, code and the design page;
  prose keeps a 78-character measure.
- **One decision per request.** Accepting an outgoing request on the document that asks
  lands it at the target already ticked — *accepted there* — so the same person is not asked
  twice; it can still be unticked, and it goes into the target's next rewrite with everything
  else owed there. Send became Accept.
- **A sent tray belongs to one document.** After Apply the tray stayed read-only — no ×, Apply
  greyed — on the next document opened, and forever when the rewrite landed while the drawer
  was closed, so notes from one document sat unticked on another. It now clears when the
  document, its version, or the run's outcome moves on.
- **Suggest, then take the answer.** Beside Ask, **Suggest** asks the author what it would do
  without typing a word; under every reply, **Use as my answer** makes it your note on the
  question in one press — on a request row it fills the note box for Accept or Deny.
- **The design preview reads what designers write.** Tokens named `color.primary` as well as
  `--color-primary`; `light #X, dark #Y` on one bullet; `space.md = 16` in prose, drawn as px.
  A real DESIGN.md that used to render as "no decided tokens" now draws its palette in both
  modes.
- **The brief drafts, it does not accept.** A request aimed at the brief shows **Draft the
  change** in its row instead of a disabled Accept whose reason lived in a tooltip.

## [3.1.0] — 2026-09-14

The first public release.

What was published under this name before 3.1.0 was a different tool. I used it personally and never released it. This one starts from a similar place, but it is a new product.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and Kortext follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
