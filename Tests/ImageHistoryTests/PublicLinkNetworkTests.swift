import Foundation
import Network
import Security
#if !STANDALONE_TESTS
import XCTest
@testable import Tendedero
#endif

@MainActor final class PublicLinkPolicyTests: HistoryTestCase {
    func testAddressClassificationRejectsPrivateTransitionAndNoncanonicalForms() throws {
        for value in ["0.1.2.3", "10.1.2.3", "100.64.0.1", "100.127.255.254", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.254", "192.0.0.1", "192.0.2.1", "192.168.0.1", "198.18.1.1", "198.51.100.1", "203.0.113.1", "224.0.0.1", "255.255.255.255", "::", "::1", "::ffff:8.8.8.8", "fc00::1", "fe80::1", "ff02::1", "64:ff9b::7f00:1", "2001::1", "2001:20::1", "2001:db8::1", "2002:7f00:1::", "3fff::1"] {
            XCTAssertFalse(try XCTUnwrap(PublicLinkAddress(value)).isPublic, value)
        }
        for value in ["8.8.8.8", "93.184.216.34", "100.63.255.254", "100.128.0.1", "172.32.0.1", "2606:4700:4700::1111", "2001:4860:4860::8888"] {
            XCTAssertTrue(try XCTUnwrap(PublicLinkAddress(value)).isPublic, value)
        }
        for value in ["127.1", "2130706433", "0x7f000001", "0177.0.0.1", "127.000.0.1", "fe80::1%en0", "public.example.org"] { XCTAssertNil(PublicLinkAddress(value), value) }
    }

    func testDestinationRequiresNamedHTTPSAndStripsFragmentWithoutLeakingSecrets() throws {
        let syntheticUserInfo = "synthetic-user" + ":" + "synthetic-password" + "@"
        for value in ["http://example.com/a", "https://127.1/a", "https://8.8.8.8/a", "https://[2606:4700::1111]/a", "https://" + syntheticUserInfo + "example.com/a", "https://example.com:8443/a", "https://localhost/a", "https://host.local/a", "https://host.internal/a", "https://host.home.arpa/a", "https://host.onion/a", "https://host.invalid/a", "https://example.com./a", "https://-bad.example.com/a", "https://example.com/?%74oken=secret", "https://example.com/?X-Amz-Signature=secret", "https://example.com/?api_key=secret", "https://example.com/?api.key=secret", "https://example.com/?session.id=secret", "https://example.com/?api%CC%81.key=secret", "https://example.com/?accessToken=secret", "https://example.com/?sessionId=secret"] {
            XCTAssertNil(PublicLinkDestination(try XCTUnwrap(URL(string: value))), value)
        }
        let destination = try XCTUnwrap(PublicLinkDestination(URL(string: "https://Example.com:443/articles?q=hello%20world#private-fragment")!))
        XCTAssertEqual(destination.hostname, "example.com")
        XCTAssertEqual(destination.url.absoluteString, "https://example.com/articles?q=hello%20world")
        XCTAssertEqual(destination.requestTarget, "/articles?q=hello%20world")
    }

    func testInternationalHostsUsePunycodeAndBlockedNamesStayBlockedInOtherSpellings() throws {
        for value in ["https://münchen.de/a", "https://xn--mnchen-3ya.de/a", "https://XN--MNCHEN-3YA.de/a"] {
            let destination = try XCTUnwrap(PublicLinkDestination(try XCTUnwrap(URL(string: value))))
            XCTAssertEqual(destination.hostname, "xn--mnchen-3ya.de", value)
            XCTAssertEqual(destination.url.absoluteString, "https://xn--mnchen-3ya.de/a", value)
        }
        for value in ["https://ｌｏｃａｌｈｏｓｔ/", "https://foo.ｌｏｃａｌ/", "https://foo.loc%61l/"] {
            XCTAssertNil(URL(string: value).flatMap { PublicLinkDestination($0) }, value)
        }
    }

    func testPinnedEndpointUsesNumericCaseButTLSAndHostHeaderUseOriginalHostname() throws {
        let destination = try XCTUnwrap(PublicLinkDestination(URL(string: "https://public.example.org/path")!))
        let address = try XCTUnwrap(PublicLinkAddress("93.184.216.34"))
        let plan = try PublicLinkConnectionPlan(destination: destination, address: address)
        if case .ipv4 = plan.address.endpointHost {} else { XCTAssertTrue(false, "Must never create a hostname endpoint") }
        XCTAssertEqual(plan.tlsServerName, "public.example.org"); XCTAssertEqual(plan.certificateHostname, "public.example.org")
        let properties = try XCTUnwrap(SecPolicyCopyProperties(PublicLinkTLS.policy(hostname: plan.certificateHostname)) as? [String: Any])
        XCTAssertEqual(properties["SecPolicyName"] as? String, "public.example.org")
        let request = String(decoding: plan.request, as: UTF8.self)
        XCTAssertTrue(request.contains("Host: public.example.org\r\n")); XCTAssertTrue(request.contains("Accept-Encoding: identity\r\n"))
        XCTAssertFalse(request.contains("Authorization:")); XCTAssertFalse(request.contains("Cookie:")); XCTAssertFalse(request.contains("93.184.216.34"))
        XCTAssertThrowsError(try PublicLinkConnectionPlan(destination: destination, address: PublicLinkAddress("127.0.0.1")!))
    }

