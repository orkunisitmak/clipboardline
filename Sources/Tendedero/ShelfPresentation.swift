import Foundation

enum Shelf: String, Codable, CaseIterable {
    case images, texts, links, files
    var title: String { switch self { case .images: L("Images"); case .texts: L("Texts"); case .links: L("Links"); case .files: L("Files") } }
    var icon: String { switch self { case .images: "photo"; case .texts: "text.alignleft"; case .links: "link"; case .files: "doc" } }
    var libraryKind: LibraryKind { switch self { case .images: .image; case .texts: .text; case .links: .link; case .files: .file } }
    var presentation: ShelfPresentation { switch self { case .images: .images; case .texts: .texts; case .links: .links; case .files: .files } }
}
enum ShelfPresentation: String, Codable, CaseIterable {
    case images, texts, both, links, imagesLinks, textsLinks, all
    case files, imagesFiles, textsFiles, bothFiles, linksFiles, imagesLinksFiles, textsLinksFiles, allFiles
    var shelves: [Shelf] {
        switch self { case .images: [.images]; case .texts: [.texts]; case .both: [.images, .texts]; case .links: [.links]
        case .imagesLinks: [.images, .links]; case .textsLinks: [.texts, .links]; case .all: [.images, .texts, .links]
        case .files: [.files]; case .imagesFiles: [.images, .files]; case .textsFiles: [.texts, .files]; case .bothFiles: [.images, .texts, .files]
        case .linksFiles: [.links, .files]; case .imagesLinksFiles: [.images, .links, .files]; case .textsLinksFiles: [.texts, .links, .files]
        case .allFiles: Shelf.allCases }
    }
    var title: String { shelves.map(\.title).joined(separator: " + ") }
    static func containing(_ shelves: Set<Shelf>) -> Self? { allCases.first { Set($0.shelves) == shelves } }
}
