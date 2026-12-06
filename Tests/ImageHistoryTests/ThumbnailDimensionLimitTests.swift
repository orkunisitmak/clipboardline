import XCTest
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
@testable import Tendedero

final class ThumbnailDimensionLimitTests: XCTestCase {
    private func writeSolidPNG(width: Int, height: Int, to url: URL) throws {
        // 1-channel 8-bit grayscale solid PNG compresses to a tiny file on disk.
        let space = CGColorSpaceCreateDeviceGray()
        guard let context = CGContext(
            data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width,
            space: space, bitmapInfo: CGImageAlphaInfo.none.rawValue
        ), let image = context.makeImage(),
              let destination = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
            XCTFail("Could not create synthetic PNG fixture")
            return
        }
        CGImageDestinationAddImage(destination, image, nil)
        XCTAssertTrue(CGImageDestinationFinalize(destination))
    }

    func testDecodeThumbnailRejectsImagesExceedingPixelLimitBeforeDecoding() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("thumb-bounds-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }

        let small = dir.appendingPathComponent("small.png")
        try writeSolidPNG(width: 64, height: 64, to: small)
        XCTAssertNotNil(decodeThumbnail(small, maxPixels: 64))

        // 9001 x 9001 = 81,018,001 pixels (> 80,000,000 ImageMarkupRenderer.maximumPixelCount)
        let huge = dir.appendingPathComponent("huge.png")
        try writeSolidPNG(width: 9001, height: 9001, to: huge)
        XCTAssertNil(decodeThumbnail(huge, maxPixels: 64), "decodeThumbnail must reject images over 80 megapixels")
    }
}
