// Diagnostic host-capability evidence, not evidence that WebKit used Metal
// for a particular frame, not physical scanout, and never a release pass.
import Foundation
import Metal
import CoreGraphics

var report: [String: Any] = [
    "host": "macOS",
    "physicalScanoutVerified": false,
    "webkitGPUUseVerified": false,
    "deviceNames": MTLCopyAllDevices().map { $0.name },
    "displayModeRefreshHz": CGDisplayCopyDisplayMode(CGMainDisplayID())?.refreshRate ?? 0,
    "metalCommandCompleted": false
]
if let device = MTLCreateSystemDefaultDevice() {
    report["defaultDevice"] = device.name
    report["deviceHeadless"] = device.isHeadless
    report["deviceRemovable"] = device.isRemovable
    if let queue = device.makeCommandQueue(),
       let buffer = device.makeBuffer(length: 256, options: .storageModeShared),
       let command = queue.makeCommandBuffer(),
       let encoder = command.makeBlitCommandEncoder() {
        memset(buffer.contents(), 0, 256)
        encoder.fill(buffer: buffer, range: 0..<256, value: 0x5a)
        encoder.endEncoding()
        command.commit()
        command.waitUntilCompleted()
        let bytes = buffer.contents().assumingMemoryBound(to: UInt8.self)
        report["metalCommandCompleted"] = command.status == .completed &&
            (0..<256).allSatisfy { bytes[$0] == 0x5a }
        report["commandStatus"] = command.status.rawValue
        if let error = command.error { report["commandError"] = error.localizedDescription }
    }
}
let data = try JSONSerialization.data(withJSONObject: report, options: [.sortedKeys])
print("EC_APPLE_HOST_CAPABILITY " + String(decoding: data, as: UTF8.self))
