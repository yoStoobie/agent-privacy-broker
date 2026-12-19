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


def revoke(connection, sender, path, interface, signal, args, expected):
    if signal == 'NameOwnerChanged' and args.unpack() == (expected, expected, ''):
        lost.add(expected)
        loop.quit()


peer = Gio.DBusConnection.new_for_address_sync(
    os.environ['DBUS_SESSION_BUS_ADDRESS'],
    Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION,
    None, None
)
name = peer.get_unique_name()
loop = GLib.MainLoop()
lost = set()
watch = bus.signal_subscribe(
    'org.freedesktop.DBus', 'org.freedesktop.DBus', 'NameOwnerChanged',
    '/org/freedesktop/DBus', name, Gio.DBusSignalFlags.NONE, revoke, name
)
try:
    if present('org.freedesktop.secrets') or present('org.freedesktop.ScreenSaver'):
        sys.exit('Unexpected service on isolated bus')
    if not watch or not present(name):
        sys.exit('Missing private peer')
    peer.close_sync(None)
    GLib.timeout_add(3000, loop.quit)
    loop.run()
    if name not in lost or present(name):
        sys.exit('Missing owner loss handling')
    print('Ubuntu unavailable: no Secret Service or desktop lock provider; private bus peer loss observed')
finally:
    bus.signal_unsubscribe(watch)
