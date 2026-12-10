import Foundation

// The menu bar app is a plain client of the kortext REST API (server/app.ts).
struct Health: Decodable { let version: String }
struct Project: Decodable, Identifiable {
    struct Counts: Decodable { let settled: Int; let total: Int }
    let id: Int; let name: String; let code: String; let docCounts: Counts
    let doc_lang: String?
    let paused: Int?
    let archived: Int?
}
struct Job: Decodable { let id: Int; let doc_rel: String; let status: String; let error: String? }
struct Doc: Decodable, Identifiable {
    let rel: String; let status: String; let state: String; let detail: String?; let section: String
    var id: String { rel }
}
struct Readiness: Decodable { let ready: Bool; let questions: [String] }
struct Version: Decodable {
    let current: String; let latest: String?; let stale: Bool
    // `channel` and `offers` are absent on a server before 3.3.1, which only knows the release
    // and hands its `beta` over as npm has it — even a beta behind the release (3.2-beta9 on 3.3).
    let channel: String?; let beta: String?; let offers: [String: String?]?
    /// The beta worth showing: a newer server sends one only while it is ahead of the release;
    /// an older one cannot be trusted with it.
    var newBeta: String? { offers == nil ? nil : beta }
    /// What picking `channel` would install here; nil = nothing newer.
    func offer(_ channel: String) -> String? {
        if let offers { return offers[channel] ?? nil }
        return channel == "latest" && stale ? latest : nil
    }
}

enum Api {
    static let base = URL(string: "http://127.0.0.1:3441")!

    /// The key the server writes beside its database (server/token.ts); read on every call,
    /// because the server makes a new one if the file is ever removed.
    static var token: String? {
        let file = FileManager.default.homeDirectoryForCurrentUser.appending(path: ".kortext/kortext.db.token")
        return (try? String(contentsOf: file, encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines)
    }
    static func authorize(_ req: inout URLRequest) {
        if let token { req.setValue(token, forHTTPHeaderField: "X-Kortext-Token") }
    }

    static func get<T: Decodable>(_ path: String, _ type: T.Type) async throws -> T {
        var req = URLRequest(url: base.appending(path: path))
        req.timeoutInterval = 3
        authorize(&req)
        req.setValue("Kortext-mac/\(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0")", forHTTPHeaderField: "User-Agent")
        let (data, _) = try await URLSession.shared.data(for: req)
        return try JSONDecoder().decode(T.self, from: data)
    }

    static func health() async -> Health? { try? await get("/api/health", Health.self) }
    static func projects() async throws -> [Project] {
        struct R: Decodable { let projects: [Project] }
        return try await get("/api/projects", R.self).projects
    }
    static func jobs(_ id: Int) async throws -> (jobs: [Job], running: Job?) {
        struct R: Decodable { let jobs: [Job]; let running: Job? }
        let r = try await get("/api/projects/\(id)/jobs", R.self)
        return (r.jobs, r.running)
    }
    static func docs(_ id: Int) async throws -> [Doc] {
        struct R: Decodable { let docs: [Doc] }
        return try await get("/api/projects/\(id)/docs", R.self).docs
    }
    /// `fresh` makes the server ask npm now, which can take its own few seconds.
    static func version(fresh: Bool = false) async throws -> Version {
        var url = base.appending(path: "/api/version")
        if fresh { url.append(queryItems: [URLQueryItem(name: "fresh", value: "1")]) }
        var req = URLRequest(url: url)
        req.timeoutInterval = 8
        authorize(&req)
        let (data, _) = try await URLSession.shared.data(for: req)
        return try JSONDecoder().decode(Version.self, from: data)
    }
    @discardableResult
    static func post(_ path: String, _ body: [String: Any] = [:]) async throws -> Bool {
        var req = URLRequest(url: base.appending(path: path))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        req.timeoutInterval = 180   // npm install takes a while
        authorize(&req)
        let (_, resp) = try await URLSession.shared.data(for: req)
        return (resp as? HTTPURLResponse)?.statusCode == 200
    }
    /// Whether the server's usage statistics are on: it hands the panel a config, or null when off.
    /// nil = no answer, or a server older than the route — then nothing changes here.
    static func telemetryOn() async -> Bool? {
        struct R: Decodable { struct C: Decodable { let id: String }; let config: C? }
        var req = URLRequest(url: base.appending(path: "/api/telemetry"))
        req.timeoutInterval = 3
        authorize(&req)
        guard let answer = try? await URLSession.shared.data(for: req),
              (answer.1 as? HTTPURLResponse)?.statusCode == 200,
              let r = try? JSONDecoder().decode(R.self, from: answer.0) else { return nil }
        return r.config != nil
    }
    static func readiness(_ id: Int) async throws -> Readiness? {
        struct R: Decodable { let readiness: Readiness? }
        return try await get("/api/projects/\(id)/readiness", R.self).readiness
    }
}
