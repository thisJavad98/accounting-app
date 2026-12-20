import AppKit
import Foundation

guard CommandLine.arguments.count >= 3 else {
    fputs("usage: render-fixture.swift <text-file> <png-file>\n", stderr)
    exit(2)
}

let textURL = URL(fileURLWithPath: CommandLine.arguments[1])
let outURL = URL(fileURLWithPath: CommandLine.arguments[2])
let lines = try String(contentsOf: textURL, encoding: .utf8)
    .split(separator: "\n", omittingEmptySubsequences: false)
    .map(String.init)

let width = 900
let height = 1200
guard let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: width,
    pixelsHigh: height,
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: 0,
    bitsPerPixel: 0
) else {
    fputs("failed to create bitmap\n", stderr)
    exit(1)
}
rep.size = NSSize(width: width, height: height)

NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
NSColor(calibratedRed: 236.0 / 255.0, green: 232.0 / 255.0, blue: 220.0 / 255.0, alpha: 1).setFill()
NSBezierPath.fill(NSRect(x: 0, y: 0, width: width, height: height))

func persianFont(size: CGFloat) -> NSFont {
    NSFont(name: "Tahoma", size: size)
        ?? NSFont(name: "GeezaPro", size: size)
        ?? NSFont.systemFont(ofSize: size)
}
let titleFont = persianFont(size: 42)
let bodyFont = persianFont(size: 34)
let color = NSColor(calibratedWhite: 18.0 / 255.0, alpha: 1)
let paragraph = NSMutableParagraphStyle()
paragraph.alignment = .right
paragraph.baseWritingDirection = .rightToLeft

var yFromTop: CGFloat = 80
for (index, line) in lines.enumerated() {
    let font = index == 0 ? titleFont : bodyFont
    let attributed = NSAttributedString(string: line, attributes: [
        .font: font,
        .foregroundColor: color,
        .paragraphStyle: paragraph,
    ])
    let size = attributed.size()
    let y = CGFloat(height) - yFromTop - size.height
    attributed.draw(in: NSRect(x: 70, y: y, width: CGFloat(width) - 140, height: size.height + 8))
    yFromTop += 90
}
NSGraphicsContext.restoreGraphicsState()

guard let png = rep.representation(using: .png, properties: [:]) else {
    fputs("failed to encode png\n", stderr)
    exit(1)
}
try png.write(to: outURL)
print(outURL.path)