    func testTLSRejectsAnUntrustedSelfSignedCertificateWithoutChangingSystemTrust() throws {
        // Public DER fixture only. Its generated private key was discarded.
        let untrustedPublicCertificateDER = "MIICtjCCAZ4CCQDcBX9bSTbs6TANBgkqhkiG9w0BAQsFADAdMRswGQYDVQQDDBJwdWJsaWMuZXhhbXBsZS5vcmcwHhcNMjYxMDE5MTIyMDIyWhcNMzYxMDE2MTIyMDIyWjAdMRswGQYDVQQDDBJwdWJsaWMuZXhhbXBsZS5vcmcwggEiMA0GCSqGSIb3DQEBAQUAA4IBDwAwggEKAoIBAQDH0zEGIWAoYwZuw7uP3FTUJneEguHHcstRYUCRSTnjRU4aPm8KpcRiWsiezLMOs15GGDyzL0s1Th7LDiHRH2oMxbaWClK6VUZK6uWtNfo12zva1OcralZNaRA7aubN40f/b631CM/1Fk47F+l8ZdjRvYpyJvIYdHaSlHtbUKxkLWFmmjjkGrdaf5j4ARhdqnpkqZxjqzHJm4hrjHrE81EIpXZ8HpZjSDStRcmF6jsRFLtBLw+PlMTVPS3v0lt/g0L5WaO9ZWtQ+E3nGgjbGoD/EgQrIpffGh6VnA0xZpzPeJQ8X1l8KpqTM+S/tp1Vze6MNb+rOUOOdwsUfnDJbYBZAgMBAAEwDQYJKoZIhvcNAQELBQADggEBADycxGDwyJHLcJvrchC6VExa7TCXO8PkgiwOhFxUVXFUsKLbmhxJ6QoNIC/gj3LWQ/AsvDr3kGFW6SNsYhAeB7XLR7izAglGgvlcOGtH2QCK6uEW97PrbNDao+mUqBP/JKsDxPh2SxWVE3foj0Dsa/Wm9jHBBCLZvCkygYqaKfhyWmXsp6mSTHCVvHpMiIS+UKOKevo3ur8xfonPKVstubZiweA0dn/e28pA0ztvfQss3vI/EwavfRh1U7Gy2pHYDB9b6NkxLRn/cMYKdINPjTOuj7iRMxLg7znJldnzKMf6PGf/ek7rn2AFIPHg4IpKX2hbKgSDalazKQUbW90HG7I="
        let certificate = try XCTUnwrap(SecCertificateCreateWithData(nil, try XCTUnwrap(Data(base64Encoded: untrustedPublicCertificateDER)) as CFData))
        var trust: SecTrust?
        XCTAssertEqual(SecTrustCreateWithCertificates(certificate, PublicLinkTLS.policy(hostname: "public.example.org"), &trust), errSecSuccess)
        XCTAssertFalse(PublicLinkTLS.evaluate(try XCTUnwrap(trust), hostname: "public.example.org"))
    }

    func testHTTPParserStreamsFixedChunkedAndConnectionCloseBodies() throws {
        for fixture in ["HTTP/1.1 200 OK\r\nContent-Length: 5\r\nContent-Type: text/html\r\n\r\nhello",
                        "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n2;foo=bar\r\nhe\r\n3\r\nllo\r\n0\r\nX-Ignored: test\r\n\r\n",
                        "HTTP/1.0 200 OK\r\nContent-Type: text/html\r\n\r\nhello"] {
            var parser = PublicLinkHTTPParser(limit: 5), response: PublicLinkHTTPResponse?
            let bytes = Array(fixture.utf8)
            for (index, byte) in bytes.enumerated() { response = try parser.append(Data([byte]), end: index == bytes.count - 1) ?? response }
            XCTAssertEqual(response?.status, 200); XCTAssertEqual(response?.body, Data("hello".utf8))
        }
    }

    func testHTTPParserRejectsAmbiguousTruncatedCompressedAndOversizedResponses() throws {
        for fixture in ["HTTP/1.1 200 OK\r\nContent-Length: 1\r\nContent-Length: 1\r\n\r\nx",
                        "HTTP/1.1 200 OK\r\nContent-Length: 1\r\nTransfer-Encoding: chunked\r\n\r\nx",
                        "HTTP/1.1 200 OK\r\nContent-Encoding: gzip\r\n\r\nx",
                        "HTTP/1.1 200 OK\r\nContent-Length: 6\r\n\r\nhello!",
                        "HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nhell",
                        "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n6\r\nhello!\r\n0\r\n\r\n",
                        "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n1\r\nxZZ0\r\n\r\n",
                        "HTTP/1.1 200 OK\r\n bad: folded\r\n\r\nx"] {
            var parser = PublicLinkHTTPParser(limit: 5)
            XCTAssertThrowsError(try parser.append(Data(fixture.utf8), end: true))
        }
        var parser = PublicLinkHTTPParser(limit: 5)
        XCTAssertThrowsError(try parser.append(Data(repeating: 65, count: 32_769)))
    }

