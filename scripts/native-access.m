#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>

static WKWebView *findWebView(NSView *view) {
    if ([view isKindOfClass:WKWebView.class]) return (WKWebView *)view;
    for (NSView *child in view.subviews) {
        WKWebView *found = findWebView(child);
        if (found) return found;
    }
    return nil;
}

static void sendKey(NSWindow *window, NSString *key, unsigned short code, NSEventModifierFlags flags) {
    for (NSNumber *kind in @[@(NSEventTypeKeyDown), @(NSEventTypeKeyUp)]) {
        NSEvent *event = [NSEvent keyEventWithType:kind.unsignedIntegerValue
            location:NSZeroPoint modifierFlags:flags timestamp:NSProcessInfo.processInfo.systemUptime
            windowNumber:window.windowNumber context:nil characters:key charactersIgnoringModifiers:key
            isARepeat:NO keyCode:code];
        [window sendEvent:event];
    }
}

static void step(int index, int retries) {
    if (!retries) {
        fprintf(stderr, "macOS keyboard failed at step %d\n", index);
        exit(1);
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 100 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
        NSWindow *window = NSApp.keyWindow;
        if (!window && index == 0) {
            for (NSWindow *candidate in NSApp.windows) {
                if (candidate.visible && findWebView(candidate.contentView)) {
                    [NSApp activateIgnoringOtherApps:YES];
                    [candidate makeKeyAndOrderFront:nil];
                    break;
                }
            }
        }
        WKWebView *web = findWebView(window.contentView);
        if (!web || web.loading) {
            step(index, retries - 1);
            return;
        }
        NSArray *expected = @[@"ready", @"BUTTON:Overview", @"BUTTON:Setup", @"BUTTON:Vault",
            @"BUTTON:Clients", @"BUTTON:Audit", @"BUTTON:Policy", @"BUTTON:Settings",
            @"H1:Settings", @"BUTTON:Settings", @"BUTTON:Policy", @"H1:Policy"];
        NSString *probe = index == 0 ? @"document.querySelectorAll('nav button').length === 7 ? 'ready' : ''"
            : @"document.activeElement.tagName + ':' + document.activeElement.textContent.trim()";
        [web evaluateJavaScript:probe completionHandler:^(id result, NSError *error) {
            if (error || ![expected[index] isEqual:result]) {
                step(index, retries - 1);
                return;
            }
            if (index == 0) {
                web.configuration.preferences.tabFocusesLinks = YES;
                [window makeFirstResponder:web];
            }
            if (index == 11) {
                puts("macOS AppKit keyboard passed: seven buttons, Enter, Shift+Tab and Space, heading focus");
                exit(0);
            }
            if (index == 7) sendKey(window, @"\r", 36, 0);
            else if (index == 10) sendKey(window, @" ", 49, 0);
            else if (index == 8 || index == 9) sendKey(window, @"\x19", 48, NSEventModifierFlagShift);
            else sendKey(window, @"\t", 48, 0);
            step(index + 1, 50);
        }];
    });
}

__attribute__((constructor)) static void startKeyboardCheck(void) {
    step(0, 150);
}
