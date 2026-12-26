import SwiftUI

struct LineView: View {
    @ObservedObject var line: Line
    private let texts: TextHistory
    init(line: Line) { self.line = line; texts = line.texts }
    private static let controlsIDs: [Shelf: UUID] = [.images: UUID(), .texts: UUID(), .links: UUID(), .files: UUID()]
    private static let headerIDs: [Shelf: UUID] = [.images: UUID(), .texts: UUID(), .links: UUID(), .files: UUID()]
    static let searchSummaryID = UUID()
    static let searchPanelID = UUID()
    private static let noticeID = UUID()
    var body: some View {
        GeometryReader { geo in
            let width = geo.size.width
            Group {
                if line.stacksShelves {
                    let order = line.shelfOrder, zone = width / CGFloat(order.count)
                    ZStack(alignment: .topLeading) {
                        Rope(width: width)
                        HStack(spacing: 0) {
                            ForEach(Array(order.enumerated()), id: \.element) { index, shelf in
                                shelfContent(shelf, span: ShelfSpan(origin: CGFloat(index) * zone, width: zone, ropeWidth: width, stacked: true))
                            }
                        }
                    }
                } else {
                    VStack(spacing: 0) {
                        ForEach(line.presentation.shelves, id: \.self) { shelf in
                            ZStack(alignment: .topLeading) {
                                Rope(width: width)
                                shelfContent(shelf, span: ShelfSpan(origin: 0, width: width, ropeWidth: width, stacked: false))
                            }.frame(width: width, height: Layout.panelHeight).clipped()
                        }
                    }
                }
            }.frame(width: width, height: line.panelHeight, alignment: .topLeading)
                .overlay(alignment: .top) {
                    if width >= 700, !line.stacksShelves, line.isShelfSearchActive, line.searchEditingShelf == nil {
                        ShelfSearchSummary(line: line, shelf: line.activeShelf)
                            .frame(maxWidth: min(360, width - 380))
                            .fixedSize(horizontal: false, vertical: true)
                            .background(hitRect(Self.searchSummaryID))
                            .padding(.top, 4)
                    }
                }
                .overlay(alignment: .bottomLeading) {
                    // The piles' own headers fill the top; the query sits between two of them.
                    if width >= 700, line.stacksShelves, line.isShelfSearchActive, line.searchEditingShelf == nil {
                        ShelfSearchSummary(line: line, shelf: line.activeShelf)
                            .frame(maxWidth: 200).fixedSize(horizontal: false, vertical: true)
                            .background(hitRect(Self.searchSummaryID))
                            .padding(.leading, line.rowCount == line.shelfOrder.count ? 14 : width / CGFloat(line.shelfOrder.count) - 100)
                            .padding(.bottom, 6)
                    }
                }
                .overlay(alignment: .center) {
                    if let shelf = line.searchEditingShelf,
                       line.isShelfSearchActive {
                        ShelfSearchBar(line: line, shelf: shelf).id(shelf)
                            .frame(width: max(0, min(560, width - 32)))
                            .background(hitRect(Self.searchPanelID))
                    }
                }
                .overlay(alignment: .bottomTrailing) {
                    ShelfNotice(line: line)
                        .background(hitRect(Self.noticeID))
                }
                .onAppear { line.setViewportWidth(width) }
                .onChange(of: width) { _, value in line.setViewportWidth(value) }
        }
        .onPreferenceChange(HitRectsKey.self) { line.hitRects = $0; line.shelfHitGeometryUpdateCount += 1 }
    }
    private func shelfContent(_ shelf: Shelf, span: ShelfSpan) -> some View {
        ZStack(alignment: .topLeading) {
            if shelf == .texts { TextShelfView(line: line, texts: texts, span: span) }
            else if let records = line.records(on: shelf) { LinkShelfView(line: line, links: records, span: span) }
            else { images(span) }
            HStack(spacing: 7) {
                Button { line.focusShelf(shelf) } label: {
                    HStack(spacing: 5) {
                        Label(shelf.title, systemImage: shelf.icon)
                        if span.stacked { StackPosition(line: line, shelf: shelf) }
                    }
                }.padding(.horizontal, 7).padding(.vertical, 2)
                    .background(line.activeShelf == shelf ? line.theme.accent(shelf) : Color.black.opacity(0.72), in: Capsule())
                    .help(L("Tab switches the active shelf"))
                    .fixedSize()
                    .background(hitRect(Self.headerIDs[shelf]!))
                Spacer(minLength: 0)
                if line.activeShelf == shelf { ShelfControls(line: line).background(hitRect(Self.controlsIDs[shelf]!)) }
            }.font(.system(size: 10, weight: .medium)).foregroundStyle(.white).buttonStyle(.plain).controlSize(.mini)
                .padding(.horizontal, 14).padding(.top, 3)
        }.frame(width: span.width, height: Layout.panelHeight, alignment: .topLeading).clipped()
    }
    @ViewBuilder private func images(_ span: ShelfSpan) -> some View {
        let displayed = line.displayItems
        if displayed.isEmpty {
            Text(line.shelfSearch?.isActive(for: .image) == true || line.favoritesOnly ? L("No matching items") : L("Take a screenshot and it will hang here")).font(.system(size: 12))
                .padding(9).background(.regularMaterial, in: Capsule()).multilineTextAlignment(.center)
                .frame(maxWidth: span.width - 24).position(x: span.width / 2, y: 95)
        }
        let quickNumbers = line.activeShelf == .images && line.searchEditingShelf == nil
            ? Dictionary(uniqueKeysWithValues: line.quickSelectionIDs.enumerated().map { ($0.element, $0.offset + 1) }) : [:]
        let slots = span.slots(count: displayed.count, offset: line.scrollOffset, top: line.stackTop.index(in: displayed))
        ForEach(slots.map { (x: $0.x, item: displayed[$0.index]) }, id: \.item.id) { x, item in
            let ropeY = span.ropeY(x)
            PeggedView(item: item, line: line, quickNumber: quickNumbers[item.id])
                .frame(width: Layout.cardWidth, height: Layout.panelHeight - ropeY, alignment: .top)
                .position(x: x, y: ropeY - Layout.pinAbove + (Layout.panelHeight - ropeY) / 2)
        }
    }
    private func hitRect(_ id: UUID) -> some View {
        GeometryReader { g in Color.clear.preference(key: HitRectsKey.self, value: [id: g.frame(in: .global)]) }
    }
}

