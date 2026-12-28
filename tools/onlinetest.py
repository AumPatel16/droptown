"""Tests the public link itself: complete games with phones over the internet, every file, the video, and a phone that loses its connection.
Usage: python3 tools/onlinetest.py [address] [screenshot folder] [parts: files look lost unlock emqx hivemq 0 1]"""
import hashlib, os, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phonetest as P
from chrome import Chrome
P.PACE = 'window.TEST_VOTE=5000;window.TEST_TRICK=1500;window.TEST_BET=2500;World.speed=25;'; P.LIMIT = 280   # gentle on the public relays
# a connection that can go dead without anybody noticing, as when a phone locks or leaves the Wi-Fi: it still looks open, but nothing passes, and no new one can be made
CUT = """(function(){var W=window.WebSocket;window.CUT=false;window.WebSocket=function(u,p){if(window.CUT){var f={readyState:0,send:function(){},close:function(){f.readyState=3}};setTimeout(function(){f.readyState=3;f.onclose&&f.onclose({})},50);return f}
var w=new W(u,p),send=w.send.bind(w),born=window.LINES=(window.LINES||0)+1;w.send=function(d){if(!window.CUT&&!w.dead)send(d)};w.addEventListener('message',function(e){if(window.CUT||w.dead){w.dead=true;e.stopImmediatePropagation()}});return w}})()"""
DOWN = "window.WebSocket=(function(W){return function(u,p){if(u.indexOf('%s')>=0){var f={readyState:0,send:function(){},close:function(){}};setTimeout(function(){f.readyState=3;f.onclose&&f.onclose({})},300);return f}return new W(u,p)}})(window.WebSocket)"
class Nothing:
    def terminate(self): pass

def files(url):
    names = [str(f.relative_to(P.root)) for d in ('index.html', 'phone.html', 'css', 'js', 'media') for f in ([P.root / d] if (P.root / d).is_file() else sorted((P.root / d).iterdir())) if f.name != '.DS_Store']
    def same(n): return n, hashlib.sha256(urllib.request.urlopen(url + n, timeout=60).read()).digest() == hashlib.sha256((P.root / n).read_bytes()).digest()
    with ThreadPoolExecutor(6) as ex: bad = [n for n, ok in ex.map(same, names) if not ok]
    print('%s  %d files online, %s' % ('FAIL' if bad else 'PASS', len(names), 'different: ' + ', '.join(bad) if bad else 'all identical to this folder')); return bool(bad)

def look(url, out):
    c = Chrome(1920, 1080); pc = Chrome(400, 760); bad = []
    def check(t, ok, more=''): print('%s  %s %s' % ('PASS' if ok else 'FAIL', t, '' if ok else more)); ok or bad.append(t)
    try:
        c.goto(url, 2.5); out and c.shot(out + '/live_title.png'); c.eval("document.querySelector('[data-k=play]').click()"); time.sleep(4)
        v = c.eval("(function(){var v=document.querySelector('#film video')||document.querySelector('video');return {t:v.currentTime,d:v.duration,e:v.error&&v.error.message,p:v.paused,r:v.readyState}})()"); check('the rules video loads', v['e'] is None and v['d'] and v['d'] > 80 and v['r'] >= 2, v); out and c.shot(out + '/live_film.png')
        c.eval("document.getElementById('skip').click()"); P.until(c, "!!document.querySelector('.joinbox svg')"); time.sleep(1); out and c.shot(out + '/live_lobby.png'); link = c.eval('Phones.url()'); check('the code points at the link', link.startswith(url + 'phone.html#'), link.split('#')[0])
        t = pc.phone(); t.goto(link, 1); P.until(t, "!!document.getElementById('nm')"); t0 = time.time(); t.eval("document.getElementById('nm').value='Maya';document.querySelector('#jf button').click()"); P.until(c, "document.querySelectorAll('.seat .on').length===1"); print('      joined after %.1f s' % (time.time() - t0)); check('the page can keep a phone awake', t.eval('window.isSecureContext&&!!navigator.wakeLock')); out and t.shot(out + '/live_phone.png')
        errs = [e for x in (c, t) for e in x.errors if not any(k in e for k in ('favicon', 'navigator.vibrate', 'ERR_'))]; check('no errors', not errs, errs[:4])
    finally: c.close(); pc.close()
    return bool(bad)

