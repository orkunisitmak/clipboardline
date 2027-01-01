import AppKit
import CoreImage
#if !STANDALONE_TESTS
import XCTest
@testable import Tendedero
#endif

@MainActor final class FilesReadyTextsAndQRTests: HistoryTestCase {
    private final class Board: ClipboardSource {
        var changeCount = 1
        var items = [[NSPasteboard.PasteboardType: Data]]()
        var itemTypes: [[NSPasteboard.PasteboardType]] { items.map { Array($0.keys) } }
        func data(forType type: NSPasteboard.PasteboardType, at index: Int) -> Data? { items.indices.contains(index) ? items[index][type] : nil }
        func copy(_ values: [[NSPasteboard.PasteboardType: Data]]) { items = values; changeCount += 1 }
    }
    private func document(_ fixture: SyntheticFixture, _ name: String) throws -> URL {
        let folder = fixture.inbox.deletingLastPathComponent().appendingPathComponent("Synthetic documents", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appendingPathComponent(name).standardizedFileURL
        try Data("synthetic".utf8).write(to: url)
        return url
    }
    private func store(_ fixture: SyntheticFixture) throws -> LibraryStore {
        try LibraryStore(defaults: fixture.defaults, inbox: fixture.inbox, now: { fixture.date })
    }

    func testCopiedFilesHangInOrderAndReturnToTheFront() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let store = try store(fixture)
        let a = try document(fixture, "a.pdf"), b = try document(fixture, "b.txt"), c = try document(fixture, "c.zip")
        let first = try store.captureFiles([a, b, a])
        XCTAssertEqual(first.map(\.path), [a.path, b.path])
        XCTAssertEqual(try store.shelfItems(.file).map(\.displayTitle), ["a.pdf", "b.txt"])
        fixture.date += 1
        try store.captureFiles([c])
        try store.toggleFavorite([first[1].id])
        fixture.date += 1
        try store.captureFiles([b])
        let shelf = try store.shelfItems(.file)
        XCTAssertEqual(shelf.map(\.displayTitle), ["b.txt", "c.zip", "a.pdf"])
        XCTAssertEqual(shelf[0].id, first[1].id)
        XCTAssertTrue(shelf[0].favorite)
    }