/// How deep the pile is turned, since most of its cards are hidden.
private struct StackPosition: View {
    @ObservedObject var line: Line
    @ObservedObject private var texts: TextHistory
    @ObservedObject private var links: LinkHistory
    @ObservedObject private var files: LinkHistory
    let shelf: Shelf
    init(line: Line, shelf: Shelf) { self.line = line; self.shelf = shelf; texts = line.texts; links = line.links; files = line.files }
    var body: some View {
        let count = shelf == .images ? line.displayItems.count : shelf == .texts ? texts.displayEntries.count : shelf == .files ? files.displayEntries.count : links.displayEntries.count
        Text(count == 0 ? "0" : "\(line.stackTopIndex(for: shelf) + 1) / \(count)").monospacedDigit().opacity(0.75)
    }
}

/// High-frequency row scrolling must not invalidate the other two rows just
/// to update a selection count or a notice. Observe their models at the small
/// controls that actually depend on them.
private struct ShelfControls: View {
    @ObservedObject var line: Line
    @ObservedObject private var texts: TextHistory
    @ObservedObject private var links: LinkHistory
    @ObservedObject private var files: LinkHistory
    init(line: Line) { self.line = line; texts = line.texts; links = line.links; files = line.files }
    var body: some View {
        HStack(spacing: 7) {
            if line.activeSelectionCount > 1 {
                Text(String(format: L("%d selected"), line.activeSelectionCount)).monospacedDigit()
                iconButton("doc.on.doc", L("Copy")) { line.copySelection() }
                iconButton("trash", L("Move to Trash…")) { line.onTrashRequested?() }
            }
            Button { line.onCommandsRequested?() } label: {
                Label(L("Actions"), systemImage: "command").frame(minHeight: 18)
            }.help(L("Actions") + " · " + line.keyboardBindings.title(.commandPalette))
                .accessibilityLabel(L("Actions")).accessibilityIdentifier("shelf-actions")
            iconButton("magnifyingglass", L("Search shelves")) { line.beginShelfSearch() }.disabled(line.shelfSearch == nil)
            iconButton("arrow.left.arrow.right", L("Switch shelf")) { line.switchShelf() }
            iconButton("rectangle.split.2x1", L("Both shelves")) { line.toggleBothShelves() }
            iconButton("square.grid.2x2", L("Library…")) { line.onLibraryRequested?() }
            Menu {
                Toggle(L("Favorites"), isOn: Binding(get: { line.activeFavoritesOnly }, set: { line.setActiveFavorites($0) }))
                Button(L("Export copies…")) { line.onExportRequested?() }.disabled(line.activeSelectionCount == 0)
                Button(L("Move to Trash…")) { line.onTrashRequested?() }.disabled(line.activeSelectionCount == 0)
                Divider()
                Button(L("Settings…")) { line.onSettingsRequested?() }
            } label: { Image(systemName: "ellipsis.circle").frame(minWidth: 24, minHeight: 18).foregroundStyle(.white) }
                .menuStyle(.borderlessButton).fixedSize().accessibilityLabel(L("Shelf settings"))
        }.padding(.horizontal, 6).padding(.vertical, 2)
            .background(Color.black.opacity(0.72), in: Capsule())
    }
    private func iconButton(_ icon: String, _ title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: icon).frame(minWidth: 24, minHeight: 18) }
            .accessibilityLabel(title).help(title)
    }
}