def lost(url, unlock):
    """A phone's connection dies silently while the game starts; then it returns, by itself or because the phone is unlocked."""
    c = Chrome(1280, 720); pc = Chrome(400, 760); bad = []
    def check(t, ok, more=''): print('%s  %s %s' % ('PASS' if ok else 'FAIL', t, '' if ok else more)); ok or bad.append(t)
    try:
        real = pc.phone
        def phone(): t = real(); t.call('Page.addScriptToEvaluateOnNewDocument', source=CUT); return t
        pc.phone = phone; t = P.table(c, pc, url, 3, 1, 2, 5)[0]; seen = "PHONE.view&&PHONE.view.stage"
        P.until(t, seen + "==='lobby'"); t.eval('window.CUT=true'); time.sleep(.5); c.eval("World.speed=20;document.querySelector('[data-a=start]').click()"); time.sleep(8 if unlock else 15); check('while it is cut off, the phone gets nothing', t.eval(seen) == 'lobby', t.eval(seen))
        if not unlock: check('and says that it is looking for the TV', t.eval("/Reconnecting/.test(document.body.innerText)"))
        t.eval('window.CUT=false'); t0 = time.time(); unlock and t.eval("document.dispatchEvent(new Event('visibilitychange'))"); P.until(t, "PHONE.view.stage!=='lobby'&&!!PHONE.view.card.home.name", 25); s = time.time() - t0; check('it comes back %s with its secret card, after %.1f s' % ('when unlocked' if unlock else 'by itself', s), s < (4 if unlock else 12))
    finally: c.close(); pc.close()
    return bool(bad)

def relay(url, down):
    """One of the two message services is unreachable for everybody: the other must carry the game."""
    c = Chrome(1280, 720); pc = Chrome(400, 760)
    try:
        c.call('Page.addScriptToEvaluateOnNewDocument', source=DOWN % down); real = pc.phone
        def phone(): t = real(); t.call('Page.addScriptToEvaluateOnNewDocument', source=DOWN % down); return t
        pc.phone = phone; t0 = time.time(); ps = P.table(c, pc, url, 4, 3, 1, 6); c.eval("World.speed=20;document.querySelector('[data-a=start]').click()"); [P.until(t, "!!PHONE.view&&!!PHONE.view.card", 20) for t in ps]; print('PASS  without %s: 3 phones joined and got their cards in %.0f s' % (down, time.time() - t0))
    finally: c.close(); pc.close()
    return False

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '--part']; url = (args[0] if args else 'https://aumpatel16.github.io/droptown/').rstrip('/') + '/'; out = args[1] if len(args) > 1 else ''
    if '--part' in sys.argv:
        k = args[2]
        if k == 'files': sys.exit(files(url))
        if k == 'look': sys.exit(look(url, out))
        if k in ('lost', 'unlock'): sys.exit(lost(url, k == 'unlock'))
        if k in ('emqx', 'hivemq'): sys.exit(relay(url, k))
        P.server = lambda port: (Nothing(), url); P.one(int(k), out); sys.exit()
    jobs, texts = [], []
    for group in [args[2:]] if args[2:] else [('files', 'look', 'lost', 'unlock', 'emqx', 'hivemq'), ('0', '1')]:
        new = [subprocess.Popen([sys.executable, __file__, '--part', url, out, k], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for k in group]; jobs += new; texts += [j.communicate()[0] for j in new]
    print('\n'.join(texts)); fail = any(j.returncode for j in jobs) or 'FAIL' in ''.join(texts); print('PROBLEMS' if fail else 'ALL GOOD'); sys.exit(fail)
