import AppKit

/// Optional capture of files copied in Finder and other apps. Only their
/// locations are read; the files themselves are never opened, copied or moved.
@MainActor
final class FileClipboardWatcher {
    static let maximumDataBytes = 16 * 1024
    /// No registered default: a missing preference is false.
    static var isEnabled: Bool {
        get { UserDefaults.standard.bool(forKey: "fileClipboardEnabled") }
        set { UserDefaults.standard.set(newValue, forKey: "fileClipboardEnabled") }
    }
    private let source: any ClipboardSource
    private let onFiles: ([URL]) -> Void
    private var timer: Timer?
    private var lastCount: Int?

    init(source: (any ClipboardSource)? = nil, onFiles: @escaping ([URL]) -> Void) {
        self.source = source ?? SystemClipboardSource(); self.onFiles = onFiles
    }
    func start() {
        guard timer == nil else { return }
        // Enabling never imports the clipboard's previous contents.
        lastCount = source.changeCount
        let timer = Timer(timeInterval: 0.5, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.check() }
        }
        RunLoop.main.add(timer, forMode: .common); self.timer = timer
    }
    func stop() { timer?.invalidate(); timer = nil; lastCount = nil }
    func check() {
        guard timer != nil else { return }
        let count = source.changeCount
        guard count != lastCount else { return }; lastCount = count
        guard count != ClipboardWatcher.ownChangeCount else { return }
        let items = source.itemTypes
        guard items.contains(where: { $0.contains(.fileURL) }),
              !items.contains(where: { !ClipboardWatcher.privateTypes.isDisjoint(with: $0) }) else { return }
        var urls = [URL]()
        for (index, types) in items.enumerated() where types.contains(.fileURL) {
            guard urls.count < LibraryStore.maximumCopiedFiles else { break }
            guard let data = source.data(forType: .fileURL, at: index), data.count <= Self.maximumDataBytes,
                  let text = String(data: data, encoding: .utf8), let url = URL(string: text), url.isFileURL else { continue }
            // Finder can hand out a file-reference address; keep the real path.
            urls.append(((url as NSURL).filePathURL ?? url).standardizedFileURL)
        }
        // Another application can replace the clipboard while we read it.
        guard source.changeCount == count, !urls.isEmpty else { return }
        onFiles(urls)
    }
}
