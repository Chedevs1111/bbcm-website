// BBM Legal widget for the Mac desktop. It reads a short summary from the members' desk with this Mac's own key.
// It cannot send or change anything. The key is kept in the Keychain; the summary is kept in memory only.
import AppKit
import Security
import ServiceManagement
import SwiftUI

#if TESTING
let SITE = URL(string: "http://localhost:4811/")!
#else
let SITE = URL(string: "https://bbm.africa/")!
#endif
let NAVY = Color(red: 0.043, green: 0.071, blue: 0.133), GOLD = Color(red: 0.93, green: 0.816, blue: 0.455)
let SOFT = Color(red: 0.79, green: 0.83, blue: 0.91), RED = Color(red: 1, green: 0.7, blue: 0.655), GREEN = Color(red: 0.655, green: 0.91, blue: 0.765)

struct Summary: Decodable {
    struct Item: Decodable { let from, name, about, at, flag: String; let new: Bool }
    struct Next: Decodable { let name, at, how: String }
    let at: String, unread: [String: Int], whatsapp, urgent, follow: Int, next: Next?, items: [Item]
}

// ---- The key ----
enum Key {
    #if TESTING
    static var value: String? = ProcessInfo.processInfo.environment["BBM_TEST_KEY"]
    #else
    private static let place: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "africa.bbm.widget", kSecAttrAccount as String: "desk"]
    static var value: String? {
        get {
            var out: AnyObject?
            SecItemCopyMatching(place.merging([kSecReturnData as String: true]) { $1 } as CFDictionary, &out)
            return (out as? Data).flatMap { String(data: $0, encoding: .utf8) }
        }
        set {
            SecItemDelete(place as CFDictionary)
            if let newValue { SecItemAdd(place.merging([kSecValueData as String: Data(newValue.utf8)]) { $1 } as CFDictionary, nil) }
        }
    }
    #endif
}

// ---- Reading the desk ----
final class Reader: NSObject, URLSessionTaskDelegate {
    // A redirect would carry the key to another address, so none is followed.
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest) async -> URLRequest? { nil }
}

@MainActor final class Desk: ObservableObject {
    @Published var data: Summary?
    @Published var note = ""
    @Published var site = ""
    @Published var busy = false
    @Published var box = "all" // the list on screen
    @Published var opened: Int? // the message that is unfolded
    @Published var login = SMAppService.mainApp.status == .enabled
    @Published var connected = Key.value != nil
    private let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 15; c.urlCache = nil; c.httpShouldSetCookies = false
        return URLSession(configuration: c, delegate: Reader(), delegateQueue: nil)
    }()

    func refresh() async {
        guard !busy, let key = Key.value else { return }
        busy = true; defer { busy = false }
        let home = { var r = URLRequest(url: SITE); r.httpMethod = "HEAD"; return r }()
        var ask = URLRequest(url: URL(string: "desk/api.php?do=widget", relativeTo: SITE)!)
        ask.setValue(key, forHTTPHeaderField: "X-BBM-Phone")
        async let homeAnswer = try? session.data(for: home)
        do {
            let (body, answer) = try await session.data(for: ask)
            switch (answer as? HTTPURLResponse)?.statusCode {
            case 200: data = try JSONDecoder().decode(Summary.self, from: body); note = ""; opened = nil
            case 401: disconnect("That key does not work. Make a new one on the desk.")
            case 429: note = "Too many tries. Wait 15 minutes."
            default: note = "No answer from the desk"
            }
        } catch let e as URLError where e.code == .notConnectedToInternet { note = "This Mac is offline" } catch { note = "No answer from the desk" }
        let code = (await homeAnswer?.1 as? HTTPURLResponse)?.statusCode
        site = note == "This Mac is offline" ? "" : code == 200 ? "Site is up" : "Site is down"
    }
    func disconnect(_ why: String) { Key.value = nil; data = nil; connected = false; note = why }

    func askForKey() {
        let a = NSAlert(), box = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 300, height: 24))
        a.messageText = "Paste this Mac's key"
        a.informativeText = "On the members' desk open Settings, then Phone widget. Name it My Mac, click Make a key, and copy it."
        a.accessoryView = box; a.addButton(withTitle: "Connect"); a.addButton(withTitle: "Cancel")
        a.window.initialFirstResponder = box
        NSApp.activate()
        guard a.runModal() == .alertFirstButtonReturn else { return }
        let key = box.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
        guard key.wholeMatch(of: #/bbm-[0-9a-f]{48}/#) != nil else { note = "That is not a key from the desk."; return }
        Key.value = key; connected = true; note = ""
        Task { await refresh() }
    }
}

