import Foundation
import FirebaseCore
import FirebaseAnalytics
import FirebaseCrashlytics

/// Firebase Analytics and Crashlytics for the menu bar app (dev/ANALYTICS.md): what Firebase
/// collects on its own — sessions, app version, macOS version, crashes — plus `release_channel`
/// as a user property. No events of our own.
///
/// Firebase starts only with GoogleService-Info.plist in the bundle, never in a debug build
/// (unless launched with -FIRDebugEnabled), and only once the server has answered that its own
/// switch (KORTEXT_TELEMETRY=0, DO_NOT_TRACK=1) is on, so a user who turned it off sends nothing,
/// not even Firebase's own launch events. This app's `telemetry` default can switch it off too:
/// `defaults write com.milowda.kortext telemetry -bool NO`.
enum Telemetry {
    private(set) static var started = false

    static func start() {
        // On macOS an uncaught exception does not end the app by itself; with this it does,
        // and Crashlytics reports it.
        UserDefaults.standard.register(defaults: ["NSApplicationCrashOnExceptions": true, "telemetry": true])
    }

    /// The channel this app follows: Sparkle's beta switch, which the server's channel sets.
    static func updateChannel() {
        guard started else { return }
        #if DEBUG
        let channel = "internal"
        #else
        let channel = UserDefaults.standard.bool(forKey: "beta") ? "beta" : "stable"
        #endif
        Analytics.setUserProperty(channel, forName: "release_channel")
        Analytics.setDefaultEventParameters(["release_channel": channel])
    }

    /// The server's answer: its telemetry is on, or off — by the user's choice, or a development copy.
    static func serverAllows(_ on: Bool) {
        let want = on && UserDefaults.standard.bool(forKey: "telemetry")
        if want, !started {
            #if DEBUG
            guard ProcessInfo.processInfo.arguments.contains("-FIRDebugEnabled") else { return }
            #endif
            guard Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil else { return }
            FirebaseApp.configure()
            started = true
            updateChannel()
        }
        guard started else { return }
        Analytics.setAnalyticsCollectionEnabled(want)
        Crashlytics.crashlytics().setCrashlyticsCollectionEnabled(want)
    }
}
