import os
import sys

from gi.repository import Gio, GLib

if os.getuid() == 0 or not os.environ.get('DBUS_SESSION_BUS_ADDRESS', '').startswith('unix:'):
    sys.exit('Expected isolated session bus')
with open('/proc/self/net/dev', encoding='ascii') as interfaces:
    if [row.split(':')[0].strip() for row in interfaces.readlines()[2:]] != ['lo']:
        sys.exit('Expected loopback-only namespace')

bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)


def present(name):
    return bus.call_sync(
        'org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus',
        'NameHasOwner', GLib.Variant('(s)', (name,)), GLib.VariantType.new('(b)'),
        Gio.DBusCallFlags.NO_AUTO_START, 2000, None
    ).unpack()[0]


def revoke(connection, sender, path, interface, signal, args, state):
    if signal == 'NameOwnerChanged' and args.unpack()[0] == 'org.freedesktop.secrets':
        state.clear()


state = ['synthetic']
watch = bus.signal_subscribe(
    'org.freedesktop.DBus', 'org.freedesktop.DBus', 'NameOwnerChanged',
    '/org/freedesktop/DBus', 'org.freedesktop.secrets', Gio.DBusSignalFlags.NONE, revoke, state
)
try:
    if present('org.freedesktop.secrets') or present('org.freedesktop.ScreenSaver'):
        sys.exit('Unexpected service on isolated bus')
    revoke(bus, None, None, None, 'NameOwnerChanged',
           GLib.Variant('(sss)', ('org.freedesktop.secrets', ':1.1', '')), state)
    if not watch or state:
        sys.exit('Missing owner loss handling')
    print('Ubuntu unavailable: isolated bus has no Secret Service or desktop lock provider; owner loss injected only')
finally:
    bus.signal_unsubscribe(watch)
