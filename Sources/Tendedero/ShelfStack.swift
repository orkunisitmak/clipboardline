import Foundation

/// The card on top of a pile when the shelves share one rope. The newest card
/// stays on top until someone browses deeper; then the pile follows that card,
/// so a capture arriving above it does not turn the page under the reader. A
/// group that starts at the newest card holds the pile the same way.
struct StackTop: Equatable {
    private(set) var position = 0
    private(set) var id: UUID?
    private var held = false

    func index<Item: Identifiable>(in values: [Item]) -> Int where Item.ID == UUID {
        guard held, !values.isEmpty else { return 0 }
        if values.indices.contains(position), values[position].id == id { return position }
        return values.firstIndex { $0.id == id } ?? min(position, values.count - 1)
    }
    /// A plain selection comes to the top. Extending one only turns the pile as
    /// far as needed, so the cards already selected stay in view.
    func revealing<Item: Identifiable>(_ index: Int, in values: [Item], keepingOthers: Bool, depth: Int) -> StackTop where Item.ID == UUID {
        guard values.indices.contains(index) else { return self }
        var target = index
        if keepingOthers {
            let current = self.index(in: values)
            target = index < current ? index : max(current, index - max(1, depth) + 1)
        }
        return StackTop(position: target, id: values[target].id, held: target > 0 || index > target)
    }
}

/// Where one shelf's part of the rope sits: the whole width for a row, or one
/// zone of the shared rope for a pile.
struct ShelfSpan: Equatable {
    let origin: CGFloat
    let width: CGFloat
    let ropeWidth: CGFloat
    let stacked: Bool

    struct Slot { let index: Int; let x: CGFloat }

    func ropeY(_ x: CGFloat) -> CGFloat { Layout.ropeY(x: origin + x, width: ropeWidth) }
    /// Deepest card first, so the top of a pile is drawn last and takes the pointer.
    func slots(count: Int, offset: CGFloat, top: Int) -> [Slot] {
        guard stacked else {
            return Layout.visibleRange(count: count, width: width, offset: offset).map { Slot(index: $0, x: Layout.x(index: $0, scrollOffset: offset)) }
        }
        let visible = max(0, min(Layout.stackDepth(width: ropeWidth), count - top))
        return (0..<visible).reversed().map { Slot(index: top + $0, x: Layout.stackX(depth: $0, visible: visible, zoneWidth: width)) }
    }
}

extension Layout {
    static let maximumStackDepth = 6
    static var stackPeek: CGFloat { (22 * scale).rounded() }
    /// How many cards of a pile are visible: the top one and the edges behind it.
    static func stackDepth(width: CGFloat) -> Int {
        let zone = width / CGFloat(max(1, stackZones))
        return max(1, min(maximumStackDepth, 1 + Int(floor((zone - 2 * edgePadding - cardWidth) / stackPeek))))
    }
    static func stackX(depth: Int, visible: Int, zoneWidth: CGFloat) -> CGFloat {
        let pile = cardWidth + CGFloat(max(0, visible - 1)) * stackPeek
        return (zoneWidth - pile) / 2 + cardWidth / 2 + CGFloat(depth) * stackPeek
    }
}
