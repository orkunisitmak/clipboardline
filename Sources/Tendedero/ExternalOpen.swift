import AppKit

enum ExternalOpen {
    static let allowedMediaExtensions: Set<String> = [
        "png", "jpg", "jpeg", "heic", "tif", "tiff", "gif", "webp", "bmp", "mov", "mp4"
    ]

    /// Only http/https links with a non-empty host, valid port, and no credentials may be opened in a browser.
    static func allowedWebURL(_ url: URL) -> URL? {
        guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let scheme = components.scheme?.lowercased(),
              scheme == "http" || scheme == "https",
              let host = components.host, !host.isEmpty,
              components.port.map({ $0 >= 0 && $0 <= 65535 }) ?? true,
              (components.user ?? "").isEmpty,
              (components.password ?? "").isEmpty else { return nil }
        return url
    }

    /// Only existing regular non-symlink, non-alias media files with an allowed extension may be opened.
    static func allowedMediaFile(_ url: URL) -> URL? {
        guard url.isFileURL,
              allowedMediaExtensions.contains(url.pathExtension.lowercased()),
              let values = try? URL(fileURLWithPath: url.path).resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .isAliasFileKey]),
              values.isRegularFile == true,
              values.isSymbolicLink != true,
              values.isAliasFile != true else { return nil }
        return url
    }

    @MainActor @discardableResult
    static func openWebURL(_ url: URL, opener: (URL) -> Bool = { NSWorkspace.shared.open($0) }) -> Bool {
        guard let safe = allowedWebURL(url) else { return false }
        return opener(safe)
    }

    @MainActor @discardableResult
    static func openMediaFile(_ url: URL, opener: (URL) -> Bool = { NSWorkspace.shared.open($0) }) -> Bool {
        guard let safe = allowedMediaFile(url) else { return false }
        return opener(safe)
    }
}
