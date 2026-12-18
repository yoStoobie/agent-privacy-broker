import AppKit
import CoreGraphics
import Darwin
import Foundation

let minWidth = 400.0
let minHeight = 300.0
let stableSamples = 5
let sampleInterval = 0.4
let deadline = Date().addingTimeInterval(45)

func fail(_ code: String) -> Never {
    FileHandle.standardError.write(Data("native-macos: FAIL \(code)\n".utf8))
    exit(1)
}

let args = CommandLine.arguments
guard args.count == 3, let pid = Int32(args[1]), pid > 1 else {
    fail("usage")
}
let expectedPath = URL(fileURLWithPath: "target/debug/apb-desktop").resolvingSymlinksInPath().path

func checkProcess() -> String {
    guard kill(pid, 0) == 0 else { return "process-not-running" }
    guard let app = NSRunningApplication(processIdentifier: pid) else { return "not-registered-app" }
    if app.isTerminated { return "process-terminated" }
    guard app.activationPolicy == .regular else { return "not-regular-app" }
    guard app.executableURL?.resolvingSymlinksInPath().path == expectedPath else {
        return "executable-mismatch"
    }
    return ""
}

struct Snapshot: Equatable {
    let number: Int
    let x: Int
    let y: Int
    let width: Int
    let height: Int
}

func findWindow() -> (Snapshot?, String) {
    guard let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else {
        return (nil, "window-list-unavailable")
    }
    var sawTitleMismatch = false
    var best: (Snapshot, Double)?
    for info in list {
        guard let owner = info[kCGWindowOwnerPID as String] as? Int, owner == Int(pid) else { continue }
        guard let layer = info[kCGWindowLayer as String] as? Int, layer == 0 else { continue }
        if let alpha = info[kCGWindowAlpha as String] as? Double, alpha < 0.5 { continue }
        guard let number = info[kCGWindowNumber as String] as? Int,
              let boundsDict = info[kCGWindowBounds as String] as? NSDictionary,
              let rect = CGRect(dictionaryRepresentation: boundsDict) else { continue }
        guard rect.width >= minWidth, rect.height >= minHeight else { continue }
        if let title = info[kCGWindowName as String] as? String, !title.isEmpty, title != args[2] {
            sawTitleMismatch = true
            continue
        }
        let area = Double(rect.width * rect.height)
        let snapshot = Snapshot(number: number, x: Int(rect.minX), y: Int(rect.minY), width: Int(rect.width), height: Int(rect.height))
        if best == nil || area > best!.1 { best = (snapshot, area) }
    }
    if let found = best { return (found.0, "") }
    return (nil, sawTitleMismatch ? "window-title-mismatch" : "no-substantial-window")
}

var lastReason = "no-substantial-window"
var previous: Snapshot?
var streak = 0

while Date() < deadline {
    let processReason = checkProcess()
    if !processReason.isEmpty {
        fail(processReason)
    }
    let (snapshot, reason) = findWindow()
    if let current = snapshot {
        if current == previous {
            streak += 1
        } else {
            previous = current
            streak = 1
        }
        if streak >= stableSamples {
            let finalReason = checkProcess()
            if !finalReason.isEmpty { fail(finalReason) }
            print("native-macos: OK window-visible stable-samples=\(streak)")
            exit(0)
        }
    } else {
        previous = nil
        streak = 0
        lastReason = reason
    }
    Thread.sleep(forTimeInterval: sampleInterval)
}

fail(streak > 0 ? "window-unstable" : lastReason)