func open(_ tab: String) { NSWorkspace.shared.open(URL(string: "https://bbm.africa/desk/#\(tab)")!) }

/// The desk writes South African time, wherever this Mac is.
func when(_ at: String, now: Date = Date()) -> String {
    let f = DateFormatter(); f.locale = Locale(identifier: "en_ZA"); f.timeZone = TimeZone(secondsFromGMT: 7200); f.dateFormat = "yyyy-MM-dd HH:mm"
    guard let d = f.date(from: at) else { return at }
    var cal = Calendar(identifier: .gregorian); cal.timeZone = f.timeZone
    let days = cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: d)).day!
    f.dateFormat = days == 0 ? "HH:mm" : days > 0 ? "d MMM HH:mm" : "d MMM"
    return days == 1 ? "Tomorrow " + at.suffix(5) : f.string(from: d)
}

// ---- The glass ----
struct Widget: View {
    @ObservedObject var desk: Desk
    private let boxes = [("all", "All", "tray.full.fill"), ("enquiries", "Enquiries", "envelope.fill"), ("bookings", "Bookings", "calendar"), ("claims", "Claims", "doc.text.fill"), ("whatsapp", "WhatsApp", "message.fill")]

    private func count(_ b: String, _ d: Summary) -> Int {
        b == "all" ? ["enquiries", "bookings", "claims"].reduce(d.whatsapp) { $0 + (d.unread[$1] ?? 0) } : b == "whatsapp" ? d.whatsapp : d.unread[b] ?? 0
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Image(systemName: "building.columns.fill").foregroundStyle(GOLD)
                Text("BBM Legal").font(.system(size: 17, weight: .semibold, design: .serif))
                Spacer()
                if !desk.site.isEmpty { Label(desk.site, systemImage: desk.site == "Site is up" ? "checkmark.circle.fill" : "exclamationmark.triangle.fill").font(.system(size: 11)).foregroundStyle(desk.site == "Site is up" ? GREEN : RED) }
                if desk.connected {
                    Button { Task { await desk.refresh() } } label: { Image(systemName: "arrow.clockwise").frame(width: 28, height: 28).contentShape(.rect) }
                        .disabled(desk.busy).opacity(desk.busy ? 0.4 : 1).accessibilityLabel("Refresh").help("Refresh")
                }
            }
            if let d = desk.data { full(d) } else { empty }
            if desk.data != nil, !desk.note.isEmpty { Text("\(desk.note). Last seen \(when(desk.data!.at)).").font(.system(size: 11)).foregroundStyle(RED) }
        }
        .buttonStyle(.plain).foregroundStyle(.white).padding(18)
        .frame(width: 370, height: 540, alignment: .top)
        .background(NAVY.opacity(0.55), in: .rect(cornerRadius: 30)) // keeps the words readable over a bright wallpaper
        .glassEffect(.regular.tint(NAVY.opacity(0.5)), in: .rect(cornerRadius: 30))
        .environment(\.colorScheme, .dark)
        .contextMenu {
            Button("Refresh") { Task { await desk.refresh() } }
            Button("Open the desk") { open("email") }
            Toggle("Open when this Mac starts", isOn: Binding(get: { desk.login }, set: { on in try? on ? SMAppService.mainApp.register() : SMAppService.mainApp.unregister(); desk.login = SMAppService.mainApp.status == .enabled }))
            Divider()
            Button("Paste a new key…") { desk.askForKey() }
            if desk.connected { Button("Forget the key on this Mac") { desk.disconnect("") } }
            Button("Close the widget") { NSApp.terminate(nil) }
        }
    }
    private var empty: some View {
        VStack(spacing: 14) {
            Spacer()
            if desk.connected { Text(desk.note.isEmpty ? "Reading the desk…" : desk.note).foregroundStyle(SOFT) } else {
                Text("Connect this Mac").font(.system(size: 22, design: .serif))
                Text(desk.note.isEmpty ? "Make a key on the members' desk, under Settings, then Phone widget. Then paste it here." : desk.note).font(.system(size: 13)).foregroundStyle(desk.note.isEmpty ? SOFT : RED).multilineTextAlignment(.center)
                Button { open("settings") } label: { pill("Open the desk", false) }
                Button { desk.askForKey() } label: { pill("Paste the key", true) }
            }
            Spacer()
        }.frame(maxWidth: .infinity)
    }
    private func pill(_ t: String, _ main: Bool) -> some View {
        Text(t).font(.system(size: 13, weight: .semibold)).foregroundStyle(main ? NAVY : .white).padding(.horizontal, 18).frame(height: 34).background(main ? GOLD : .white.opacity(0.16), in: .capsule).contentShape(.capsule)
    }
    @ViewBuilder private func full(_ d: Summary) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Text("\(count("all", d))").font(.system(size: 42, design: .serif)).contentTransition(.numericText())
            Text(count("all", d) == 1 ? "new message" : "new messages").foregroundStyle(SOFT)
            Spacer()
            if d.urgent > 0 { Text("\(d.urgent) urgent").font(.system(size: 13, weight: .semibold)).foregroundStyle(RED) }
        }
        HStack(spacing: 8) {
            fact("Next consultation", d.next.map { when($0.at) } ?? "None booked", d.next?.name ?? "", "whatsapp")
            fact("Follow-ups due", d.follow == 0 ? "None" : "\(d.follow)", "Today", "whatsapp")
        }
        HStack(spacing: 6) {
            ForEach(boxes, id: \.0) { id, name, icon in
                Button { withAnimation(.snappy) { desk.box = id; desk.opened = nil } } label: {
                    VStack(spacing: 3) { Image(systemName: icon).font(.system(size: 13)); Text("\(count(id, d))").font(.system(size: 11, weight: .semibold)).monospacedDigit() }
                        .foregroundStyle(desk.box == id ? NAVY : .white).frame(maxWidth: .infinity).frame(height: 44)
                        .background(desk.box == id ? GOLD : .white.opacity(0.12), in: .rect(cornerRadius: 13)).contentShape(.rect)
                }.accessibilityLabel("\(name), \(count(id, d)) new").accessibilityAddTraits(desk.box == id ? .isSelected : []).help(name)
            }
        }
        let shown = Array(d.items.enumerated()).filter { desk.box == "all" || $1.from == desk.box || desk.box == "whatsapp" && $1.from == "website" }
        ScrollView {
            LazyVStack(spacing: 6) {
                if shown.isEmpty { Text("Nothing here").foregroundStyle(SOFT).padding(.top, 50) }
                ForEach(shown, id: \.offset) { n, i in row(n, i) }
            }
        }.scrollIndicators(.never).clipShape(.rect(cornerRadius: 13))
    }
    private func fact(_ title: String, _ value: String, _ more: String, _ tab: String) -> some View {
        Button { open(tab) } label: {
            VStack(alignment: .leading, spacing: 3) { Text(title).font(.system(size: 11)).foregroundStyle(SOFT); Text(value).font(.system(size: 13, weight: .semibold)).lineLimit(1); if !more.isEmpty { Text(verbatim: more).font(.system(size: 12)).foregroundStyle(SOFT).lineLimit(1) } }
                .padding(.horizontal, 12).frame(maxWidth: .infinity, alignment: .leading).frame(height: 66).background(.white.opacity(0.12), in: .rect(cornerRadius: 13)).contentShape(.rect)
        }.help("\(value) \(more)")
    }
    private func row(_ n: Int, _ i: Summary.Item) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { withAnimation(.snappy) { desk.opened = desk.opened == n ? nil : n } } label: {
                HStack(alignment: .top, spacing: 9) {
                    Circle().fill(i.flag == "urgent" ? RED : GOLD).frame(width: 7, height: 7).padding(.top, 5).opacity(i.new ? 1 : 0).accessibilityLabel(i.new ? "New" : "Read")
                    VStack(alignment: .leading, spacing: 2) {
                        HStack { Text(verbatim: i.name.isEmpty ? "No name" : i.name).font(.system(size: 13, weight: i.new ? .semibold : .regular)).lineLimit(1); Spacer(); Text(when(i.at)).font(.system(size: 11)).foregroundStyle(SOFT) }
                        Text(verbatim: i.about.isEmpty ? "No subject" : i.about).font(.system(size: 12)).foregroundStyle(SOFT).lineLimit(desk.opened == n ? nil : 1)
                        if i.flag == "urgent" { Text("Urgent").font(.system(size: 11, weight: .semibold)).foregroundStyle(RED) }
                        if i.flag == "suspect" { Text("Check the sender").font(.system(size: 11, weight: .semibold)).foregroundStyle(RED) }
                    }
                }.contentShape(.rect)
            }
            if desk.opened == n { Button { open(["whatsapp", "website"].contains(i.from) ? "whatsapp" : "email") } label: { pill("Open on the desk", true) }.padding(.leading, 16) }
        }.padding(10).background(.white.opacity(0.09), in: .rect(cornerRadius: 13))
    }
}

