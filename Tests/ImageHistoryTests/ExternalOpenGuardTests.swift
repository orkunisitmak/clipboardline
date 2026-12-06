import XCTest
@testable import Tendedero

@MainActor
final class ExternalOpenGuardTests: XCTestCase {
    func testWebURLGuardAllowsOnlyHttpAndHttpsWithHost() {
        var opened: [URL] = []
        let allow = ["https://example.com/docs", "http://example.com", "HTTPS://Example.com/path?q=1"]
        for raw in allow {
            let url = URL(string: raw)!
            XCTAssertEqual(ExternalOpen.allowedWebURL(url), url, raw)
            XCTAssertTrue(ExternalOpen.openWebURL(url) { opened.append($0); return true }, raw)
        }
        XCTAssertEqual(opened.count, allow.count)

        opened.removeAll()
        var withUserPass = URLComponents(string: "https://example.com/path")!
        withUserPass.user = "synthetic"
        withUserPass.password = "placeholder"
        let block = [
            "file:///Applications/Calculator.app",
            "javascript:alert(1)",
            "smb://127.0.0.1/share/run.command",
            "applescript://com.apple.scripteditor",
            "data:text/html,hello",
            "https:///missing-host",
            "https://user@example.com/path",
            "https://example.com:70000/path",
            "mailto:user@example.com"
        ].map { URL(string: $0)! } + [withUserPass.url!]
        for url in block {
            XCTAssertNil(ExternalOpen.allowedWebURL(url), url.absoluteString)
            XCTAssertFalse(ExternalOpen.openWebURL(url) { opened.append($0); return true }, url.absoluteString)
        }
        XCTAssertTrue(opened.isEmpty)
    }

    func testMediaFileGuardAllowsOnlyRegularNonSymlinkMediaFiles() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("open-guard-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }

        let validPNG = dir.appendingPathComponent("shot.png")
        let validMP4 = dir.appendingPathComponent("clip.MP4")
        let scriptFile = dir.appendingPathComponent("payload.command")
        let symlinkPNG = dir.appendingPathComponent("linked.png")
        let symlinkToRegularPNG = dir.appendingPathComponent("alias.png")
        let dirNamedPNG = dir.appendingPathComponent("folder.png")
        let missingPNG = dir.appendingPathComponent("missing.png")

        try Data([0x89, 0x50, 0x4e, 0x47]).write(to: validPNG)
        try Data([0x00, 0x00]).write(to: validMP4)
        try Data("#!/bin/sh\necho synthetic\n".utf8).write(to: scriptFile)
        try FileManager.default.createSymbolicLink(at: symlinkPNG, withDestinationURL: scriptFile)
        try FileManager.default.createSymbolicLink(at: symlinkToRegularPNG, withDestinationURL: validPNG)
        try FileManager.default.createDirectory(at: dirNamedPNG, withIntermediateDirectories: true)

        var opened: [URL] = []
        for allowed in [validPNG, validMP4] {
            XCTAssertEqual(ExternalOpen.allowedMediaFile(allowed), allowed, allowed.lastPathComponent)
            XCTAssertTrue(ExternalOpen.openMediaFile(allowed) { opened.append($0); return true })
        }
        XCTAssertEqual(opened, [validPNG, validMP4])

        opened.removeAll()
        for blocked in [scriptFile, symlinkPNG, symlinkToRegularPNG, dirNamedPNG, missingPNG, URL(string: "https://example.com/a.png")!] {
            XCTAssertNil(ExternalOpen.allowedMediaFile(blocked), blocked.absoluteString)
            XCTAssertFalse(ExternalOpen.openMediaFile(blocked) { opened.append($0); return true }, blocked.absoluteString)
        }
        XCTAssertTrue(opened.isEmpty)
    }
}
