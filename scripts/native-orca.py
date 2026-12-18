import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import pyatspi
from gi.repository import GLib

interfaces = Path('/proc/self/net/dev').read_text().splitlines()[2:]
if (os.getuid() == 0 or [line.split(':')[0].strip() for line in interfaces] != ['lo'] or
        not os.environ['DISPLAY'].startswith(':') or
        Path.home().parent != Path(os.environ['XDG_RUNTIME_DIR'])):
    sys.exit('Accessibility probe requires the private X11 smoke session')


def wait_for(check, label, seconds=6):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if reader.poll() is not None:
            sys.exit('Orca exited before completing the check')
        context = GLib.MainContext.default()
        while context.pending():
            context.iteration(False)
        result = check()
        if result:
            return result
        time.sleep(0.15)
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
        for item in elements(pyatspi.Registry.getDesktop(0)):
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


def speech():
    if not log.exists():
        return ''
    return '\n'.join(re.findall(r'SPEECH OUTPUT: ([^\n]+)', log.read_text(errors='replace')))


def stop(process):
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


quiet = dict(stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
with tempfile.TemporaryDirectory(dir='/dev/shm') as folder:
    log = Path(folder) / 'speech.log'
    reader = subprocess.Popen(['orca', '--debug', '--debug-file=' + str(log), '--enable=speech'], **quiet)
    try:
        wait_for(lambda: log.exists() and log.stat().st_size > 0, 'reader startup', 12)
        app = subprocess.Popen(['target/debug/apb-desktop'], **quiet)
        try:
            window = wait_for(find_window, 'preview window', 12)
            xdo('windowfocus', window)
            wait_for(lambda: accessible(pyatspi.ROLE_PUSH_BUTTON, 'Overview'), 'AT-SPI navigation', 15)
            print('X11 HighContrast preview exposed navigation to AT-SPI', flush=True)
            for name in ['Overview', 'Setup', 'Vault', 'Clients', 'Audit', 'Policy', 'Settings']:
                offset = len(speech())
                key('Tab')
                wait_for(lambda: accessible(pyatspi.ROLE_PUSH_BUTTON, name, True), 'Tab to ' + name)
            wait_for(lambda: 'Settings' in speech()[offset:], 'Orca Settings announcement')
            print('Orca announced Settings after Tab', flush=True)
            key('Return')
            wait_for(lambda: accessible(pyatspi.ROLE_HEADING, 'Settings'), 'Settings heading')
            for name in ['Settings', 'Policy']:
                offset = len(speech())
                key('shift+Tab')
                wait_for(lambda: accessible(pyatspi.ROLE_PUSH_BUTTON, name, True), 'reverse Tab to ' + name)
            wait_for(lambda: 'Policy' in speech()[offset:], 'Orca Policy announcement')
            key('space')
            wait_for(lambda: accessible(pyatspi.ROLE_HEADING, 'Policy'), 'Policy heading')
            print('X11 keyboard passed: seven buttons, Enter, Shift+Tab, Space and AT-SPI headings')
            print('Orca generated speech for Settings and Policy')
        finally:
            stop(app)
    finally:
        stop(reader)
