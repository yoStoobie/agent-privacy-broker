#define UNICODE
#define _UNICODE
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <wtsapi32.h>
#include <dpapi.h>
#include <sddl.h>
#include <aclapi.h>
#include <userenv.h>
#include <objbase.h>
#include <stdio.h>

#pragma comment(lib, "advapi32.lib")
#pragma comment(lib, "crypt32.lib")
#pragma comment(lib, "user32.lib")
#pragma comment(lib, "wtsapi32.lib")
#pragma comment(lib, "userenv.lib")
#pragma comment(lib, "ole32.lib")

static void (*invalidate)(void);
static DWORD session;
static HANDLE ready, watcher;
static HWND window;
static volatile LONG live, stopping;
static HANDLE file = INVALID_HANDLE_VALUE;
static WCHAR path[MAX_PATH], profile[MAX_PATH];
static BYTE user[SECURITY_MAX_SID_SIZE];

static BOOL active(void) {
    LPWSTR info = NULL;
    DWORD size = 0;
    if (!InterlockedCompareExchange(&live, 0, 0) ||
        !WTSQuerySessionInformationW(WTS_CURRENT_SERVER_HANDLE, session, WTSSessionInfoEx, &info, &size)) return FALSE;
    WTSINFOEXW *state = (WTSINFOEXW *)info;
    BOOL ok = size >= sizeof(*state) && state->Level == 1 &&
        state->Data.WTSInfoExLevel1.SessionId == session &&
        state->Data.WTSInfoExLevel1.SessionState == WTSActive &&
        state->Data.WTSInfoExLevel1.SessionFlags == WTS_SESSIONSTATE_UNLOCK;
    WTSFreeMemory(info);
    return ok;
}

static LRESULT CALLBACK notify(HWND hwnd, UINT msg, WPARAM code, LPARAM id) {
    if (msg == WM_WTSSESSION_CHANGE && (DWORD)id == session) {
        if (code == WTS_SESSION_LOCK || code == WTS_SESSION_LOGOFF ||
            code == WTS_CONSOLE_DISCONNECT || code == WTS_REMOTE_DISCONNECT) invalidate();
        return 0;
    }
    if (msg == WM_POWERBROADCAST && code == PBT_APMSUSPEND) {
        invalidate();
        return TRUE;
    }
    if (msg == WM_QUERYENDSESSION || msg == WM_ENDSESSION) invalidate();
    if (msg == WM_CLOSE) {
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(hwnd, msg, code, id);
}

static DWORD WINAPI listen_events(void *unused) {
    (void)unused;
    WNDCLASSW type = {0};
    type.hInstance = GetModuleHandleW(NULL);
    type.lpszClassName = L"ApbSyntheticSession";
    type.lpfnWndProc = notify;
    if (RegisterClassW(&type))
        window = CreateWindowW(type.lpszClassName, L"", 0, 0, 0, 0, 0, NULL, NULL, type.hInstance, NULL);
    BOOL registered = window && WTSRegisterSessionNotification(window, NOTIFY_FOR_THIS_SESSION);
    if (registered) InterlockedExchange(&live, 1);
    SetEvent(ready);
    if (registered) {
        MSG msg;
        while (!InterlockedCompareExchange(&stopping, 0, 0) &&
               GetMessageW(&msg, NULL, 0, 0) > 0) DispatchMessageW(&msg);
        InterlockedExchange(&live, 0);
        invalidate();
        WTSUnRegisterSessionNotification(window);
    }
    if (window) DestroyWindow(window);
    return 0;
}

int apb_start(void (*lock)(void)) {
    HANDLE token = NULL;
    DWORD len = 0;
    DWORD tokenSession = 0;
    BYTE data[sizeof(TOKEN_USER) + SECURITY_MAX_SID_SIZE];
    DWORD capacity = MAX_PATH;
    invalidate = lock;
    if (!ProcessIdToSessionId(GetCurrentProcessId(), &session)) return -1;
    if (!session) {
        puts("Windows WTS unavailable in session zero");
        return 0;
    }
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &token)) return -1;
    BOOL ok = GetUserProfileDirectoryW(token, profile, &capacity) &&
        GetFileAttributesW(profile) != INVALID_FILE_ATTRIBUTES &&
        !(GetFileAttributesW(profile) & FILE_ATTRIBUTE_REPARSE_POINT) &&
        GetTokenInformation(token, TokenSessionId, &tokenSession, sizeof(tokenSession), &len) &&
        session == tokenSession && GetTokenInformation(token, TokenUser, data, sizeof(data), &len) &&
        CopySid(sizeof(user), user, ((TOKEN_USER *)data)->User.Sid);
    CloseHandle(token);
    if (!ok) return -1;
    ready = CreateEventW(NULL, TRUE, FALSE, NULL);
    if (!ready) return -1;
    watcher = CreateThread(NULL, 0, listen_events, NULL, 0, NULL);
    if (!watcher || WaitForSingleObject(ready, 10000) != WAIT_OBJECT_0) return -1;
    DWORD pid = 0;
    if (!InterlockedCompareExchange(&live, 0, 0) ||
        !GetWindowThreadProcessId(window, &pid) || pid != GetCurrentProcessId()) return -1;
    if (!active()) {
        InterlockedExchange(&live, 0);
        puts("Windows WTS unavailable without verified active unlocked session");
        return 0;
    }
    puts("Windows WTS registered, active token session and observer verified");
    return 1;
}

