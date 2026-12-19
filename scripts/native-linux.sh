set -euo pipefail
umask 077
[[ $(id -u) != 0 && -O "$XDG_RUNTIME_DIR" && $(stat -c %a "$XDG_RUNTIME_DIR") == 700 ]]
[[ $DBUS_SESSION_BUS_ADDRESS == unix:* ]]
[[ $(awk -F: 'NR>2 {print $1}' /proc/self/net/dev | xargs) == lo ]]
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY
export LIBGL_ALWAYS_SOFTWARE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1 GSETTINGS_BACKEND=memory

probe() {
  local mode=$1
  shift
  "$@" python3 -I - "$mode" "$title" <<'PY'
import os, re, signal, subprocess, sys, tempfile, threading, time

mode, title = sys.argv[1:]


def children():
    out = {}
    for name in os.listdir('/proc'):
        if not name.isdigit():
            continue
        try:
            with open('/proc/%s/stat' % name, 'rb') as f:
                data = f.read().decode('latin-1')
        except OSError:
            continue
        head, _, tail = data.rpartition(')')
        out.setdefault(int(tail.split()[1]), []).append((int(name), head.partition('(')[2]))
    return out


def descendants(root):
    kids = children()
    found, stack = [], [root]
    while stack:
        for pid, comm in kids.get(stack.pop(), []):
            found.append((pid, comm))
            stack.append(pid)
    return found


def is_web_process(pid, comm):
    if comm.startswith('WebKitWebProces'):
        return True
    try:
        return os.path.basename(os.readlink('/proc/%d/exe' % pid)) == 'WebKitWebProcess'
    except OSError:
        return False


def x11_window(pid, env):
    def run(*cmd):
        r = subprocess.run(cmd, env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=5)
        return r.stdout if r.returncode == 0 else ''

    for wid in run('xdotool', 'search', '--onlyvisible', '--pid', str(pid)).split():
        if run('xdotool', 'getwindowpid', wid).strip() != str(pid):
            continue
        if run('xdotool', 'getwindowname', wid).rstrip('\n') != title:
            continue
        info = run('xwininfo', '-id', wid)
        width = re.search(r'Width: (\d+)', info)
        height = re.search(r'Height: (\d+)', info)
        if 'Map State: IsViewable' in info and width and height and int(width.group(1)) >= 400 and int(height.group(1)) >= 300:
            return True
    return False


class Wayland:
    def __init__(self):
        self.xdg_surface = {}
        self.toplevel = {}
        self.title = {}
        self.acked = set()
        self.attached = set()
        self.mapped = set()

    def feed(self, line):
        line = line.replace('#', '@')
        m = re.search(r'-> xdg_wm_base@\d+\.get_xdg_surface\(new id xdg_surface@(\d+), wl_surface@(\d+)\)', line)
        if m:
            self.xdg_surface[m.group(1)] = m.group(2)
            return
        m = re.search(r'-> xdg_surface@(\d+)\.get_toplevel\(new id xdg_toplevel@(\d+)\)', line)
        if m:
            self.toplevel[m.group(2)] = m.group(1)
            return
        m = re.search(r'-> xdg_toplevel@(\d+)\.set_title\("(.*)"\)\s*$', line)
        if m:
            self.title[m.group(1)] = m.group(2) == title
            return
        m = re.search(r'-> xdg_surface@(\d+)\.ack_configure\(', line)
        if m:
            if m.group(1) in self.xdg_surface:
                self.acked.add(self.xdg_surface[m.group(1)])
            return
        m = re.search(r'-> wl_surface@(\d+)\.attach\(wl_buffer@', line)
        if m:
            if m.group(1) in self.acked:
                self.attached.add(m.group(1))
            return
        m = re.search(r'-> wl_surface@(\d+)\.commit\(\)', line)
        if m and m.group(1) in self.attached:
            self.mapped.add(m.group(1))

    def ok(self):
        return any(
            self.title.get(t) and self.xdg_surface.get(x) in self.mapped
            for t, x in list(self.toplevel.items())
        )


def observe(proc, env):
    wl = Wayland()
    if mode == 'wayland':
        def pump():
            for raw in proc.stderr:
                wl.feed(raw.decode('utf-8', 'replace'))

        threading.Thread(target=pump, daemon=True).start()

    end = time.monotonic() + 25
    stable = 0
    while time.monotonic() < end:
        if proc.poll() is not None:
            sys.exit(f'{mode} preview exited early')
        web = any(is_web_process(p, c) for p, c in descendants(proc.pid))
        window = wl.ok() if mode == 'wayland' else x11_window(proc.pid, env)
        stable = stable + 1 if window and web else 0
        if stable == 8:
            print(f'{mode} passed with a mapped preview window and WebKit web process')
            return
        time.sleep(0.25)
    sys.exit(f'{mode} timed out (mapped={window}, webkit={web}, configured={bool(wl.acked)}, attached={bool(wl.attached)})')


with tempfile.TemporaryDirectory(dir=os.environ['XDG_RUNTIME_DIR']) as home:
    env = dict(os.environ, HOME=home, GDK_BACKEND=mode, XDG_SESSION_TYPE=mode)
    if mode == 'wayland':
        env['WAYLAND_DEBUG'] = 'client'
    proc = subprocess.Popen(
        ['target/debug/apb-desktop'], env=env, start_new_session=True,
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE if mode == 'wayland' else subprocess.DEVNULL,
    )
    try:
        observe(proc, env)
    finally:
        if proc.poll() is None:
            os.killpg(proc.pid, signal.SIGTERM)
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGKILL)
                proc.wait()
PY
}

title=$1
status=0
xvfb-run -a -s '-screen 0 1280x800x24 -nolisten tcp' /usr/bin/python3 -I scripts/native-owner-linux.py || status=1
probe x11 xvfb-run -a -s '-screen 0 1280x800x24 -nolisten tcp' || status=1

access_home=$(mktemp -d "$XDG_RUNTIME_DIR/access.XXXXXXXX")
HOME="$access_home" GDK_BACKEND=x11 XDG_SESSION_TYPE=x11 GTK_THEME=HighContrast \
  xvfb-run -a -s '-screen 0 1280x800x24 -nolisten tcp' dbus-run-session -- \
  /usr/bin/python3 -I scripts/native-orca.py "$title" || status=1

export WAYLAND_DISPLAY="apb-wl-$$"
weston --backend=headless --renderer=pixman --socket="$WAYLAND_DISPLAY" --no-config --idle-time=0 \
  --width=1280 --height=800 >/dev/null 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true' EXIT
for _ in {1..100}; do
  if ! kill -0 "$server" 2>/dev/null; then echo 'Weston failed to start' >&2; exit 1; fi
  [[ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]] && break
  sleep 0.1
done
[[ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]]
/usr/bin/python3 -I scripts/native-owner-linux.py || status=1
probe wayland || status=1
exit "$status"
