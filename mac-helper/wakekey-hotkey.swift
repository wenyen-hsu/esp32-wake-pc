// Global hotkey Ctrl+Option+Cmd+T -> open a brand-new Terminal window.
// Uses Carbon RegisterEventHotKey, which needs no Accessibility permission.
import AppKit
import Carbon

// The ESP types blindly with US key codes. With a Chinese (or any non-Latin) input method active the
// command would turn into composed characters, so switch to the ASCII keyboard layout first.
func selectAsciiInputSource() {
    guard let ascii = TISCopyCurrentASCIICapableKeyboardLayoutInputSource()?.takeRetainedValue() else { return }
    TISSelectInputSource(ascii)
}

func openNewTerminalWindow() {
    selectAsciiInputSource()
    // The dedicated profile closes its own window when the ESP sends exit.
    let profile = Bundle.main.executableURL!.deletingLastPathComponent()
        .appendingPathComponent("WakeKey.terminal")
    let task = Process()
    task.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    task.arguments = ["-a", "Terminal", profile.path]
    try? task.run()
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)  // no Dock icon, no menu bar

var eventSpec = EventTypeSpec(
    eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
InstallEventHandler(
    GetApplicationEventTarget(),
    { _, _, _ in
        openNewTerminalWindow()
        return noErr
    }, 1, &eventSpec, nil, nil)

var hotKeyRef: EventHotKeyRef?
let status = RegisterEventHotKey(
    UInt32(kVK_ANSI_T), UInt32(controlKey | optionKey | cmdKey),
    EventHotKeyID(signature: OSType(0x574B_4559), id: 1),
    GetApplicationEventTarget(), 0, &hotKeyRef)
guard status == noErr else {
    FileHandle.standardError.write(Data("RegisterEventHotKey failed: \(status)\n".utf8))
    exit(1)
}
app.run()