static BOOL private_file(void) {
    PSID owner = NULL;
    PACL acl = NULL;
    PSECURITY_DESCRIPTOR sd = NULL;
    ACCESS_ALLOWED_ACE *ace = NULL;
    SECURITY_DESCRIPTOR_CONTROL control;
    DWORD revision;
    if (GetSecurityInfo(file, SE_FILE_OBJECT, OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION,
                        &owner, NULL, &acl, NULL, &sd) != ERROR_SUCCESS) return FALSE;
    BOOL ok = owner && EqualSid(owner, user) && acl && acl->AceCount == 1 &&
        GetSecurityDescriptorControl(sd, &control, &revision) && (control & SE_DACL_PROTECTED) &&
        GetAce(acl, 0, (void **)&ace) && ace->Header.AceType == ACCESS_ALLOWED_ACE_TYPE &&
        EqualSid(&ace->SidStart, user);
    LocalFree(sd);
    return ok;
}

int apb_put(const BYTE *data, size_t len) {
    if (!active() || file != INVALID_HANDLE_VALUE || len != 169) return 0;
    WCHAR name[40], sddl[512];
    GUID guid;
    LPWSTR sid = NULL;
    if (CoCreateGuid(&guid) != S_OK ||
        !StringFromGUID2(&guid, name, 40) ||
        swprintf_s(path, MAX_PATH, L"%ls\\apb-%ls.tmp", profile, name) < 0 ||
        !ConvertSidToStringSidW(user, &sid)) return 0;
    int n = swprintf_s(sddl, 512, L"O:%lsD:P(A;;FA;;;%ls)", sid, sid);
    LocalFree(sid);
    PSECURITY_DESCRIPTOR sd = NULL;
    if (n < 0 || !ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl, SDDL_REVISION_1, &sd, NULL)) return 0;
    SECURITY_ATTRIBUTES sa = {sizeof(sa), sd, FALSE};
    file = CreateFileW(path, GENERIC_READ | GENERIC_WRITE | DELETE, 0, &sa, CREATE_NEW,
                       FILE_FLAG_DELETE_ON_CLOSE | FILE_FLAG_OPEN_REPARSE_POINT, NULL);
    LocalFree(sd);
    if (file == INVALID_HANDLE_VALUE) return 0;
    DATA_BLOB input = {(DWORD)len, (BYTE *)data}, output = {0};
    DWORD written = 0;
    BOOL ok = private_file() &&
        CryptProtectData(&input, NULL, NULL, NULL, NULL, CRYPTPROTECT_UI_FORBIDDEN, &output) &&
        active() && WriteFile(file, output.pbData, output.cbData, &written, NULL) &&
        written == output.cbData && FlushFileBuffers(file);
    LocalFree(output.pbData);
    if (!ok && CloseHandle(file)) file = INVALID_HANDLE_VALUE;
    return ok;
}

int apb_get(BYTE *data, size_t len) {
    if (len != 169 || file == INVALID_HANDLE_VALUE || !active() || !private_file()) return 0;
    BYTE bytes[4096];
    LARGE_INTEGER zero = {0}, size;
    DWORD used = 0;
    if (!GetFileSizeEx(file, &size) || size.QuadPart <= 0 || size.QuadPart > sizeof(bytes) ||
        !SetFilePointerEx(file, zero, NULL, FILE_BEGIN) ||
        !ReadFile(file, bytes, sizeof(bytes), &used, NULL) || used != size.QuadPart) return 0;
    DATA_BLOB input = {used, bytes}, output = {0};
    if (!CryptUnprotectData(&input, NULL, NULL, NULL, NULL, CRYPTPROTECT_UI_FORBIDDEN, &output)) return 0;
    BOOL ok = output.cbData == len && active();
    if (ok) CopyMemory(data, output.pbData, len);
    SecureZeroMemory(output.pbData, output.cbData);
    LocalFree(output.pbData);
    return ok;
}

int apb_signal(void) {
    if (!active()) return 0;
    DWORD_PTR result;
    return SendMessageTimeoutW(window, WM_WTSSESSION_CHANGE, WTS_SESSION_LOCK, session,
                               SMTO_ABORTIFHUNG, 5000, &result) != 0;
}

int apb_remove(void) {
    if (file == INVALID_HANDLE_VALUE || !CloseHandle(file)) return 0;
    file = INVALID_HANDLE_VALUE;
    return GetFileAttributesW(path) == INVALID_FILE_ATTRIBUTES && GetLastError() == ERROR_FILE_NOT_FOUND;
}

void apb_stop(void) {
    apb_remove();
    if (watcher) {
        InterlockedExchange(&stopping, 1);
        if (WaitForSingleObject(ready, 0) == WAIT_OBJECT_0 && window) PostMessageW(window, WM_CLOSE, 0, 0);
        if (WaitForSingleObject(watcher, 10000) != WAIT_OBJECT_0) return;
        CloseHandle(watcher);
    }
    if (ready) CloseHandle(ready);
}
