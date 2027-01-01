#!/usr/bin/env python3
"""Runs Droptown on this computer, so phones on the same Wi-Fi can join by scanning the code on the TV.

    python3 small/play.py

Nothing to install and nothing leaves your home network. Stop it with Control+C."""
import http.server, ipaddress, json, os, pathlib, queue, re, shutil, socket, subprocess, sys, threading, urllib.parse, webbrowser

ROOT = pathlib.Path(__file__).resolve().parent
PORT = int(os.environ.get('PORT', 4747))
FILES = re.compile(r'^(index\.html|phone\.html|css/[\w-]+\.css|js/[\w-]+\.js|media/[\w-]+\.(jpg|mp4))$')   # nothing else is served
TYPES = {'.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.mp4': 'video/mp4'}
TOPIC = re.compile(r'^([a-z0-9]{6,40})/(up|s-[a-z0-9]{8,64})$')
subs, lock, room = {}, threading.Lock(), {'id': None}


def addresses():
    """This computer's addresses on the home network, Wi-Fi first."""
    found = []
    try:
        out = subprocess.run(['ifconfig'], capture_output=True, text=True, timeout=4).stdout; name = ''
        for line in out.splitlines():
            if line and not line[0].isspace(): name = line.split(':')[0]
            m = re.search(r'inet (?:addr:)?(\d+\.\d+\.\d+\.\d+)', line)
            if m: found.append((0 if re.match(r'en\d|wl|eth', name) else 1, m.group(1)))
    except Exception: pass
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(('10.255.255.255', 1)); found.append((2, s.getsockname()[0])); s.close()
    except OSError: pass
    out = []
    for _, a in sorted(found, key=lambda x: x[0]):
        ip = ipaddress.ip_address(a)
        if ip.is_private and not ip.is_loopback and not ip.is_link_local and a not in out: out.append(a)
    return out


class Game(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    @property
    def tv(self): return ipaddress.ip_address(self.client_address[0]).is_loopback   # only this computer may be the TV

    def reply(self, code, body=b'', kind='application/json', extra=None):
        if isinstance(body, dict): body = json.dumps(body).encode()
        self.send_response(code); self.send_header('Content-Type', kind); self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'no-store')
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD': self.wfile.write(body)

    def ok_host(self):   # a page from elsewhere cannot point its own name at this computer
        h = self.headers.get('Host', '').rsplit(':', 1)[0]
        return h == 'localhost' or bool(re.match(r'^\d+\.\d+\.\d+\.\d+$', h))

    def do_GET(self):
        if not self.ok_host(): return self.reply(403)
        u = urllib.parse.urlsplit(self.path); path = u.path.lstrip('/')
        if path == 'net/info': return self.reply(200, {'tv': self.tv, 'room': room['id'], 'urls': ['http://%s:%d/' % (a, self.server.server_port) for a in addresses()]})
        if path == 'net/sub': return self.stream(urllib.parse.parse_qs(u.query).get('t', [''])[0])
        if path == '': path = 'index.html' if self.tv else 'phone.html'
        f = ROOT / path
        if not FILES.match(path) or not f.is_file(): return self.reply(404, b'Not here', 'text/plain')
        size = f.stat().st_size; kind = TYPES[f.suffix]; m = re.match(r'bytes=(\d*)-(\d*)$', self.headers.get('Range', ''))
        if m and (m.group(1) or m.group(2)):   # video players ask for pieces
            a = int(m.group(1)) if m.group(1) else max(0, size - int(m.group(2))); b = min(size - 1, int(m.group(2)) if m.group(1) and m.group(2) else size - 1)
            if a > b: return self.reply(416, extra={'Content-Range': 'bytes */%d' % size})
            code, head = 206, {'Content-Range': 'bytes %d-%d/%d' % (a, b, size)}
        else: a, b, code, head = 0, size - 1, 200, {}
        self.send_response(code); self.send_header('Content-Type', kind); self.send_header('Content-Length', str(b - a + 1)); self.send_header('Accept-Ranges', 'bytes'); self.send_header('Cache-Control', 'no-cache')
        for k, v in head.items(): self.send_header(k, v)
        self.end_headers()
        if self.command == 'HEAD': return
        try:
            with f.open('rb') as r:
                r.seek(a); left = b - a + 1
                while left > 0:
                    d = r.read(min(left, 1 << 16)); self.wfile.write(d); left -= len(d)
        except (BrokenPipeError, ConnectionResetError): pass
    do_HEAD = do_GET

    def stream(self, topic):
        m = TOPIC.match(topic)
        if not m or (m.group(2) == 'up' and not self.tv): return self.reply(403)
        q = queue.Queue(maxsize=200)
        with lock: subs.setdefault(topic, set()).add(q)
        try:
            self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(b'retry: 1000\n\n'); self.wfile.flush()
            while True:
                try: d = b'data: ' + q.get(timeout=10).encode() + b'\n\n'
                except queue.Empty: d = b': still here\n\n'
                self.wfile.write(d); self.wfile.flush()
        except OSError: pass
        finally:
            with lock:
                subs[topic].discard(q)
                if not subs[topic]: del subs[topic]

    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0)
        if not self.ok_host() or self.headers.get('X-Droptown') != '1' or n > 60000: return self.reply(403)   # the header keeps other web pages out
        try: x = json.loads(self.rfile.read(n))
        except ValueError: return self.reply(400)
        if self.path == '/net/room':
            if not self.tv or not re.match(r'^[a-z0-9]{6,40}$', str(x.get('id'))): return self.reply(403)
            room['id'] = x['id']; return self.reply(200, {})
        m = TOPIC.match(str(x.get('t')))
        if self.path != '/net/pub' or not m or (m.group(2) != 'up' and not self.tv) or not isinstance(x.get('m'), str) or '\n' in x['m']: return self.reply(403)
        with lock: to = list(subs.get(x['t'], ()))
        for q in to:
            try: q.put_nowait(x['m'])
            except queue.Full: pass
        self.reply(200, {'to': len(to)})


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128   # a whole room of phones may knock at the same moment
    def handle_error(self, request, client_address): pass   # a phone went to sleep


def main():
    server = None
    for port in range(PORT, PORT + 10):
        try: server = Server(('0.0.0.0', port), Game); break
        except OSError: continue
    if not server: sys.exit('Could not start: ports %d to %d are all in use.' % (PORT, PORT + 9))
    url = 'http://localhost:%d/' % server.server_port; lan = addresses()
    print('\n  Droptown Small Table is running.\n\n  On this computer:  %s\n  On phones:         %s\n\n  Phones must be on the same Wi-Fi. Keep this window open while you play.\n  Stop with Control+C.\n' % (url, 'scan the code on the TV, or open http://%s:%d' % (lan[0], server.server_port) if lan else 'no Wi-Fi found. Connect this computer first.'), flush=True)
    if '--quiet' not in sys.argv:
        if shutil.which('caffeinate'): subprocess.Popen(['caffeinate', '-d', '-w', str(os.getpid())])   # keep the TV picture awake
        chrome = '/Applications/Google Chrome.app'
        if os.path.exists(chrome): subprocess.run(['open', '-a', chrome, url])
        else: webbrowser.open(url)
    try: server.serve_forever()
    except KeyboardInterrupt: print('\n  Stopped.')


if __name__ == '__main__': main()
