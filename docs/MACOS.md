# macOS Menu Bar App

🇹🇷 [For Turkish press 1](tr/MACOS.md)

An optional companion app for macOS. Not a second product — a window that makes Kortext's process easier to keep an eye on.

## Install

[Kortext must be installed](INSTALL.md) first. If it is not, the app says so and shows the install command.

Kortext.zip is under the newest release that carries it on [GitHub Releases](https://github.com/erayendes/kortext/releases).
Open the archive, drag Kortext.app into /Applications and open it.
The app is notarized, and from then on it updates itself. — That is the only thing you have to do to install it.

## How to use it

<p>
  <img src="assets/app-popover.png" alt="The menu bar app: one card per project, the documents that wait on you" width="300">
  <img src="assets/app-settings.png" alt="Settings: launch at login, notifications, the two version rows" width="300">
</p>

If the server is not running when you open the app, it is started in the background. No terminal command needed.
The icon in the menu bar shows how many documents wait on you.

One card per project. Click a row that needs a decision and the [panel](GUIDE.md) opens on that document. When nothing waits on you, it says so.

At the bottom, ⏻ starts the server; pressed twice, it stops it.
**open panel** beside it opens the panel in your browser.

## Notifications

It tells you when something changes: a document is waiting for approval, a step failed, a document came back with questions, a chain is complete.

Click a notification and the panel opens on that document.

## Crash reports

The app reports crashes and launches through Firebase (Crashlytics and Analytics), including the app version, macOS version, release channel (stable or beta) and a random ID. Nothing about your projects is included.

It follows the server's setting: when Kortext runs with `KORTEXT_TELEMETRY=0` or `DO_NOT_TRACK=1`, the app sends nothing. To turn it off in the app alone, run `defaults write com.milowda.kortext telemetry -bool NO` and restart the app. See [Telemetry](../README.md#telemetry) for details.

[README](../README.md) · [INSTALL](INSTALL.md) · [GUIDE](GUIDE.md) · [MACOS](MACOS.md) · [SUPPORT](../.github/SUPPORT.md) · [SECURITY](../.github/SECURITY.md) · [CHANGELOG](CHANGELOG.md)