    func testHTMLDecodesCommonNamedEntitiesInTitles() throws {
        let url = URL(string: "https://public.example.org/page")!
        let parsed = try PublicLinkHTMLMetadata(data: Data("<title>G&uuml;nl&uuml;k &mdash; &Ccedil;i&ccedil;ek &unknown;</title>".utf8), url: url)
        XCTAssertEqual(parsed.title, "Günlük — Çiçek &unknown;")
        let hex = try PublicLinkHTMLMetadata(data: Data("<title>A&#x2014;B &#X2014;C &#8212;D</title>".utf8), url: url)
        XCTAssertEqual(hex.title, "A—B —C —D")
    }

    func testHTMLHonorsDeclaredMetaCharsetAndFallsBackToWindows1252() throws {
        let url = URL(string: "https://public.example.org/page")!, title = "Çiğdem Şişli İstanbul ıüö"
        func page(_ html: String, _ encoding: String.Encoding, type: String = "text/html") throws -> PublicLinkHTMLMetadata {
            try PublicLinkHTMLMetadata(data: try XCTUnwrap(html.data(using: encoding)), url: url, contentType: type)
        }
        XCTAssertEqual(try page("<title>\(title)</title>", .windowsCP1254, type: "text/html; charset=windows-1254").title, title)
        // The header wins over markup, an unknown header label falls through, and a UTF-8 BOM wins over a Latin-1 header.
        XCTAssertEqual(try page("<meta charset=\"utf-8\"><title>\(title)</title>", .windowsCP1254, type: "text/html; charset=iso-8859-9").title, title)
        XCTAssertEqual(try page("<meta charset=\"windows-1254\"><title>\(title)</title>", .windowsCP1254, type: "text/html; charset=bogus").title, title)
        XCTAssertEqual(try page("<title>\(title)</title>", .utf8, type: "text/html; x-charset=windows-1254; charset=utf-8").title, title)
        XCTAssertEqual(try page("\u{FEFF}<title>\(title)</title>", .utf8, type: "text/html; charset=iso-8859-1").title, title)
        // An XML declaration counts for XHTML only.
        XCTAssertEqual(try page("<?xml version=\"1.0\" encoding=\"windows-1254\"?><title>\(title)</title>", .utf8).title, title)
        XCTAssertEqual(try page("<?xml version=\"1.0\" encoding=\"windows-1254\"?><html><head><title>\(title)</title>", .windowsCP1254, type: "application/xhtml+xml").title, title)
        XCTAssertEqual(try page("<html><head><meta charset=\"ISO-8859-9\"><title>\(title)</title>", .windowsCP1254).title, title)
        XCTAssertEqual(try page("<meta http-equiv=\"Content-Type\" content=\"text/html; charset=windows-1254\"><meta property=\"og:title\" content=\"\(title)\">", .windowsCP1254).title, title)
        // An unknown label falls through to the next declaration; a UTF-16 label in markup means UTF-8.
        XCTAssertEqual(try page("<meta charset=\"bogus\"><meta charset=\"windows-1254\"><title>\(title)</title>", .windowsCP1254).title, title)
        XCTAssertEqual(try page("<meta charset=\"utf-16\"><title>\(title)</title>", .utf8).title, title)
        XCTAssertEqual(try page("<meta name=\"description\" data-charset=\"windows-1254\"><meta charset=\"utf-8\"><title>\(title)</title>", .utf8).title, title)
        for invalidName in ["@charset", "1charset"] {
            XCTAssertEqual(try page("<meta \(invalidName)=\"windows-1252\"><meta charset=\"utf-8\"><title>\(title)</title>", .utf8).title, title)
        }
        XCTAssertEqual(try page("<meta charset=\" utf-16le \"><title>\(title)</title>", .utf8).title, title)
        XCTAssertEqual(try page("<meta charset=\"\" http-equiv=\"Content-Type\" content=\"text/html; charset=windows-1254\"><title>\(title)</title>", .windowsCP1254).title, title)
        XCTAssertEqual(try page("<meta http-equiv=\" Content-Type \" content=\"text/html; charset=windows-1254\"><title>\(title)</title>", .windowsCP1254).title, title)
        // Meta content may declare charset without a semicolon; another parameter name ending in charset is not the charset.
        XCTAssertEqual(try page("<meta http-equiv=\"Content-Type\" content=\"text/html charset=windows-1254\"><title>\(title)</title>", .windowsCP1254).title, title)
        XCTAssertNotEqual(try page("<meta http-equiv=\"Content-Type\" content=\"text/html x-charset=windows-1254\"><title>\(title)</title>", .windowsCP1254).title, title)
        XCTAssertEqual(try page(String(repeating: "<meta>", count: 257) + "<meta charset=windows-1254><title>\(title)</title>", .windowsCP1254).title, title)
        XCTAssertEqual(try page("<meta charset=\"windows-1254\" data-x=\"" + String(repeating: "x", count: 2200) + "\"><title>\(title)</title>", .windowsCP1254).title, title)
        XCTAssertEqual(try page("<meta charset=\"utf-8\" charset=\"windows-1252\"><title>\(title)</title>", .utf8).title, title)
        XCTAssertEqual(try page("<meta content=\"" + String(repeating: "x", count: 9000) + "\"><!-- <title>Fake</title> --><title>Real</title>", .utf8).title, "Real")
        for decoy in ["<!-- <meta charset=\"windows-1252\"> -->",
                      "<script>const fake = '<meta charset=\"windows-1252\">';</script>",
                      "<div data-value=\"<meta charset='windows-1252'>\"></div>"] {
            XCTAssertEqual(try page(decoy + "<meta charset=\"utf-8\"><title>\(title)</title>", .utf8).title, title)
        }
        // Undeclared bytes that are not UTF-8 are windows-1252 like Windows, so 0x92 is a curly apostrophe, not a stripped control.
        XCTAssertEqual(try page("<title>Café ’s</title>", .windowsCP1252).title, "Café ’s")
        XCTAssertEqual(try page("<title>\(title)</title>", .utf8).title, title)
    }

