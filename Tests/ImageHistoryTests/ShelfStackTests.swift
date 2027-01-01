import AppKit
import SwiftUI
#if !STANDALONE_TESTS
import XCTest
@testable import Tendedero
#endif

@MainActor final class ShelfStackTests: HistoryTestCase {
    private func makeLine(_ fixture: SyntheticFixture, texts: Int = 9) throws -> (Line, LibraryStore) {
        let store = try LibraryStore(defaults: fixture.defaults, inbox: fixture.inbox, now: { fixture.date })
        for index in 0..<4 { _ = try store.captureImage(fixture.image(name: "Stack \(index).png")); fixture.date += 1 }
        for index in 0..<texts { _ = try store.captureText("Stacked note \(index)"); fixture.date += 1 }
        for index in 0..<3 { _ = try store.captureLink(try XCTUnwrap(URL(string: "https://example.com/stack/\(index)"))); fixture.date += 1 }
        let line = Line(defaults: fixture.defaults, inbox: fixture.inbox, now: { fixture.date }, breeze: false,
            copyImage: { _ in }, copyText: { _ in }, library: store)
        line.setPresentation(.all, requestFocus: false); line.setViewportWidth(1440)
        return (line, store)
    }

    func testStackedLayoutIsOffByDefaultSavedAndUsesOneRow() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let (line, store) = try makeLine(fixture)
        XCTAssertFalse(line.stacksShelves)
        let rows = line.panelHeight
        line.setStacksShelves(true); defer { line.setStacksShelves(false) }
        XCTAssertEqual(line.panelHeight * 3, rows, accuracy: 0.01)
        XCTAssertEqual(line.shelfOrder, [.images, .links, .texts])
        XCTAssertEqual([10, 700, 1400].map { line.stackedShelf(atX: $0) }, [.images, .links, .texts])
        let reopened = Line(defaults: fixture.defaults, inbox: fixture.inbox, now: { fixture.date }, breeze: false, library: store)
        XCTAssertTrue(reopened.stacksShelves)
    }

    func testPileKeepsTheBrowsedCardWhenACopyArrivesAndSelectionStaysInView() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let (line, store) = try makeLine(fixture)
        line.setStacksShelves(true); defer { line.setStacksShelves(false) }
        line.revealed = true; line.focusShelf(.texts, requestFocus: false)
        let ids = line.texts.displayEntries.map(\.id)
        line.texts.select(ids[2], width: 1440)
        XCTAssertEqual(line.quickSelectionIDs, Array(ids[2..<8]), "Numbers follow the visible cards of the pile")
        _ = try store.captureText("A newer stacked note")
        XCTAssertEqual(line.texts.displayEntries[line.stackTopIndex(for: .texts)].id, ids[2])
        line.texts.moveSelection(1, width: 1440, extending: true)
        XCTAssertEqual(line.quickSelectionIDs.first, ids[2]); XCTAssertEqual(line.texts.selectedIDs, [ids[2], ids[3]])
        XCTAssertEqual(line.moveShelfPage(1), ids[8]); XCTAssertNil(line.moveShelfPage(1))
    }

    func testScrollTurnsOnePileAndSelectsItsTopCard() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let (line, _) = try makeLine(fixture)
        line.setStacksShelves(true); defer { line.setStacksShelves(false) }
        line.revealed = true; line.focusShelf(.links, requestFocus: false)
        line.scrollStack(horizontal: 0, vertical: -1, precise: false)
        XCTAssertEqual(line.links.focusedID, line.links.displayEntries[1].id)
        XCTAssertTrue(line.selectedIDs.isEmpty); XCTAssertEqual(line.stackTopIndex(for: .images), 0)
        line.scrollStack(horizontal: 0, vertical: 10, precise: true)
        XCTAssertEqual(line.stackTopIndex(for: .links), 1, "A small swipe does not turn a card")
    }

    /// The overlapping native drag areas must resolve to the card drawn on top.
    func testOverlappingCardsGiveThePointerToTheTopCard() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let (line, _) = try makeLine(fixture)
        line.setStacksShelves(true); defer { line.setStacksShelves(false) }
        line.revealed = true
        let host = NSHostingView(rootView: LineView(line: line)); host.frame = NSRect(x: 0, y: 0, width: 1440, height: line.panelHeight)
        let window = NSWindow(contentRect: host.frame, styleMask: [.borderless], backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false; window.contentView = host; defer { window.close() }
        func settle() { RunLoop.current.run(until: Date().addingTimeInterval(0.25)); host.layoutSubtreeIfNeeded() }
        func hit(_ point: CGPoint) -> GrabView? { host.hitTest(host.isFlipped ? point : CGPoint(x: point.x, y: host.bounds.height - point.y)) as? GrabView }
        settle()
        for step in 0..<3 {
            if step > 0 { line.focusShelf(.texts, requestFocus: false); line.texts.moveSelection(step == 1 ? 3 : -2, width: 1440); settle() }
            let ids = Array(line.texts.displayEntries.map(\.id).dropFirst(line.stackTopIndex(for: .texts)).prefix(6))
            let frames = try ids.map { try XCTUnwrap(line.hitRects[$0]) }
            XCTAssertGreaterThan(frames[0].minX, 960); XCTAssertLessThan(frames.last!.maxX, 1440)
            var pressed = [UUID]()
            for (index, frame) in frames.enumerated() {
                let view = try XCTUnwrap(hit(CGPoint(x: index == 0 ? frame.midX : frame.maxX - 8, y: frame.midY)))
                view.onDragStart(); pressed.append(try XCTUnwrap(line.draggingID)); view.onDragEnd()
            }
            XCTAssertEqual(pressed, ids, "step \(step)")
        }
        if let path = ProcessInfo.processInfo.environment["CLIPBOARDLINE_STACK_IMAGE"], let image = host.bitmapImageRepForCachingDisplay(in: host.bounds) {
            host.cacheDisplay(in: host.bounds, to: image); try image.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: path))
        }
    }
}
