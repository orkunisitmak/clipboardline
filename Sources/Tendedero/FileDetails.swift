import AppKit
import QuickLookThumbnailing
import UniformTypeIdentifiers

/// What a file card shows: Quick Look's picture or the Finder icon, the size,
/// and whether the file is still where it was copied from. Read off the main
/// thread, because a file can be on a slow or disconnected disk.
@MainActor final class FileDetails {
    struct Info: Sendable {
        var missing = false
        var bytes: Int?
        var type = ""
        var folder = false
        /// "PDF document · 1.2 MB"
        var summary: String {
            [type, bytes.map { ByteCountFormatter.string(fromByteCount: Int64($0), countStyle: .file) } ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
        }
    }
    private var infos = [URL: Info]()
    private var images = [URL: NSImage]()
    private var order = [URL]()
    private var running = Set<URL>()
    private static let maximumCount = 64
    var onLoad: (() -> Void)?

    func info(_ url: URL) -> Info? { infos[url] }
    func image(_ url: URL) -> NSImage? { images[url] }

    /// Checks again each time cards come into view, so a moved file is noticed.
    func request(_ urls: [URL], pixels: Int = 320) {
        for url in urls.prefix(Self.maximumCount) where running.insert(url).inserted {
            Task { [weak self] in
                let info = await Task.detached(priority: .userInitiated) { Self.read(url) }.value
                var image: NSImage?
                if !info.missing {
                    let request = QLThumbnailGenerator.Request(fileAt: url, size: CGSize(width: pixels, height: pixels), scale: 1, representationTypes: .all)
                    request.iconMode = false
                    image = try? await QLThumbnailGenerator.shared.generateBestRepresentation(for: request).nsImage
                }
                self?.finish(url, info, image)
            }
        }
    }
    private func finish(_ url: URL, _ info: Info, _ image: NSImage?) {
        running.remove(url)
        order.removeAll { $0 == url }; order.append(url)
        infos[url] = info
        // A file that disappeared keeps its last picture, drawn faded.
        if let image { images[url] = image }
        while order.count > Self.maximumCount { let old = order.removeFirst(); infos[old] = nil; images[old] = nil }
        onLoad?()
    }
    nonisolated static func read(_ url: URL) -> Info {
        guard let values = try? URL(fileURLWithPath: url.path).resourceValues(forKeys: [.fileSizeKey, .isDirectoryKey, .isPackageKey, .localizedTypeDescriptionKey]) else {
            return Info(missing: !FileManager.default.fileExists(atPath: url.path))
        }
        let directory = values.isDirectory == true
        return Info(bytes: directory ? nil : values.fileSize, type: values.localizedTypeDescription ?? "", folder: directory && values.isPackage != true)
    }
}