    func testPermanentDeletionNeverTouchesTheOriginalFile() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let store = try store(fixture), file = try document(fixture, "keep.pdf")
        // Even a file inside the app's own image folder belongs to the user here.
        let inside = try fixture.image(name: "Inside.png")
        let ids = try store.captureFiles([file, inside]).map(\.id)
        try store.trash(ids); try store.deletePermanently(ids)
        XCTAssertTrue(FileManager.default.fileExists(atPath: file.path))
        XCTAssertTrue(FileManager.default.fileExists(atPath: inside.path))
        XCTAssertTrue(try store.shelfItems(.file).isEmpty)
    }

    func testCopyWritesTheFileItselfAndAMissingFileLeavesTheClipboardAlone() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let store = try store(fixture), file = try document(fixture, "report.pdf")
        let files = LinkHistory(store: store, kind: .file)
        files.addFiles([file])
        let board = NSPasteboard(name: .init("test-files-\(UUID().uuidString)")); defer { board.releaseGlobally() }
        XCTAssertTrue(files.copyEntries(files.entries, to: board))
        XCTAssertEqual((board.readObjects(forClasses: [NSURL.self]) as? [URL])?.map(\.path), [file.path])
        let count = board.changeCount
        try FileManager.default.removeItem(at: file)
        XCTAssertFalse(files.copyEntries(files.entries, to: board))
        XCTAssertEqual(board.changeCount, count)
        XCTAssertNotNil(files.notice)
        XCTAssertTrue(FileDetails.read(file).missing)
    }

    func testFileWatcherIgnoresOldPrivateAndOwnCopies() throws {
        let a = URL(fileURLWithPath: "/tmp/synthetic-a.pdf"), b = URL(fileURLWithPath: "/tmp/synthetic b.pdf")
        let board = Board(); var received = [[String]]()
        let watcher = FileClipboardWatcher(source: board) { received.append($0.map(\.path)) }
        let item: (URL) -> [NSPasteboard.PasteboardType: Data] = { [.fileURL: Data($0.absoluteString.utf8), .string: Data($0.lastPathComponent.utf8)] }
        board.items = [item(a)]
        watcher.start(); defer { watcher.stop() }
        watcher.check(); XCTAssertTrue(received.isEmpty)
        board.copy([item(a), item(b)]); watcher.check(); watcher.check()
        XCTAssertEqual(received, [[a.standardizedFileURL.path, b.standardizedFileURL.path]])
        var secret = item(a); secret[try XCTUnwrap(ClipboardWatcher.privateTypes.first)] = Data()
        board.copy([item(b), secret]); watcher.check()
        board.copy([[.string: Data("words".utf8)]]); watcher.check()
        XCTAssertEqual(received.count, 1)
        let own = ClipboardWatcher.ownChangeCount; defer { ClipboardWatcher.ownChangeCount = own }
        board.copy([item(a)]); ClipboardWatcher.ownChangeCount = board.changeCount; watcher.check()
        XCTAssertEqual(received.count, 1)
    }

    func testReadyTextsStayFirstThroughCopiesRemovalUnpinAndExpiry() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let store = try store(fixture)
        let iban = try XCTUnwrap(store.captureText("Synthetic address")); fixture.date += 1
        let thanks = try XCTUnwrap(store.captureText("Synthetic thanks")); fixture.date += 1
        try store.setReady([iban.id], true); fixture.date += 1
        try store.setReady([thanks.id], true); fixture.date += 1
        let new = try XCTUnwrap(store.captureText("A newer copy")); fixture.date += 1
        XCTAssertEqual(try store.shelfItems(.text).map(\.id), [iban.id, thanks.id, new.id])
        // Copying a ready text again, even with extra line breaks, keeps its words and place.
        let again = try XCTUnwrap(store.captureText("\nSynthetic thanks\n")); fixture.date += 1
        XCTAssertEqual(again.id, thanks.id)
        XCTAssertEqual(try store.shelfItems(.text).map(\.id), [iban.id, thanks.id, new.id])
        XCTAssertEqual(try store.item(thanks.id)?.text, "Synthetic thanks")
        XCTAssertThrowsError(try store.removeFromShelf([iban.id]))
        try store.removeFromShelf([iban.id, new.id])
        try store.toggleFavorite([iban.id])
        XCTAssertEqual(try store.item(iban.id)?.favorite, true)
        fixture.date += 400 * 86_400
        _ = try store.captureText("Much later")
        XCTAssertEqual(try store.shelfItems(.text).prefix(2).map(\.id), [iban.id, thanks.id])
        // Survives a restart, and becomes an ordinary pinned text afterwards.
        let reopened = try self.store(fixture)
        try reopened.setReady([iban.id], false)
        XCTAssertEqual(try reopened.shelfItems(.text).first?.id, thanks.id)
        XCTAssertEqual(try reopened.item(iban.id)?.favorite, true)
        try reopened.removeFromShelf([iban.id])
        XCTAssertFalse(try reopened.shelfItems(.text).contains { $0.id == iban.id })
    }

    func testOnlyTextsBecomeReady() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let store = try store(fixture)
        let link = try store.captureLink(try XCTUnwrap(URL(string: "https://example.com/ready")))
        XCTAssertThrowsError(try store.setReady([link.id], true))
    }

    func testQRLinksAcceptOnlyWebAddresses() {
        XCTAssertEqual(QRLinks.links(["https://example.com/a", "WIFI:S:Synthetic;T:WPA;P:secret;;", "https://example.com/a", "BEGIN:VCARD\nEND:VCARD",
            "javascript:alert(1)", "https://user@example.com", "see https://example.com/b", "http://example.com/b"]).map(\.absoluteString),
            ["https://example.com/a", "http://example.com/b"])
    }

    func testQRCodeInAnImageIsReadLocally() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let filter = try XCTUnwrap(CIFilter(name: "CIQRCodeGenerator"))
        filter.setValue(Data("https://example.com/qr".utf8), forKey: "inputMessage")
        let code = try XCTUnwrap(filter.outputImage).transformed(by: CGAffineTransform(scaleX: 10, y: 10))
        let page = code.composited(over: CIImage(color: .white).cropped(to: code.extent.insetBy(dx: -80, dy: -80)))
        let image = try XCTUnwrap(CIContext().createCGImage(page, from: page.extent))
        let url = fixture.inbox.deletingLastPathComponent().appendingPathComponent("synthetic-qr.png")
        try XCTUnwrap(NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])).write(to: url)
        XCTAssertEqual(QRLinks.read(url).map(\.absoluteString), ["https://example.com/qr"])
        XCTAssertTrue(QRLinks.read(try fixture.image(name: "Plain.png")).isEmpty)
    }

    func testAScannedLinkIsNotFetchedUntilAsked() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let store = try store(fixture), url = try XCTUnwrap(URL(string: "https://example.com/one-time"))
        let record = try store.captureLink(url, scanned: true)
        let service = LinkMetadataService(store: store, enabled: { true }, fetch: { _ in throw URLError(.cancelled) })
        service.request([record.id]); XCTAssertEqual(service.pendingCount, 0)
        service.request([record.id], force: true); XCTAssertEqual(service.pendingCount, 1)
        service.stop()
    }

    func testFileShelfKeysAndEveryShelfCombination() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let store = try store(fixture), file = try document(fixture, "a.pdf")
        for mask in 1..<16 {
            let shelves = Set(Shelf.allCases.enumerated().filter { mask & (1 << $0.offset) != 0 }.map(\.element))
            XCTAssertEqual(ShelfPresentation.containing(shelves).map { Set($0.shelves) }, shelves)
        }
        try store.captureFiles([file]); _ = try store.captureText("Synthetic")
        let line = Line(defaults: fixture.defaults, inbox: fixture.inbox, now: { fixture.date }, breeze: false, library: store)
        line.setPresentation(.texts, requestFocus: false)
        var previewed: UUID?
        let keyboard = LineKeyboard(line: line, onCopy: { _ in }, onPreview: { _ in }, onClose: {}, onFilePreview: { previewed = $0 })
        let press: (UInt16, String, NSEvent.ModifierFlags) throws -> Bool = { code, text, flags in
            keyboard.handle(try XCTUnwrap(NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: flags, timestamp: 0,
                windowNumber: 0, context: nil, characters: text, charactersIgnoringModifiers: text, isARepeat: false, keyCode: code)))
        }
        line.selectItem(try XCTUnwrap(line.texts.entries.first?.id), on: .texts)
        XCTAssertTrue(try press(15, "r", [])); XCTAssertEqual(line.texts.entries.first?.ready, true)
        XCTAssertTrue(try press(1, "s", [])); XCTAssertEqual(line.texts.entries.count, 1)
        XCTAssertTrue(try press(15, "r", [])); XCTAssertNil(line.texts.entries.first?.ready)
        XCTAssertTrue(try press(3, "F", .shift)); XCTAssertTrue(line.presentation.shelves.contains(.files))
        line.focusShelf(.files); line.selectItem(try XCTUnwrap(line.files.entries.first?.id), on: .files)
        XCTAssertTrue(try press(49, " ", [])); XCTAssertEqual(previewed, line.files.entries.first?.id)
        XCTAssertTrue(try press(1, "s", [])); XCTAssertTrue(line.files.entries.isEmpty)
        XCTAssertTrue(FileManager.default.fileExists(atPath: file.path))
    }
}
