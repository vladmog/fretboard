import AppKit

// Overlay the controls so revealing them never resizes the current exercise.
final class AudioDrawer: NSView {
    private let content: NSView
    private let drawer: NSView
    private var timer: Timer?
    private var outsideSince: Date?
    private let drawerWidth: CGFloat = 370

    init(content: NSView, drawer: NSView) {
        self.content=content; self.drawer=drawer
        super.init(frame:.zero)
        addSubview(content); addSubview(drawer)
        drawer.isHidden=true
        drawer.wantsLayer=true
        drawer.layer?.backgroundColor=NSColor.windowBackgroundColor.cgColor
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }
    override func layout() {
        super.layout()
        content.frame=bounds
        drawer.frame=NSRect(x:max(0,bounds.width-drawerWidth),y:0,width:drawerWidth,height:bounds.height)
    }
    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        timer?.invalidate(); timer=nil
        guard window != nil else { return }
        // Default run-loop mode pauses while popup menus track the pointer.
        timer=Timer.scheduledTimer(withTimeInterval:0.08,repeats:true) { [weak self] _ in self?.updateHover() }
    }
    deinit { timer?.invalidate() }
    private func updateHover() {
        guard let window else { return }
        let point=convert(window.convertPoint(fromScreen:NSEvent.mouseLocation),from:nil)
        let inside=window.isKeyWindow && bounds.contains(point)
        if drawer.isHidden {
            if inside && point.x >= bounds.maxX-8 {
                drawer.isHidden=false; outsideSince=nil
            }
        } else if inside && drawer.frame.contains(point) {
            outsideSince=nil
        } else if NSEvent.pressedMouseButtons == 0 {
            if let outsideSince {
                if Date().timeIntervalSince(outsideSince)>0.35 {
                    if let responder=window.firstResponder as? NSView, responder.isDescendant(of:drawer) { window.makeFirstResponder(content) }
                    drawer.isHidden=true; self.outsideSince=nil
                }
            } else { outsideSince=Date() }
        }
    }
}