// ---- The window: above the desktop icons, below every normal window ----
final class Host: NSHostingView<Widget> { override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true } }
final class Panel: NSPanel { override var canBecomeKey: Bool { true } }

@MainActor final class App: NSObject, NSApplicationDelegate {
    let desk = Desk()
    var panel: Panel!
    func applicationDidFinishLaunching(_ n: Notification) {
        let edit = NSMenu(title: "Edit"), item = NSMenuItem(), bar = NSMenu() // without this menu Cmd-V does nothing in the key box
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        bar.addItem(NSMenuItem()); item.submenu = edit; bar.addItem(item); NSApp.mainMenu = bar

        panel = Panel(contentRect: NSRect(x: 0, y: 0, width: 370, height: 540), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.title = "BBM Legal"
        panel.isOpaque = false; panel.backgroundColor = .clear; panel.hasShadow = false
        panel.hidesOnDeactivate = false; panel.isMovableByWindowBackground = true; panel.becomesKeyOnlyIfNeeded = true
        panel.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) + 1)
        panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
        panel.contentView = Host(rootView: Widget(desk: desk))
        if !panel.setFrameUsingName("widget"), let s = NSScreen.main?.visibleFrame { panel.setFrameOrigin(NSPoint(x: s.maxX - 394, y: s.maxY - 564)) }
        panel.setFrameAutosaveName("widget")
        panel.orderFrontRegardless()

        Task { await desk.refresh() }
        Timer.scheduledTimer(withTimeInterval: 600, repeats: true) { [desk] _ in Task { await desk.refresh() } }.tolerance = 60
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { [desk] _ in Task { try? await Task.sleep(for: .seconds(5)); await desk.refresh() } }
    }
}
let delegate = MainActor.assumeIsolated { App() }
NSApplication.shared.delegate = delegate
#if TESTING
NSApp.setActivationPolicy(.regular) // so that screen tools can find it
#else
NSApp.setActivationPolicy(.accessory)
#endif
NSApp.run()
