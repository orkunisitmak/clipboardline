import CoreGraphics
import Foundation
import ImageIO
import Vision

/// Web addresses in the QR codes of an image, read on this Mac. Nothing is opened.
enum QRLinks {
    static let maximumLinks = 5
    /// On unless the user turns it off; links are only added while link capture is on.
    static var isEnabled: Bool {
        get { UserDefaults.standard.object(forKey: "qrLinksEnabled") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "qrLinksEnabled") }
    }
    static func read(_ file: URL) -> [URL] {
        guard let source = CGImageSourceCreateWithURL(file as CFURL, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 2400] as CFDictionary) else { return [] }
        let request = VNDetectBarcodesRequest(); request.symbologies = [.qr]
        guard (try? VNImageRequestHandler(cgImage: image).perform([request])) != nil else { return [] }
        // Top to bottom, then left to right; Vision's order is not defined.
        let found = (request.results ?? []).sorted { a, b in
            abs(a.boundingBox.midY - b.boundingBox.midY) > 0.02 ? a.boundingBox.midY > b.boundingBox.midY : a.boundingBox.minX < b.boundingBox.minX
        }
        return links(found.compactMap(\.payloadStringValue))
    }
    /// A code can also hold Wi-Fi passwords, contacts or payments; only a lone web address is a link.
    static func links(_ payloads: [String]) -> [URL] {
        var seen = Set<String>()
        return Array(payloads.compactMap { payload -> URL? in
            guard !SensitiveText.isPaymentIdentifier(payload), let url = LinkIdentity.standalone(payload),
                  let identity = LinkIdentity.normalized(url), seen.insert(identity).inserted else { return nil }
            return url
        }.prefix(maximumLinks))
    }
}
