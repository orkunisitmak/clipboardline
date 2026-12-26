import SwiftUI

struct LinkShelfView: View {
    let line: Line
    @ObservedObject var links: LinkHistory
    let span: ShelfSpan
    var body: some View {
        LinkShelfContents(line: line, links: links, span: span, renderState: ShelfRenderState(line: line, shelf: links.shelf)).equatable()
    }
}

private struct LinkShelfContents: View, Equatable {
    let line: Line
    @ObservedObject var links: LinkHistory
    let span: ShelfSpan
    let renderState: ShelfRenderState
    static func == (lhs: Self, rhs: Self) -> Bool {
        lhs.line === rhs.line && lhs.links === rhs.links && lhs.span == rhs.span && lhs.renderState == rhs.renderState
    }
    var body: some View {
        let entries = links.displayEntries
        let quickNumbers = Dictionary(uniqueKeysWithValues: renderState.quickIDs.enumerated().map { ($0.element, $0.offset + 1) })
        let slots = span.slots(count: entries.count, offset: links.scrollOffset, top: links.stackTop.index(in: entries))
        let payload = slots.map { VisibleLinkPayload(id: entries[$0.index].id, thumbnailPath: entries[$0.index].thumbnailPath) }
        ZStack(alignment: .topLeading) {
            if entries.isEmpty {
                Text(renderState.searchActive ? L("No matching items") : links.favoritesOnly ? L("No matching items") + " · " + renderState.pinnedHint : links.kind == .file ? L("Copied files appear here when file capture is enabled") : L("Copied web addresses appear here when link capture is enabled"))
                    .font(.system(size: 12)).padding(9).background(.regularMaterial, in: Capsule()).multilineTextAlignment(.center).frame(maxWidth: span.width - 24).position(x: span.width / 2, y: 95)
            }
            ForEach(slots.map { (x: $0.x, entry: entries[$0.index]) }, id: \.entry.id) { x, entry in
                RecordCard(entry: entry, line: line, links: links, renderState: renderState, quickNumber: quickNumbers[entry.id])
                    .position(x: x, y: span.ropeY(x) - Layout.pinAbove + (18 + 112 * Layout.scale) / 2)
            }
        }.onAppear { requestThumbnails(payload) }
            .onChange(of: payload) { _, value in requestThumbnails(value) }
    }
    private func requestThumbnails(_ payload: [VisibleLinkPayload]) {
        if links.kind == .file {
            let ids = Set(payload.map(\.id))
            links.details.request(links.displayEntries.filter { ids.contains($0.id) }.compactMap(\.fileURL)); return
        }
        links.thumbnails.request(payload.compactMap { $0.thumbnailPath.map { URL(fileURLWithPath: $0) } }, pixels: 320)
        line.onLinkItemsVisible?(payload.map(\.id))
    }
}

private struct RecordCard: View {
    let entry: LibraryRecord
    let line: Line
    @ObservedObject var links: LinkHistory
    let renderState: ShelfRenderState
    let quickNumber: Int?
    @State private var hovering = false
    private var isFile: Bool { links.kind == .file }
    private var file: FileDetails.Info? { entry.fileURL.flatMap { links.details.info($0) } }
    private var missing: Bool { file?.missing == true }
    private var symbol: String {
        if isFile { return missing ? "questionmark.folder" : "doc" }
        return LinkIdentity.youtubeID(entry.linkURL ?? URL(string: "https://invalid.example")!) == nil ? "link" : "play.rectangle"
    }
    private var caption: String {
        if isFile { return missing ? L("Moved or deleted") : file?.summary ?? "" }
        return entry.author ?? entry.linkURL?.host ?? L("Link")
    }
    private var thumbnail: NSImage? { isFile ? entry.fileURL.flatMap { links.details.image($0) } : entry.thumbnailPath.flatMap { links.thumbnails.image(for: URL(fileURLWithPath: $0), pixels: 320) } }
    var body: some View {
        VStack(spacing: -8) {
            Clothespin().zIndex(1)
            VStack(alignment: .leading, spacing: 5 * Layout.scale) {
                ZStack {
                    renderState.theme.wash(links.shelf)
                    if let thumbnail { Image(nsImage: thumbnail).resizable().scaledToFit() }
                    else { Image(systemName: symbol).font(.system(size: 24)).foregroundStyle(.secondary) }
                }.frame(width: Layout.cardWidth - 16 * Layout.scale, height: 38 * Layout.scale).clipped().clipShape(RoundedRectangle(cornerRadius: 8))
                Text(entry.displayTitle).font(.system(size: 10 * Layout.scale, weight: .semibold)).lineLimit(2).frame(height: 26 * Layout.scale, alignment: .topLeading)
                Text(caption).font(.system(size: 9 * Layout.scale)).foregroundStyle(.secondary).lineLimit(1)
            }.padding(8 * Layout.scale).padding(.top, 12 * Layout.scale).frame(width: Layout.cardWidth, alignment: .leading)
                .background(.regularMaterial, in: RoundedRectangle(cornerRadius: Frame.radius))
                .background(renderState.theme.wash(links.shelf), in: RoundedRectangle(cornerRadius: Frame.radius))
                .overlay(RoundedRectangle(cornerRadius: Frame.radius).strokeBorder(Color.primary.opacity(renderState.stacked ? 0.28 : 0), lineWidth: 1))
                .overlay(RoundedRectangle(cornerRadius: Frame.radius).strokeBorder(links.selectedIDs.contains(entry.id) ? Color.accentColor : .clear, lineWidth: 3))
                .overlay(alignment: .topLeading) { Image(systemName: "xmark").font(.system(size: 8, weight: .bold)).frame(width: 20, height: 20).glassFrame(circle: true).padding(3).opacity(hovering ? 1 : 0).allowsHitTesting(false) }
                .overlay(alignment: .topTrailing) { FavoriteBadge(pinned: entry.favorite, visible: hovering || links.focusedID == entry.id) }
                .overlay(LinkGrabArea(entry: entry, line: line, links: links))
                .overlay(alignment: .bottomLeading) { QuickSelectionBadge(number: quickNumber) }
                .overlay(alignment: .bottom) { if links.copiedIDs.contains(entry.id) { CopyBadge(title: isFile ? L("File copied") : L("Link copied")) } }
                .opacity(missing ? 0.5 : 1)
                .shadow(color: .black.opacity(0.18), radius: hovering ? 14 : 10, y: 5)
                .onHover { hovering = $0 }
        }.accessibilityElement(children: .ignore).accessibilityLabel(missing ? entry.displayTitle + ", " + caption : entry.displayTitle)
            .background(GeometryReader { geo in Color.clear.preference(key: HitRectsKey.self, value: [entry.id: geo.frame(in: .global)]) })
    }
}