private struct ShelfNotice: View {
    @ObservedObject var line: Line
    @ObservedObject private var texts: TextHistory
    @ObservedObject private var links: LinkHistory
    @ObservedObject private var files: LinkHistory
    init(line: Line) { self.line = line; texts = line.texts; links = line.links; files = line.files }
    var body: some View {
        if let message = (line.activeShelf == .texts ? (texts.notice ?? line.notice) : line.activeShelf == .links ? (links.notice ?? line.notice) : line.activeShelf == .files ? (files.notice ?? line.notice) : line.notice) {
            HStack { Text(message); Button(L("Dismiss")) { line.notice = nil; texts.notice = nil; links.notice = nil; files.notice = nil } }
                .font(.system(size: 11)).padding(7).background(.regularMaterial, in: Capsule())
        }
    }
}

struct Rope: View {
    let width: CGFloat
    private var path: Path {
        Path { p in
            p.move(to: CGPoint(x: -20, y: Layout.ropeTop))
            p.addQuadCurve(to: CGPoint(x: width + 20, y: Layout.ropeTop),
                control: CGPoint(x: width / 2, y: Layout.ropeTop + 2 * Layout.sag(width: width)))
        }
    }
    var body: some View {
        ZStack {
            path.stroke(Color.black.opacity(0.22), lineWidth: 1.4).offset(y: 1.2).blur(radius: 1.2)
            path.stroke(Color(white: 0.55), lineWidth: 1.2)
            path.stroke(Color.white.opacity(0.45), lineWidth: 0.4).offset(y: -0.35)
        }.mask(LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.08),
            .init(color: .black, location: 0.92), .init(color: .clear, location: 1)], startPoint: .leading, endPoint: .trailing))
            .allowsHitTesting(false)
    }
}
struct HitRectsKey: PreferenceKey {
    static var defaultValue: [UUID: CGRect] = [:]
    static func reduce(value: inout [UUID: CGRect], nextValue: () -> [UUID: CGRect]) { value.merge(nextValue()) { $1 } }
}
