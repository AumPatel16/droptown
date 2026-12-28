"""Plays complete games with the TV page and real phone pages joined through play.py, over this computer's Wi-Fi address.
Usage: python3 tools/phonetest.py [screenshot folder]"""
import json, os, pathlib, re, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
root = pathlib.Path(__file__).resolve().parent.parent
CASES = [(7, 7, 0, 5), (5, 3, 1, 5), (10, 8, 1, 5), (7, 5, 2, 7)]   # players, with phones, computers, rounds
PACE = 'window.TEST_VOTE=1900;window.TEST_TRICK=600;window.TEST_BET=700;World.speed=60;'; LIMIT = 170

def server(port):
    p = subprocess.Popen([sys.executable, str(root / 'play.py'), '--quiet'], env={**os.environ, 'PORT': str(port)}, stdout=subprocess.PIPE, text=True); out = ''
    while 'Control+C' not in out: out += p.stdout.readline()
    return p, re.search(r'http://localhost:\d+/', out).group(0)

def until(t, js, secs=15):
    end = time.time() + secs
    while time.time() < end:
        try:
            if t.eval(js): return True
        except RuntimeError: pass
        time.sleep(.1)
    raise SystemExit('FAIL  waited too long for: ' + js)

def table(c, pc, tv, n, phones, cpu, seed):
    """Opens the lobby, joins the phones through the address in the code, adds the rest on the TV."""
    c.goto(tv, .3); until(c, "!!document.querySelector('[data-k=play]')"); c.eval("window.TEST_SEED=%d; document.querySelector('[data-k=play]').click()" % seed); until(c, "!document.getElementById('film').hidden"); c.eval("document.getElementById('skip').click()"); until(c, "!!document.querySelector('.joinbox svg')")
    url = c.eval('Phones.url()'); assert url and 'localhost' not in url, url; ps = []
    for i in range(phones):
        t = pc.phone(); t.goto(url, .5); name = ['Maya', 'Dev', 'Priya', 'Sam', 'Leo', 'Zoe', 'Aum', 'Nina'][i]
        until(t, "!!document.getElementById('nm')")
        t.eval("document.getElementById('nm').value=%s; document.querySelector('#jf button').click()" % json.dumps(name)); ps.append(t); time.sleep(.15)
    for k in range(n - phones - cpu): c.eval("document.getElementById('screen').add('Hand%d')" % (k + 1))
    for k in range(cpu): c.eval("document.querySelector('[data-a=bot]').click()")
    until(c, "document.querySelectorAll('.seat .on').length===%d" % phones); return ps

def one(i, out):
    from chrome import Chrome
    n, phones, cpu, rounds = CASES[i]; srv, tv = server(4780 + i * 11); c = Chrome(1280, 720); pc = Chrome(400, 760); bad = []
    try:
        ps = table(c, pc, tv, n, phones, cpu, 500 + i); joined = c.eval("document.querySelectorAll('.seat .on').length")
        if joined != phones: bad.append('joined %s of %s' % (joined, phones))
        c.eval((root / 'sim/monkey.js').read_text())
        c.eval(PACE + "window.CHECK=[];document.querySelector('[data-len=\"%d\"]').click();document.querySelector('[data-a=start]').click();MONKEY(%d,1)" % (rounds, 31 + i))
        for k, t in enumerate(ps): t.eval((root / 'sim/thumbs.js').read_text() + ';THUMBS(%d)' % (901 + k * 37 + i))
        t0 = time.time(); hist = {}; reloads = 0; r = {}
        while time.time() - t0 < LIMIT:
            time.sleep(.35); r = c.eval("({log:MLOG,phase:GAME.state&&GAME.state.phase,round:GAME.state&&GAME.state.round,h:GAME.state&&GAME.state.history,b:GAME.ballot&&{id:GAME.ballot.id,closed:GAME.ballot.closed,v:GAME.ballot.votes,round:GAME.ballot.round}})")
            if r['b']: hist[r['b']['round']] = r['b']
            if reloads < 3 and time.time() - t0 > 4 + reloads * 5:   # a phone loses its page and comes back
                t = ps[reloads % len(ps)]; name = t.eval('PHONE.view.name'); t.call('Page.reload'); time.sleep(.8); t.eval('1'); back = None
                for _ in range(80):   # a busy computer can take a while to load the page
                    back = t.eval('window.PHONE && PHONE.view && PHONE.view.name')
                    if back: break
                    time.sleep(.1)
                if back != name: bad.append('after reload: %s, not %s' % (back, name))
                t.eval((root / 'sim/thumbs.js').read_text() + ';THUMBS(%d)' % (77 + reloads)); reloads += 1
            if r['log']['games'] >= 1 or r['log']['stuck']: break
        time.sleep(1); views = [t.eval("({n:PHONE.view.name,stage:PHONE.view.stage,coins:PHONE.view.coins,log:TLOG})") for t in ps]
        coins = c.eval("Object.fromEntries(GAME.state.players.map(p=>[p.name,p.coins]))")
        for v in views:
            if v['log'].get('bad'): bad.append(v['n'] + ': ' + v['log']['bad'])
            if r['log']['games'] and (v['stage'] != 'over' or v['coins'] != coins[v['n']]): bad.append('%s phone shows %s %s, TV %s' % (v['n'], v['stage'], v['coins'], coins[v['n']]))
        errs = [e for t in [c] + ps for e in t.errors if 'how-to-play' not in e and 'favicon' not in e and 'navigator.vibrate' not in e and 'ERR_' not in e]
        ok = r['log']['games'] >= 1 and not r['log']['stuck'] and not errs and not bad; seen = {}
        for v in views:
            for k, x in v['log']['seen'].items(): seen[k] = seen.get(k, 0) + x
        print('%s  %d players, %d phones, %d computers: %d phone taps, %ds, phase %s round %s\n      %s %s' % ('PASS' if ok else 'FAIL', n, phones, cpu, sum(v['log']['taps'] for v in views), time.time() - t0, r['phase'], r['round'], json.dumps(seen), '' if ok else json.dumps([r['log']['stuck'], bad, errs[:4]])[:1500]), flush=True)
        if out: c.shot('%s/tv%d.png' % (out, i)); [t.shot('%s/ph%d_%d.png' % (out, i, k)) for k, t in enumerate(ps[:3])]
    finally: c.close(); pc.close(); srv.terminate()

if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--one': one(int(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else '')
    else:
        jobs = [subprocess.Popen([sys.executable, __file__, '--one', str(i)] + sys.argv[1:2]) for i in range(len(CASES))]
        sys.exit(any([p.wait() for p in jobs]))   # wait for all of them, even if one fails