    func testHTMLTitleKeepsJoinersButDropsControlsAndBidirectionalOverrides() throws {
        let url = URL(string: "https://public.example.org/page")!
        let family = "👨\u{200D}👩\u{200D}👧", persian = "می\u{200C}خواهم"
        func parsed(_ html: String) throws -> PublicLinkHTMLMetadata { try PublicLinkHTMLMetadata(data: Data(html.utf8), url: url) }
        func title(_ html: String) throws -> String? { try parsed(html).title }
        // Joiners build emoji sequences and Persian words; numeric references to them decode, as on Windows.
        XCTAssertEqual(try title("<title>\(family) \(persian)</title>"), "\(family) \(persian)")
        XCTAssertEqual(try title("<meta property='og:title' content='\(family)'>"), family)
        XCTAssertEqual(try title("<title>&#x1F468;&#x200D;&#x1F4BB; dev&#8204;x</title>"), "👨\u{200D}💻 dev\u{200C}x")
        // Control characters are still removed (or left literal as a reference).
        XCTAssertEqual(try title("<title>a\u{7}b\u{85}c\n d &#0;&#x85;</title>"), "ab c d &#0;&#x85;")
        // Bidirectional embeddings, overrides and isolates can reorder a title to spoof another one: dropped raw or as references.
        XCTAssertEqual(try title("<title>invoice\u{202E}fdp.exe \u{2066}x\u{2069}</title>"), "invoicefdp.exe x")
        XCTAssertEqual(try title("<title>a&#x202E;b&#8294;c&#x2069;</title>"), "abc")
        // The implicit LRM, RLM and ALM marks reorder neighbouring text the same way; uppercase hex references decode like lowercase.
        XCTAssertEqual(try title("<title>a\u{200E}b\u{200F}c\u{061C}d&#x200E;e&#8207;f&#x61C;g</title>"), "abcdefg")
        XCTAssertEqual(try title("<title>x&#X200D;y&#X200C;z</title>"), "x\u{200D}y\u{200C}z")
        XCTAssertEqual(try title("<meta property='og:title' content='\u{202A}\u{202B}\u{202C}\u{202D}x\u{2067}\u{2068}'>"), "x")
        XCTAssertEqual(try parsed("<meta name=author content='Wri\u{202E}ter'>").author, "Writer")
    }

    func testHTMLExtractsBoundedTextAndOneSafeThumbnailWithoutExecutingOrFollowingOtherResources() throws {
        let url = URL(string: "https://public.example.org/page")!
        let html = #"<html><!--<meta property='og:title' content='comment'>--><script><meta property='og:title' content='script'>fetch('http://localhost')</script><title>fallback</title><meta content='A &amp; B &#x1F30D;' property='og:title'><meta name=author content='Writer'><meta property='og:image' content='/cover.png'><img src='http://localhost/tracking'><iframe src='http://localhost'></iframe></html>"#
        let parsed = try PublicLinkHTMLMetadata(data: Data(html.utf8), url: url)
        XCTAssertEqual(parsed.title, "A & B 🌍"); XCTAssertEqual(parsed.author, "Writer"); XCTAssertEqual(parsed.thumbnailURL?.absoluteString, "https://public.example.org/cover.png")
        let blocked = try PublicLinkHTMLMetadata(data: Data(#"<title>Plain &lt;img&gt; &#0;</title><meta property='og:image' content='http://127.0.0.1/private'>"#.utf8), url: url)
        XCTAssertTrue(blocked.title?.contains("Plain <img>") == true); XCTAssertNil(blocked.thumbnailURL)
        let long = try PublicLinkHTMLMetadata(data: Data(("<meta property='og:title' content='" + String(repeating: "a", count: 3000) + "'>").utf8), url: url)
        XCTAssertEqual(long.title?.count, 500)
        XCTAssertThrowsError(try PublicLinkHTMLMetadata(data: Data(repeating: 65, count: 512 * 1024 + 1), url: url))
    }

    func testWhitespaceOnlyOpenGraphImageGivesNoThumbnailAndValidOneIsKept() throws {
        let url = URL(string: "https://public.example.org/page")!
        for blank in ["", "   ", "\n\t"] {
            XCTAssertNil(try PublicLinkHTMLMetadata(data: Data("<meta property='og:image' content='\(blank)'>".utf8), url: url).thumbnailURL)
        }
        let valid = try PublicLinkHTMLMetadata(data: Data("<meta property='og:image' content='/a.png'>".utf8), url: url)
        XCTAssertEqual(valid.thumbnailURL?.absoluteString, "https://public.example.org/a.png")
    }

    func testEmptyTitleCandidatesFallThroughToTheNextOne() throws {
        let url = URL(string: "https://public.example.org/page")!
        let twitter = try PublicLinkHTMLMetadata(data: Data("<title>Page</title><meta property='og:title' content='  '><meta name='twitter:title' content='Tweet'>".utf8), url: url)
        XCTAssertEqual(twitter.title, "Tweet")
        let page = try PublicLinkHTMLMetadata(data: Data("<title>Page</title><meta property='og:title' content=''><meta name='twitter:title' content=' '>".utf8), url: url)
        XCTAssertEqual(page.title, "Page")
    }

    func testBlankSecureImageFallsBackToOpenGraphImage() throws {
        let url = URL(string: "https://public.example.org/page")!
        for blank in ["", "   "] {
            let html = "<meta property='og:image:secure_url' content='\(blank)'><meta property='og:image' content='/a.png'>"
            XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(html.utf8), url: url).thumbnailURL?.absoluteString, "https://public.example.org/a.png")
        }
    }

