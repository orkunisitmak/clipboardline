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
        // The app adds copies through the shelf, not straight into the store.
        XCTAssertTrue(line.texts.add("A newer stacked note"))
        XCTAssertEqual(line.texts.displayEntries[line.stackTopIndex(for: .texts)].id, ids[2])
        line.texts.moveSelection(1, width: 1440, extending: true)
        XCTAssertEqual(line.quickSelectionIDs.first, ids[2]); XCTAssertEqual(line.texts.selectedIDs, [ids[2], ids[3]])
        XCTAssertEqual(line.moveShelfPage(1), ids[8]); XCTAssertNil(line.moveShelfPage(1))

        line.focusShelf(.links, requestFocus: false)
        let link = line.links.displayEntries[1].id
        line.links.select(link, width: 1440)
        XCTAssertNotNil(line.links.add(try XCTUnwrap(URL(string: "https://example.com/stack/newer"))))
        XCTAssertEqual(line.links.displayEntries[line.stackTopIndex(for: .links)].id, link)

        line.focusShelf(.images, requestFocus: false)
        let image = line.displayItems[1].id
        XCTAssertTrue(line.select(image))
        XCTAssertNotNil(line.hang(try fixture.image(name: "Newer stack.png"), quietly: true))
        XCTAssertEqual(line.displayItems[line.stackTopIndex(for: .images)].id, image)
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
        for _ in 0..<3 { line.scrollStack(horizontal: 0, vertical: 10, precise: true) }
        XCTAssertEqual(line.stackTopIndex(for: .links), 0, "Small swipes in one direction add up")
        for _ in 0..<3 { line.scrollStack(horizontal: 0, vertical: -10, precise: true) }
        line.scrollStack(horizontal: 0, vertical: 10, precise: true)
        line.scrollStack(horizontal: 0, vertical: -10, precise: true)
        XCTAssertEqual(line.stackTopIndex(for: .links), 0, "Turning back starts the count again")
    }

    func testScrollStartedOnOnePileDoesNotTurnAnother() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let (line, _) = try makeLine(fixture)
        line.setStacksShelves(true); defer { line.setStacksShelves(false) }
        line.revealed = true; line.focusShelf(.texts, requestFocus: false)
        for _ in 0..<3 { line.scrollStack(horizontal: 0, vertical: -10, precise: true) }
        line.focusShelf(.links, requestFocus: false)
        line.scrollStack(horizontal: 0, vertical: -10, precise: true)
        XCTAssertEqual(line.stackTopIndex(for: .links), 0, "Each pile counts its own movement")
        for _ in 0..<3 { line.scrollStack(horizontal: 0, vertical: -10, precise: true) }
        XCTAssertEqual(line.stackTopIndex(for: .links), 1)
    }

    func testCopyDoesNotHideTheFocusOfAGroupThatStartsAtTheNewestCard() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let (line, _) = try makeLine(fixture)
        line.setStacksShelves(true); defer { line.setStacksShelves(false) }
        line.revealed = true; line.focusShelf(.texts, requestFocus: false)
        let ids = line.texts.displayEntries.map(\.id)
        line.texts.select(ids[0], width: 1440)
        line.texts.moveSelection(5, width: 1440, extending: true)
        XCTAssertEqual(line.quickSelectionIDs, Array(ids[0..<6]))
        XCTAssertTrue(line.texts.add("A copy during a group selection"))
        XCTAssertEqual(line.texts.focusedID, ids[5])
        XCTAssertEqual(line.quickSelectionIDs, Array(ids[0..<6]), "The whole group stays in view")
        // A pile nobody browsed still shows the newest card.
        line.texts.select(ids[0], width: 1440); line.texts.select(try XCTUnwrap(line.texts.displayEntries.first?.id), width: 1440)
        XCTAssertTrue(line.texts.add("A copy on an untouched pile"))
        XCTAssertEqual(line.stackTopIndex(for: .texts), 0)
    }

    func testFallingCardDoesNotShiftTheTopOfThePile() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let line = Line(defaults: fixture.defaults, inbox: fixture.inbox, now: { fixture.date }, breeze: false, copyImage: { _ in }, copyText: { _ in })
        for index in 0..<5 { XCTAssertNotNil(line.hang(try fixture.image(name: "Falling \(index).png"), quietly: true)); fixture.date += 1 }
        line.setPresentation(.all, requestFocus: false); line.setViewportWidth(1440)
        line.setStacksShelves(true); defer { line.setStacksShelves(false) }
        line.revealed = true; line.focusShelf(.images, requestFocus: false)
        let ids = line.displayItems.map(\.id)
        XCTAssertTrue(line.select(ids[2]))
        line.drop(ids[0], quietly: true)
        XCTAssertEqual(line.displayItems.first?.falling, true)
        XCTAssertEqual(line.quickSelectionIDs.first, ids[2], "Numbers start at the card on top")
        line.scrollStack(horizontal: 0, vertical: -1, precise: false)
        XCTAssertEqual(line.focusedID, ids[3], "One step turns one card")
    }

    func testFocusedCardStaysVisibleWhenFewerCardsFit() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let (line, _) = try makeLine(fixture)
        line.setStacksShelves(true); defer { line.setStacksShelves(false) }
        line.setPresentation(.texts, requestFocus: false); line.setViewportWidth(700)
        line.revealed = true
        line.texts.moveSelection(5, width: 700, extending: true)
        let focused = try XCTUnwrap(line.texts.focusedID)
        XCTAssertEqual(line.stackTopIndex(for: .texts), 0)
        line.setPresentation(.all, requestFocus: false)
        XCTAssertLessThan(Layout.stackDepth(width: 700), 6)
        XCTAssertTrue(line.quickSelectionIDs.contains(focused)); XCTAssertEqual(line.texts.selectedIDs.count, 6)
        line.setViewportWidth(560)
        XCTAssertTrue(line.quickSelectionIDs.contains(focused))
    }

    func testPreviewMovesToTheCardOnTopWhenAnotherCardHasNoPreview() throws {
        let fixture = try SyntheticFixture(); defer { fixture.cleanup() }
        let (line, store) = try makeLine(fixture)
        line.setStacksShelves(true); defer { line.setStacksShelves(false) }
        line.revealed = true
        // A recording hangs on the shelf but is not part of the image preview.
        let movie = fixture.inbox.appendingPathComponent("stack-recording.mov")
        try Data([0]).write(to: movie)
        fixture.date += 1
        _ = try store.captureImage(movie)
        XCTAssertTrue(try XCTUnwrap(line.displayItems.first).isRecording)
        let top = line.displayItems[2].id
        XCTAssertTrue(line.select(top))
        let session = ShelfPreviewSession(line: line, shelf: .links, id: try XCTUnwrap(line.links.displayEntries.first?.id))
        XCTAssertTrue(session.moveShelf(-1))
        XCTAssertEqual(session.currentID, top)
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
