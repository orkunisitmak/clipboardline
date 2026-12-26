import AppKit
import Combine

/// A shelf of Library records: links, or files kept as locations.
@MainActor final class LinkHistory: ObservableObject {
    static var isEnabled: Bool {
        get { UserDefaults.standard.object(forKey: "linkClipboardEnabled") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "linkClipboardEnabled") }
    }
    var shelf: Shelf { kind == .file ? .files : .links }
    @Published private(set) var entries = [LibraryRecord]() { didSet { invalidateDisplayProjection() } }
    @Published private(set) var favoritesOnly = false { didSet { if favoritesOnly != oldValue { invalidateDisplayProjection() } } }
    @Published private(set) var searchMatchingIDs: Set<UUID>? { didSet { invalidateDisplayProjection() } }
    @Published private(set) var selectedIDs = Set<UUID>() { didSet { if selectedIDs != oldValue { cachedSelectedEntries = nil } } }
    @Published private(set) var focusedID: UUID?
    @Published private(set) var selecting = false
    @Published private(set) var scrollOffset: CGFloat = 0
    @Published private(set) var stackTop = StackTop()
    @Published private(set) var copiedIDs = Set<UUID>()
    @Published var notice: String?
    let thumbnails = ThumbnailStore()
    let store: LibraryStore?
    let kind: LibraryKind
    let details = FileDetails()
    private var subscription: AnyCancellable?
    private var anchor: UUID?
    private var feedbackGeneration = 0
    private let copyOverride: ((String) -> Void)?
    // Filtering belongs to membership changes, not every scroll/hover/layout pass.
    // The unfiltered array shares its storage; filtered results remain reusable
    // until entries, the pinned filter or the literal search result changes.
    private var cachedDisplayEntries: [LibraryRecord]?
    private var cachedSelectedEntries: [LibraryRecord]?
    private func invalidateDisplayProjection() {
        cachedDisplayEntries = nil
        cachedSelectedEntries = nil
    }
    var displayEntries: [LibraryRecord] {
        guard favoritesOnly || searchMatchingIDs != nil else { return entries }
        if let cachedDisplayEntries { return cachedDisplayEntries }
        let result = entries.filter { (!favoritesOnly || $0.favorite) && (searchMatchingIDs?.contains($0.id) ?? true) }
        cachedDisplayEntries = result
        return result
    }
    func setSearchMatchingIDs(_ ids: Set<UUID>?, width: CGFloat) {
        guard searchMatchingIDs != ids else { return }
        searchMatchingIDs = ids; sanitize(); scroll(0, width: width)
    }
    var selectedEntries: [LibraryRecord] {
        guard !selectedIDs.isEmpty else { return [] }
        if let cachedSelectedEntries { return cachedSelectedEntries }
        let result = displayEntries.filter { selectedIDs.contains($0.id) }
        cachedSelectedEntries = result
        return result
    }
    init(store: LibraryStore?, kind: LibraryKind = .link, copy: ((String) -> Void)? = nil) {
        self.store = store; self.kind = kind; copyOverride = copy
        reload()
        subscription = store?.$revision.dropFirst().sink { [weak self, weak store] _ in if store?.changedKinds.contains(kind) == true { self?.reload() } }
        thumbnails.onLoad = { [weak self] in self?.objectWillChange.send() }
        details.onLoad = { [weak self] in self?.objectWillChange.send() }
    }
    private func reload() {
        guard let store else { return }
        do {
            let values = try store.shelfItems(kind)
            if entries != values { entries = values; sanitize() }
        } catch { notice = error.localizedDescription }
    }
    func addFiles(_ urls: [URL]) {
        do { if try store?.captureFiles(urls).isEmpty == false { scrollOffset = 0; showStackStart() } }
        catch { notice = error.localizedDescription }
    }
    @discardableResult func add(_ url: URL, scanned: Bool = false) -> LibraryRecord? {
        do { let value = try store?.captureLink(url, scanned: scanned); scrollOffset = 0; showStackStart(); return value }
        catch { notice = error.localizedDescription; return nil }
    }
    func setFavoritesOnly(_ value: Bool) { favoritesOnly = value; scrollOffset = 0; showStackStart(); cancelSelection() }
    func cancelSelection() {
        if !selectedIDs.isEmpty { selectedIDs.removeAll() }
        if focusedID != nil { focusedID = nil }
        anchor = nil
        if selecting { selecting = false }
    }
    func selectAll() { selectedIDs = Set(displayEntries.map(\.id)); focusedID = displayEntries.first?.id; anchor = focusedID; selecting = true }
    @discardableResult
    func select(_ id: UUID, toggle: Bool = false, extending: Bool = false, preservingSelection: Bool = false, width: CGFloat) -> Bool {
        let displayed = displayEntries
        guard let index = displayed.firstIndex(where: { $0.id == id }) else { return false }
        if extending, let anchor, let start = displayed.firstIndex(where: { $0.id == anchor }) {
            selectedIDs = Set(displayed[min(start, index)...max(start, index)].map(\.id))
        } else if toggle { if !selectedIDs.insert(id).inserted { selectedIDs.remove(id) }; anchor = id }
        else if !preservingSelection || !selectedIDs.contains(id) { selectedIDs = [id]; anchor = id }
        focusedID = id; if toggle || extending { selecting = true }
        revealInStack(index, keepingOthers: extending || toggle, width: width)
        let left = Layout.x(index: index) - Layout.cardWidth / 2
        if left < scrollOffset { scrollOffset = max(0, left - Layout.edgePadding) }
        if left + Layout.cardWidth > scrollOffset + width { scrollOffset = left + Layout.cardWidth + Layout.edgePadding - width }
        scroll(0, width: width)
        return true
    }
    func revealInStack(_ index: Int, keepingOthers: Bool = false, width: CGFloat) {
        guard Layout.stackZones > 0 else { return }
        let next = stackTop.revealing(index, in: displayEntries, keepingOthers: keepingOthers, depth: Layout.stackDepth(width: width))
        if next != stackTop { stackTop = next }
    }
    func showStackStart() { if stackTop != StackTop() { stackTop = StackTop() } }
    func moveSelection(_ delta: Int, width: CGFloat, extending: Bool = false) {
        guard !displayEntries.isEmpty else { return }
        let index = focusedID.flatMap { id in displayEntries.firstIndex { $0.id == id } }
        let target = index.map { min(displayEntries.count - 1, max(0, $0 + delta)) } ?? 0
        select(displayEntries[target].id, extending: extending, width: width)
    }
    func scroll(_ delta: CGFloat, width: CGFloat) {
        guard delta.isFinite else { return }
        let offset = max(0, min(Layout.maximumOffset(count: displayEntries.count, width: width), scrollOffset - delta))
        if offset != scrollOffset { scrollOffset = offset }
    }
    func actionEntries(_ id: UUID) -> [LibraryRecord] { selectedIDs.contains(id) && selectedEntries.count > 1 ? selectedEntries : entries.filter { $0.id == id } }
    func togglePin(_ id: UUID) { perform { try store?.toggleFavorite([id]) } }
    func removeFromShelf(_ id: UUID) { perform { try store?.removeFromShelf([id]) } }
    func trash(_ ids: [UUID]) { perform { try store?.trash(ids) } }
    @discardableResult func copy(_ id: UUID) -> Bool { copyEntries(entries.filter { $0.id == id }) }
    func copyAction(_ id: UUID) { copyEntries(actionEntries(id)) }
    @discardableResult func copySelection() -> Bool { copyEntries(selectedEntries) }
    @discardableResult func copyEntries(_ values: [LibraryRecord], to board: NSPasteboard? = nil) -> Bool {
        guard !values.isEmpty else { return false }
        let urls = values.compactMap { kind == .file ? $0.path : $0.originalURL }
        guard urls.count == values.count else { return false }
        if let copyOverride, board == nil { copyOverride(urls.joined(separator: "\n\n")) }
        else if kind == .file {
            do {
                guard ClipboardTransfer.write(try ClipboardTransfer.fileItems(values.compactMap(\.fileURL)), to: board ?? .general) else { notice = L("Could not copy selected items"); return false }
            } catch { notice = error.localizedDescription; details.request(values.compactMap(\.fileURL)); return false }
        }
        else if !ClipboardTransfer.write(ClipboardTransfer.linkItems(urls), to: board ?? .general) { notice = L("Could not copy selected items"); return false }
        perform { try store?.markCopied(values.map(\.id)) }
        copiedIDs = Set(values.map(\.id)); feedbackGeneration += 1; let generation = feedbackGeneration
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in if self?.feedbackGeneration == generation { self?.copiedIDs.removeAll() } }
        return true
    }
    func dragItems(_ id: UUID) -> [ShelfDragItem] {
        guard let store else { return [] }
        do { return try LibraryTransfer.dragItems(actionEntries(id), store: store) }
        catch { notice = error.localizedDescription; return [] }
    }
    private func perform(_ action: () throws -> Void) { do { try action() } catch { notice = error.localizedDescription } }
    private func sanitize() {
        let ids = Set(displayEntries.map(\.id)); selectedIDs.formIntersection(ids)
        if let focusedID, !ids.contains(focusedID) { self.focusedID = nil }
        if let anchor, !ids.contains(anchor) { self.anchor = nil }
    }
}
