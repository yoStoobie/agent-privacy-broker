#import <AppKit/AppKit.h>
#import <Security/Security.h>
#import <LocalAuthentication/LocalAuthentication.h>

int main(void) {
    @autoreleasepool {
        NSDictionary *env = NSProcessInfo.processInfo.environment;
        if (![env[@"GITHUB_ACTIONS"] isEqual:@"true"] ||
            ![env[@"RUNNER_ENVIRONMENT"] isEqual:@"github-hosted"]) return 1;
        NSNotificationCenter *center = NSWorkspace.sharedWorkspace.notificationCenter;
        __block BOOL revoked = NO;
        void (^revoke)(NSNotification *) = ^(NSNotification *event) {
            if ([event.name isEqual:NSWorkspaceSessionDidResignActiveNotification] ||
                [event.name isEqual:NSWorkspaceWillSleepNotification]) revoked = YES;
        };
        for (NSString *name in @[NSWorkspaceSessionDidResignActiveNotification, NSWorkspaceWillSleepNotification]) {
            id token = [center addObserverForName:name object:nil queue:nil usingBlock:revoke];
            if (!token) return 1;
            revoked = NO;
            revoke([NSNotification notificationWithName:name object:nil]);
            [center removeObserver:token];
            if (!revoked) return 1;
        }
        SecTaskRef task = SecTaskCreateFromSelf(NULL);
        if (!task) return 1;
        CFTypeRef groups = SecTaskCopyValueForEntitlement(task, CFSTR("keychain-access-groups"), NULL);
        CFRelease(task);
        if (groups) {
            CFRelease(groups);
            return 1;
        }
        LAContext *context = [LAContext new];
        context.interactionNotAllowed = YES;
        NSDictionary *query = @{
            (__bridge id)kSecClass: (__bridge id)kSecClassGenericPassword,
            (__bridge id)kSecAttrService: NSUUID.UUID.UUIDString,
            (__bridge id)kSecAttrAccount: NSUUID.UUID.UUIDString,
            (__bridge id)kSecUseDataProtectionKeychain: @YES,
            (__bridge id)kSecAttrSynchronizable: @NO,
            (__bridge id)kSecUseAuthenticationContext: context,
        };
        OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, NULL);
        switch (status) {
            case errSecMissingEntitlement:
            case errSecInteractionNotAllowed:
            case errSecAuthFailed:
                puts("macOS data protection Keychain lookup denied");
                break;
            case errSecNotAvailable:
            case errSecNoSuchKeychain:
                puts("macOS data protection Keychain unavailable");
                break;
            case errSecItemNotFound:
                puts("macOS synthetic item absent");
                break;
            default: return 1;
        }
        puts("macOS unavailable: no private group or verified screen lock; sleep and deactivation handlers injected only");
        return 0;
    }
}