    func testPaddedSecureImageIsTrimmedBeforeResolving() throws {
        let url = URL(string: "https://public.example.org/page")!
        let html = "<meta property='og:image:secure_url' content=' /secure.png '><meta property='og:image' content='/a.png'>"
        XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(html.utf8), url: url).thumbnailURL?.absoluteString, "https://public.example.org/secure.png")
    }

    func testNonHTTPSSecureImageFallsBackToOpenGraphImage() throws {
        let url = URL(string: "https://public.example.org/page")!
        let html = "<meta property='og:image:secure_url' content='http://public.example.org/secure.png'><meta property='og:image' content='/a.png'>"
        XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(html.utf8), url: url).thumbnailURL?.absoluteString, "https://public.example.org/a.png")
    }

    func testUnclosedScriptOgTitleIsNotThePreviewTitle() throws {
        let url = URL(string: "https://public.example.org/page")!
        let unclosed = try PublicLinkHTMLMetadata(data: Data(#"<html><title>Real</title><script><meta property='og:title' content='script'>"#.utf8), url: url)
        XCTAssertEqual(unclosed.title, "Real")
        let literalTitle = try PublicLinkHTMLMetadata(data: Data(#"<script>const m="<title>";<meta property='og:title' content='script'>"#.utf8), url: url)
        XCTAssertNil(literalTitle.title)
    }

    func testUnclosedStyleOgTitleIsNotThePreviewTitle() throws {
        let url = URL(string: "https://public.example.org/page")!
        let unclosed = try PublicLinkHTMLMetadata(data: Data(#"<html><title>Real</title><style><meta property='og:title' content='Sahte'>"#.utf8), url: url)
        XCTAssertEqual(unclosed.title, "Real")
        let afterTitle = try PublicLinkHTMLMetadata(data: Data(#"<style>h1{color:red}<title></title><meta property='og:title' content='Sahte'>"#.utf8), url: url)
        XCTAssertNil(afterTitle.title)
    }

    func testUnclosedCommentRunsToTheEndAndQuotedCommentStartKeepsTheThumbnail() throws {
        let url = URL(string: "https://public.example.org/page")!
        for hidden in ["<!-- <div><meta property='og:image' content='https://public.example.org/hidden.png'>", "<!-- a > b <meta property='og:image' content='https://public.example.org/hidden.png'>"] {
            XCTAssertNil(try PublicLinkHTMLMetadata(data: Data(hidden.utf8), url: url).thumbnailURL)
        }
        for empty in ["<!-->", "<!--->", "<!-- a --!>"] {
            let parsed = try PublicLinkHTMLMetadata(data: Data((empty + "<meta property='og:image' content='https://public.example.org/real.png'>").utf8), url: url)
            XCTAssertEqual(parsed.thumbnailURL?.absoluteString, "https://public.example.org/real.png", empty)
        }
        let quoted = try PublicLinkHTMLMetadata(data: Data("<meta name='description' content='a <!-- b'><meta property='og:image' content='https://public.example.org/real.png'>".utf8), url: url)
        XCTAssertEqual(quoted.thumbnailURL?.absoluteString, "https://public.example.org/real.png")
    }

    func testTextareaContentIsNotThePreviewTitle() throws {
        let url = URL(string: "https://public.example.org/page")!
        let parsed = try PublicLinkHTMLMetadata(data: Data("<title>gerçek</title><textarea><meta property='og:title' content='Sahte'></textarea>".utf8), url: url)
        XCTAssertEqual(parsed.title, "gerçek")
        let closedFirst = try PublicLinkHTMLMetadata(data: Data("<textarea><meta property='og:title' content='fake'></textarea><title>Real</title>".utf8), url: url)
        XCTAssertEqual(closedFirst.title, "Real")
    }

    func testUnclosedTextareaHidesTheRestOfThePageAndStaysFast() throws {
        let url = URL(string: "https://public.example.org/page")!
        let unclosed = try PublicLinkHTMLMetadata(data: Data("<textarea><meta property='og:title' content='x'><title>T</title>".utf8), url: url)
        XCTAssertNil(unclosed.title)
        let repeated = try PublicLinkHTMLMetadata(data: Data(String(repeating: "<textarea>", count: 50_000).utf8), url: url)
        XCTAssertNil(repeated.title)
    }

    func testUnclosedBlocksHideTheRestOfThePage() throws {
        let url = URL(string: "https://public.example.org/page")!
        for opener in ["<script>", "<STYLE type='text/css'>", "<textarea\n>", "<!--"] {
            let page = opener + "<meta property='og:title' content='Hidden'><meta property='og:image' content='https://public.example.org/hidden.png'><title>Hidden</title>"
            let parsed = try PublicLinkHTMLMetadata(data: Data(page.utf8), url: url)
            XCTAssertNil(parsed.title, opener); XCTAssertNil(parsed.thumbnailURL, opener)
        }
        // A closed one hides only its own content; the end tag may carry ASCII whitespace before `>`.
        for (opener, closer) in [("<script>", "</SCRIPT \t>"), ("<style>", "</style>"), ("<textarea>", "</textarea\n>"), ("<!--", "--!>")] {
            let page = opener + "<meta property='og:title' content='Hidden'>" + closer + "<meta property='og:title' content='Real'>"
            XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(page.utf8), url: url).title, "Real", opener)
        }
        // A start tag that never gets its `>` hides nothing.
        XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data("<title>Real</title><script".utf8), url: url).title, "Real")
    }

    func testCustomElementsNamedLikeRawTextStartNothing() throws {
        let url = URL(string: "https://public.example.org/page")!
        for name in ["script-widget", "style-x", "textarea-x", "stylex", "script_x", "scripts"] {
            let page = "<\(name)>x</\(name)><meta property='og:title' content='Real'>"
            XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(page.utf8), url: url).title, "Real", name)
        }
        // The name ends at `/` as at whitespace or `>`.
        XCTAssertNil(try PublicLinkHTMLMetadata(data: Data("<script/><meta property='og:title' content='Hidden'>".utf8), url: url).title)
    }

    func testMarkersInsideMetaAttributesStartNothing() throws {
        let url = URL(string: "https://public.example.org/page")!
        for marker in ["<script>", "<style>", "<!--", "<textarea>"] {
            let page = "<meta name='k' content='a \(marker) b'><meta property='og:title' content='Real'>"
            XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(page.utf8), url: url).title, "Real", marker)
        }
        let double = "<meta name=\"k\" content=\"a <script> b\"><meta property='og:title' content='Real'>"
        XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(double.utf8), url: url).title, "Real")
    }

    func testMarkersInsideQuotedAttributesOfAnyTagStartNothing() throws {
        let url = URL(string: "https://public.example.org/page")!
        func parsed(_ html: String) throws -> PublicLinkHTMLMetadata { try PublicLinkHTMLMetadata(data: Data(html.utf8), url: url) }
        for marker in ["<textarea>", "<script>", "<style>", "<!--"] {
            XCTAssertEqual(try parsed("<div data-example=\"\(marker)\"></div><meta property=\"og:title\" content=\"Real\">").title, "Real", marker)
            XCTAssertEqual(try parsed("<div data-example='\(marker)'></div><meta property=\"og:title\" content=\"Real\">").title, "Real", marker)
        }
        // A quote is a value only right after `=`: this apostrophe is text, so the comment after the tag still hides its meta tag.
        XCTAssertEqual(try parsed("<a title=it's><!-- <meta property='og:title' content='hidden'> --><title>real</title>").title, "real")
        // Quotes that never close, or that close only after every `>`, leave the scan one pass long.
        let pages = [String(repeating: "<a x=\"", count: 512 * 1024 / 6), String(repeating: "<a x='>'", count: (512 * 1024 - 1) / 8) + "\"",
            String(repeating: "<div \"", count: 512 * 1024 / 6)]
        for page in pages {
            let start = Date()
            _ = try parsed(page)
            XCTAssertLessThan(Date().timeIntervalSince(start), 10, String(page.prefix(12)))
        }
    }

    func testQuotedGreaterThanInABlockStartTagDoesNotEndIt() throws {
        let url = URL(string: "https://public.example.org/page")!
        let script = "<script data-x=\"> </script>\">const x='<meta property=\"og:title\" content=\"Fake\">';</script><title>Real</title>"
        XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(script.utf8), url: url).title, "Real")
        let textarea = "<textarea data-x=\"> </textarea>\"><meta property=\"og:title\" content=\"Hidden\"></textarea><title>Real</title>"
        XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(textarea.utf8), url: url).title, "Real")
    }

    func testPagesOfUnclosedTagsParseInLinearTime() throws {
        let url = URL(string: "https://public.example.org/page")!
        func filled(_ unit: String) -> String { String(repeating: unit, count: 512 * 1024 / unit.utf8.count) }
        let pages = ["<title", "<title>", "<!--", "<script>", "<style>", "<textarea>", "<script-x>", "<style x", "<meta ", "<meta \"", "<meta '\"'\"",
            "<", "&amp;", "<title \"", "<title-x>"].map(filled)
            + ["<title \"", "<title '\"'\""].map { String(repeating: $0, count: 511 * 1024 / $0.utf8.count) + ">" }
            + [String(repeating: "<meta " + String(repeating: "a", count: 4000) + ">", count: 128)]
        for page in pages {
            let start = Date()
            _ = try PublicLinkHTMLMetadata(data: Data(page.utf8), url: url)
            // The quadratic patterns took seconds at 32 KiB and minutes at this size. A linear scan stays well under the bound
            // even in an unoptimized test build on a shared CI runner, where 512 KiB of `<` took about 2 seconds.
            XCTAssertLessThan(Date().timeIntervalSince(start), 10, String(page.prefix(12)))
        }
    }

    func testTagsAfterUnclosedOrOversizedTagsAreStillRead() throws {
        let url = URL(string: "https://public.example.org/page")!
        func parsed(_ html: String) throws -> PublicLinkHTMLMetadata { try PublicLinkHTMLMetadata(data: Data(html.utf8), url: url) }
        XCTAssertEqual(try parsed("<title x <TITLE >Second</title >").title, "Second")
        XCTAssertEqual(try parsed("<title>" + String(repeating: "a", count: 8193) + "</title><title>Short</title>").title, "Short")
        XCTAssertEqual(try parsed("<meta " + String(repeating: "a", count: 8193) + "><meta property='og:title' content='Meta'><title>Page</title>").title, "Meta")
        XCTAssertEqual(try parsed("<script><title>Hidden</title></script ><!-- <title>Gone</title> --><title>Shown</title>").title, "Shown")
        XCTAssertEqual(try parsed("<title>Ti<b>t</b>le</title><script>").title, "Title")
        XCTAssertEqual(try parsed("<meta x" + String(repeating: "b", count: 3000) + " property='og:title' content='A &amp; B'>").title, "A & B")
    }

    func testTitleIsReadOnlyFromTheExactTitleTagLikeWindows() throws {
        let url = URL(string: "https://public.example.org/page")!
        func title(_ html: String) throws -> String? { try PublicLinkHTMLMetadata(data: Data(html.utf8), url: url).title }
        XCTAssertEqual(try title("<title-widget>" + String(repeating: "W", count: 600) + "</title-widget><title>Real</title>"), "Real")
        // As on Windows, only ASCII whitespace, `/` or `>` ends the name.
        for name in ["titlex", "title\u{A0}x", "title\u{B}x"] {
            XCTAssertEqual(try title("<\(name)>Fake</title><title>Real</title>"), "Real", name)
        }
        XCTAssertEqual(try title("<title\tlang=en>Tab</title>"), "Tab")
        XCTAssertEqual(try title("<title/>Slash</title>"), "Slash")
        XCTAssertEqual(try title("<TITLE lang=\"tr\">Büyük</TITLE>"), "Büyük")
    }

    func testQuotedGreaterThanInATitleStartTagDoesNotEndIt() throws {
        let url = URL(string: "https://public.example.org/page")!
        func title(_ html: String) throws -> String? { try PublicLinkHTMLMetadata(data: Data(html.utf8), url: url).title }
        XCTAssertEqual(try title("<title data-x=\"a>b\">Real</title>"), "Real")
        XCTAssertEqual(try title("<title data-x='a>b' lang=en>Real</title>"), "Real")
        // A quote that never closes is text: the tag ends at its first `>`, as on Windows.
        XCTAssertEqual(try title("<title data-x=\"a>Real</title>"), "Real")
    }

    func testGreaterThanInsideQuotedMetaValueKeepsTheTitle() throws {
        let url = URL(string: "https://public.example.org/page")!
        let html = "<meta property=\"og:title\" content=\"Tips > Tricks\"><meta property='og:image' content='/a.png'><title>Page</title>"
        let parsed = try PublicLinkHTMLMetadata(data: Data(html.utf8), url: url)
        XCTAssertEqual(parsed.title, "Tips > Tricks")
        XCTAssertEqual(parsed.thumbnailURL?.absoluteString, "https://public.example.org/a.png")
        let single = "<meta property='og:title' content='Tips > Tricks'><title>Page</title>"
        XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(single.utf8), url: url).title, "Tips > Tricks")
        // A quote that never closes does not swallow the tags after it: the tag ends at its first `>` as before.
        let unclosed = "<meta name='size' content=\"5\" tall\"><meta property='og:title' content='Meta'><title>Page</title>"
        XCTAssertEqual(try PublicLinkHTMLMetadata(data: Data(unclosed.utf8), url: url).title, "Meta")
    }
}

