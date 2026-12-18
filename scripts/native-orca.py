import os
import pty
import subprocess
import sys
import threading
import time
from pathlib import Path

import pyatspi
from gi.repository import Gio, GLib

interfaces = Path('/proc/self/net/dev').read_text().splitlines()[2:]
if (os.getuid() == 0 or [line.split(':')[0].strip() for line in interfaces] != ['lo'] or
        not os.environ['DISPLAY'].startswith(':') or
        os.environ.get('GSETTINGS_BACKEND') != 'memory' or
        Path.home().parent != Path(os.environ['XDG_RUNTIME_DIR'])):
    sys.exit('Accessibility probe requires the private X11 smoke session')


def wait_for(check, label, seconds=6):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if reader and reader.poll() is not None:
            sys.exit('Orca exited before completing the check')
        context = GLib.MainContext.default()
        while context.pending():
            context.iteration(False)
        result = check()
        if result:
            return result
        time.sleep(0.15)
    print(f'Accessibility state: reader ready={ready.is_set()}, speech={speaking.is_set()}', flush=True)
    sys.exit('Accessibility check timed out at ' + label)


def xdo(*args):
    result = subprocess.run(['xdotool', *args], capture_output=True, text=True, timeout=4)
    return result.stdout.strip() if result.returncode == 0 else ''


def find_window():
    for wid in xdo('search', '--onlyvisible', '--pid', str(app.pid)).splitlines():
        if (xdo('getwindowpid', wid) == str(app.pid) and
                xdo('getwindowname', wid) == sys.argv[1]):
            return wid


def elements(node, depth=0):
    if depth > 20:
        return
    yield node
    for child in node:
        if child is not None:
            yield from elements(child, depth + 1)


def accessible(role, name, focused=False):
    try:
        for item in elements(desktop):
            if item.getRole() != role or (focused and not item.getState().contains(pyatspi.STATE_FOCUSED)):
                continue
            if item.name == name or (role == pyatspi.ROLE_HEADING and item.queryText().getText(0, -1) == name):
                return True
        return False
    except (RuntimeError, LookupError, GLib.Error, NotImplementedError):
        return False


def key(value):
    if app.poll() is not None or xdo('getwindowfocus') != window or xdo('getwindowpid', window) != str(app.pid):
        sys.exit('Preview lost X11 focus')
    subprocess.run(['xdotool', 'key', value], check=True, timeout=3)


def monitor():
    with os.fdopen(master, errors='replace') as stream:
        try:
            for line in stream:
                if 'ORCA: Starting Atspi main event loop' in line:
                    ready.set()
                if 'SPEECH OUTPUT:' in line:
                    speaking.set()
                    for name, event in announcements.items():
                        if name in line.partition('SPEECH OUTPUT:')[2]:
                            event.set()
        except OSError:
            return


def stop(process):
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


quiet = dict(stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
ready = threading.Event()
speaking = threading.Event()
announcements = {name: threading.Event() for name in ['Settings', 'Policy']}
reader = None
bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
bus.call_sync('org.a11y.Bus', '/org/a11y/bus', 'org.freedesktop.DBus.Properties', 'Set',
              GLib.Variant('(ssv)', ('org.a11y.Status', 'IsEnabled', GLib.Variant('b', True))),
              None, Gio.DBusCallFlags.NONE, 5000, None)
desktop = pyatspi.Registry.getDesktop(0)
app = subprocess.Popen(['target/debug/apb-desktop'], **quiet)
try:
    window = wait_for(find_window, 'preview window', 12)
    xdo('windowfocus', window)
    wait_for(lambda: accessible(pyatspi.ROLE_PUSH_BUTTON, 'Overview'), 'AT-SPI navigation', 15)
    print('X11 HighContrast preview exposed navigation to AT-SPI', flush=True)
    for name in ['Overview', 'Setup', 'Vault', 'Clients', 'Audit', 'Policy', 'Settings']:
        key('Tab')
        wait_for(lambda: accessible(pyatspi.ROLE_PUSH_BUTTON, name, True), 'Tab to ' + name)
    print('X11 seven-button Tab order passed', flush=True)
    key('Return')
    wait_for(lambda: accessible(pyatspi.ROLE_HEADING, 'Settings'), 'Settings heading')
    for name in ['Settings', 'Policy']:
        key('shift+Tab')
        wait_for(lambda: accessible(pyatspi.ROLE_PUSH_BUTTON, name, True), 'reverse Tab to ' + name)
    key('space')
    wait_for(lambda: accessible(pyatspi.ROLE_HEADING, 'Policy'), 'Policy heading')
    print('X11 keyboard passed: seven buttons, Enter, Shift+Tab, Space and AT-SPI headings', flush=True)

    config = Path.home() / '.config' / 'speech-dispatcher'
    config.mkdir(parents=True, exist_ok=True)
    with (config / 'speechd.conf').open('x') as settings:
        settings.write('AudioOutputMethod "alsa"\nAudioALSADevice "null"\n')
    master, slave = pty.openpty()
    reader = subprocess.Popen(['orca', '--debug', '--debug-file=' + os.ttyname(slave), '--enable=speech'], **quiet)
    threading.Thread(target=monitor, daemon=True).start()
    try:
        wait_for(ready.is_set, 'reader event loop', 30)
        print('Orca event loop ready', flush=True)
        for name in ['Settings', 'Policy']:
            announcements[name].clear()
            key('shift+Tab')
            wait_for(announcements[name].is_set, 'Orca ' + name + ' announcement', 15)
            print('Orca announced ' + name + ' on reverse Tab', flush=True)
        print('Orca generated speech for Settings and Policy')
    finally:
        stop(reader)
        os.close(slave)
finally:
    stop(app)