struct LinkGrabArea: NSViewRepresentable {
    let entry: LibraryRecord
    let line: Line
    let links: LinkHistory
    func makeNSView(context: Context) -> GrabView { let view = GrabView(); configure(view); return view }
    func updateNSView(_ view: GrabView, context: Context) { configure(view) }
    func configure(_ view: GrabView) {
        let id = entry.id, shelf = links.shelf
        view.selectionMode = links.selecting; view.appCopy = true; view.allowsMove = false
        view.payloadProvider = { links.dragItems(id) }
        view.onDeleteItems = { links.trash($0.map(\.id)) }
        view.onPin = { links.select(id, width: line.viewportWidth); line.focusShelf(shelf); links.togglePin(id) }
        view.onClick = { flags in
            links.select(id, toggle: flags.contains(.command), extending: flags.contains(.shift), width: line.viewportWidth)
            if !links.selecting && flags.intersection([.command, .shift]).isEmpty { links.copyAction(id) }
            line.focusShelf(shelf)
        }
        view.onDoubleClick = { line.onLinkPreviewRequested?(id) }; view.onLongPress = { line.onLinkPreviewRequested?(id) }
        view.onDiscard = { links.removeFromShelf(id) }
        view.onPressChange = { line.pressedID = $0 ? id : nil; if $0 { line.focusShelf(shelf, requestFocus: false) } }
        view.onDragStart = { line.draggingID = id }; view.onDragEnd = { line.draggingID = nil }
        view.menuProvider = {
            let menu = NSMenu()
            menu.addItem(ClosureMenuItem(L("Copy")) { links.copyAction(id) })
            menu.addItem(ClosureMenuItem(L("Preview")) { line.onLinkPreviewRequested?(id) })
            menu.addItem(ClosureMenuItem(line.menuPinIsUnpin(id, shelf: shelf) ? L("Unpin") : L("Pin favorite")) { line.pinFromMenu(id, shelf: shelf) })
            menu.addItem(ClosureMenuItem(L("Name and pin…")) { line.requestNameAndPin(id, on: shelf) })
            if let file = entry.fileURL, entry.kind == .file {
                menu.addItem(ClosureMenuItem(L("Open file")) { line.openFile(file) })
                menu.addItem(ClosureMenuItem(L("Show in Finder")) { line.revealFile(file) })
            } else {
                menu.addItem(ClosureMenuItem(L("Open in browser")) { if let url = entry.linkURL { ExternalOpen.openWebURL(url) } })
            }
            menu.addItem(ClosureMenuItem(L("Move to Trash…")) {
                guard links.select(id, preservingSelection: true, width: line.viewportWidth) else { return }
                line.focusShelf(shelf)
                line.onTrashRequested?()
            })
            menu.addItem(ClosureMenuItem(L("Library…")) { line.onLibraryRequested?() })
            return menu
        }
    }
}