#if !STANDALONE_TESTS
private actor PublicLinkProbe {
    var hosts: [String] = [], plans: [PublicLinkConnectionPlan] = []
    let answers: [[PublicLinkAddress]], responses: [PublicLinkHTTPResponse]
    init(answers: [[PublicLinkAddress]], responses: [PublicLinkHTTPResponse]) { self.answers = answers; self.responses = responses }
    func resolve(_ host: String) throws -> [PublicLinkAddress] {
        hosts.append(host); guard hosts.count <= answers.count else { throw PublicLinkError.resolution }; return answers[hosts.count - 1]
    }
    func exchange(_ plan: PublicLinkConnectionPlan) throws -> PublicLinkHTTPResponse {
        plans.append(plan); guard plans.count <= responses.count else { throw PublicLinkError.invalidResponse }; return responses[plans.count - 1]
    }
}

final class PublicLinkNetworkAsyncTests: XCTestCase {
    private func client(_ probe: PublicLinkProbe) -> PublicLinkNetwork {
        PublicLinkNetwork(resolve: { try await probe.resolve($0) }, exchange: { plan, _ in try await probe.exchange(plan) })
    }
    func testAnyPrivateDNSAnswerPreventsEveryConnection() async throws {
        let probe = PublicLinkProbe(answers: [[PublicLinkAddress("93.184.216.34")!, PublicLinkAddress("100.64.0.1")!]], responses: [])
        do { _ = try await client(probe).fetch(URL(string: "https://public.example.org/a")!, limit: 100); XCTFail("Private DNS answer accepted") }
        catch { XCTAssertEqual(error as? PublicLinkError, .blockedAddress) }
        let count = await probe.plans.count; XCTAssertEqual(count, 0)
    }
    func testDeadlineSpansRedirectsInsteadOfRestartingPerHop() async throws {
        let probe = PublicLinkProbe(answers: Array(repeating: [PublicLinkAddress("93.184.216.34")!], count: 4),
            responses: Array(repeating: PublicLinkHTTPResponse(status: 302, headers: ["location": "/next"], body: Data()), count: 4))
        let slow = PublicLinkNetwork(resolve: { try await probe.resolve($0) }, exchange: { plan, _ in
            try await Task.sleep(for: .milliseconds(200)); return try await probe.exchange(plan) })
        let started = ContinuousClock.now
        do { _ = try await slow.fetch(URL(string: "https://public.example.org/a")!, limit: 100, deadline: .milliseconds(300)); XCTFail("Chain outlived its deadline") }
        catch { XCTAssertEqual(error as? PublicLinkError, .timeout) }
        XCTAssertLessThan(ContinuousClock.now - started, .milliseconds(700))
        let plans = await probe.plans; XCTAssertLessThanOrEqual(plans.count, 2)
    }
    func testFetchWithinTheDeadlineStillReturnsTheResponse() async throws {
        let probe = PublicLinkProbe(answers: [[PublicLinkAddress("93.184.216.34")!]], responses: [PublicLinkHTTPResponse(status: 200, headers: [:], body: Data("ok".utf8))])
        let result = try await client(probe).fetch(URL(string: "https://public.example.org/a")!, limit: 100, deadline: .seconds(5))
        XCTAssertEqual(result.body, Data("ok".utf8))
    }
    func testRedirectRebindingRevalidatesDNSBeforeSendingAnotherHTTPRequest() async throws {
        let probe = PublicLinkProbe(answers: [[PublicLinkAddress("93.184.216.34")!], [PublicLinkAddress("127.0.0.1")!]],
            responses: [PublicLinkHTTPResponse(status: 302, headers: ["location": "/next"], body: Data())])
        do { _ = try await client(probe).fetch(URL(string: "https://public.example.org/a")!, limit: 100); XCTFail("Rebinding accepted") }
        catch { XCTAssertEqual(error as? PublicLinkError, .blockedAddress) }
        let plans = await probe.plans, hosts = await probe.hosts
        XCTAssertEqual(plans.count, 1); XCTAssertEqual(hosts.count, 2)
    }
    func testPublicRedirectPinsEachAddressAndKeepsItsOwnTLSHostname() async throws {
        let probe = PublicLinkProbe(answers: [[PublicLinkAddress("93.184.216.34")!], [PublicLinkAddress("8.8.8.8")!]], responses: [
            PublicLinkHTTPResponse(status: 302, headers: ["location": "https://cdn.example.org/next"], body: Data()),
            PublicLinkHTTPResponse(status: 200, headers: ["content-type": "text/html"], body: Data("done".utf8))])
        let result = try await client(probe).fetch(URL(string: "https://public.example.org/a")!, limit: 100)
        let plans = await probe.plans
        XCTAssertEqual(result.url.absoluteString, "https://cdn.example.org/next"); XCTAssertEqual(result.body, Data("done".utf8))
        XCTAssertEqual(plans.map(\.tlsServerName), ["public.example.org", "cdn.example.org"])
        XCTAssertEqual(plans.map { $0.address.text }, ["93.184.216.34", "8.8.8.8"])
    }
    func testUnsafeRedirectCannotResolveOrConnectAndHopBudgetIsEnforced() async throws {
        let syntheticUserInfo = "synthetic-user" + ":" + "synthetic-password" + "@"
        for location in ["http://public.example.org/plain", "https://127.0.0.1/secret", "https://" + syntheticUserInfo + "cdn.example.org/a"] {
            let probe = PublicLinkProbe(answers: [[PublicLinkAddress("93.184.216.34")!]], responses: [PublicLinkHTTPResponse(status: 302, headers: ["location": location], body: Data())])
            do { _ = try await client(probe).fetch(URL(string: "https://public.example.org/a")!, limit: 100); XCTFail("Unsafe redirect accepted") }
            catch { XCTAssertEqual(error as? PublicLinkError, .blockedURL) }
            let hosts = await probe.hosts, plans = await probe.plans; XCTAssertEqual(hosts.count, 1); XCTAssertEqual(plans.count, 1)
        }
        let probe = PublicLinkProbe(answers: Array(repeating: [PublicLinkAddress("93.184.216.34")!], count: 4), responses: Array(repeating: PublicLinkHTTPResponse(status: 302, headers: ["location": "/again"], body: Data()), count: 4))
        do { _ = try await client(probe).fetch(URL(string: "https://public.example.org/a")!, limit: 100); XCTFail("Unbounded redirect accepted") }
        catch { XCTAssertEqual(error as? PublicLinkError, .redirects) }
        let plans = await probe.plans; XCTAssertEqual(plans.count, 4)
    }
}
#endif
