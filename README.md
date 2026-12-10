<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/social-preview-dark.png">
    <img src="docs/assets/social-preview.png" alt="Kortext — the project brain for AI-driven development" width="880">
  </picture>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/kortext"><img alt="npm" src="https://img.shields.io/npm/v/kortext.svg"></a>
  <a href="https://github.com/erayendes/kortext/releases"><img alt="Kortext.app" src="https://img.shields.io/github/v/release/erayendes/kortext?include_prereleases&label=Kortext.app&logo=apple&logoColor=white"></a>
  <a href="https://github.com/erayendes/kortext/actions/workflows/kortext-ci.yml"><img alt="CI" src="https://github.com/erayendes/kortext/actions/workflows/kortext-ci.yml/badge.svg"></a>
  <img alt="Node" src="https://img.shields.io/node/v/kortext">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
  <a href="https://milowda.com"><img alt="Yerli üretim" src="https://img.shields.io/badge/YERL%C4%B0%20%C3%9CRET%C4%B0M-red?style=flat&label=%F0%9F%A4%9D&color=red&link=https%3A%2F%2Fmilowda.com"></a>
</p>

🇹🇷 [For Turkish press 1](docs/tr/README.md)

Building products with AI, I kept hitting the same two walls: I could not see where the project stood, and at some point the model would drop the rules we had agreed on and start doing its own thing.

I know you have the same problem. You just have not named it yet.
I have. Its name is **Kortext**.

Kortext is a **product constitution** you agree on with the AI before development starts.

From the **`BRIEF.md`** you provide, **10 expert personas** write **14 architecture documents** — the one source of truth the model comes back to, every time.
If the brief you wrote is not enough, Kortext says so. The panel explains `BRIEF.md` and carries an example.

There is one human role, **`Prime`**.
The other personas: `product manager`, `architect`, `designer`, `growth expert`, `security engineer`, `DevOps engineer`, `DBA`, `compliance expert`, `copywriter` and `QA engineer`.

From the brief, Kortext produces `PRODUCT.md`, `STACK.md`, `STRUCTURE.md`, `ARCHITECTURE.md`, `DESIGN.md`, `GROWTH.md`, `SECURITY.md`, `ENVIRONMENT.md`, `DATABASE.md`, `API.md`, `LEGAL.md`, `CONTENT.md`, `ENGINEERING.md`, `TEST.md`. And, at the very end, an optional `EXPERIENCE.md` with its `PROMPTS.md`.

<p align="center">
  <img src="docs/assets/panel-documents.png" alt="The analysis in flight: documents in their groups, each with its author and state" width="880">
</p>

Every document written is put in front of you to review. Do not skip them — read. **Trust me, it is worth it.**

A document may carry **questions addressed to you**, a **change request** for a document written earlier, or a note for one still to be written. Those are the model's own findings.
Beside them, you can select any line, ask a question and ask for a change.
If the model asks for a change in a document and you accept it, that document goes back through the pipeline.
Because the documents depend on one another, a document sometimes comes back to you more than once, like a loop. That spends a fair number of tokens. But it spends them before the hours and tokens that would otherwise be wasted later. **On the whole, a much better deal.**

When the writing is done, your project folder holds a `.kortext` directory and, inside it, your product constitution.
From there on you carry on building with whatever AI tool, in whatever client, you already use.
At that point Kortext's job is done. No sign-in, no key, no API. Kortext collects anonymous usage data; [Telemetry](#telemetry) explains what is sent and how to turn it off.

And I have not forgotten projects that are already under way. Kortext can start from an existing codebase too, and may come back with suggestions on where the project stands.

## Telemetry

Kortext collects anonymous usage data without identifying you. That data goes to Google Analytics. The menu bar app reports crashes and launches through Firebase.

- **Sent:** the Kortext version and channel (stable or beta), whether it came from npm, your operating system, how many agent CLIs are installed and which one you use, the kind of project (new or existing), the document language code (such as `tr`), the name of each analysis step (such as `stack`), how long it took (in ranges such as "1 to 5 minutes"), why it failed (timeout, exit code, no output, stopped or restarted), approvals, the panel screen (projects, project, document, readiness or transfer) and a random ID created on first run.
- **Never sent:** project names, folder paths, your brief, the documents, your questions, what the agent writes, the names of files you created, or anything you type.
- **Turn it off:** start Kortext with `KORTEXT_TELEMETRY=0` (or `DO_NOT_TRACK=1`) in its environment. If the menu bar app starts the server, put `export KORTEXT_TELEMETRY=0` in `~/.zshrc`. The panel and the menu bar app follow the server's setting. Telemetry is also off in CI and when Kortext runs from a git checkout.

The first run prints a one-line notice in the terminal. Kortext also logs telemetry status on each startup in `~/.kortext/kortext.db.log`. The random ID is stored in `~/.kortext/telemetry.json`; delete the file to generate a new one. [dev/ANALYTICS.md](dev/ANALYTICS.md) lists every event.

I build Kortext alone, in the evenings, and ship it under MIT.
If it turned out to be the right guide for your project, that is exactly what I was after.
May your products be great.

MIT © Eray Endes

[INSTALL](docs/INSTALL.md) · [GUIDE](docs/GUIDE.md) · [MACOS](docs/MACOS.md) · [SUPPORT](.github/SUPPORT.md) · [SECURITY](.github/SECURITY.md) · [CHANGELOG](docs/CHANGELOG.md)
