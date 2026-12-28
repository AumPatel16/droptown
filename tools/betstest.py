"""Checks that side bets reach every phone: also when it was locked, when somebody at the TV is quick, and when a player is short of coins. Usage: python3 tools/betstest.py [screenshot folder]"""
import json, os, re, socket, subprocess, sys, threading, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phonetest as P, phonedice as Q
from phonedice import check, tap, pic, wait, load, TURN
from chrome import Chrome
T = "document.getElementById('main').innerText"; BET = '!!PHONE.view.bet'; CASINO = "s.phase='casino';s.pot={n:0,rolls:0};s.bets={};s.stakes={};"; ROWS = "[].map.call(document.querySelectorAll('.ballot'),function(x){return x.innerText.replace(/\\s+/g,' ')}).join(' ; ')"

class Sleepy:
    """A Wi-Fi link that can fall silent, like a phone that locks itself: open connections stay open, but nothing gets through any more."""
    def __init__(self, host, port):
        self.to = (host, port); self.asleep = False; self.gen = 0; self.s = socket.socket(); self.s.bind((host, 0)); self.s.listen(64); self.port = self.s.getsockname()[1]; threading.Thread(target=self.run, daemon=True).start()
    def run(self):
        while True:
            a, _ = self.s.accept()
            if self.asleep: a.close(); continue
            b = socket.create_connection(self.to)
            for x, y in ((a, b), (b, a)): threading.Thread(target=self.pipe, args=(x, y, self.gen), daemon=True).start()
    def pipe(self, x, y, gen):
        try:
            while True:
                d = x.recv(65536)
                if not d: break
                if gen == self.gen: y.sendall(d)
        except OSError: pass
        for z in (x, y) if gen == self.gen else ():
            try: z.shutdown(socket.SHUT_RDWR)
            except OSError: pass
    def sleep(self): self.asleep = True; self.gen += 1
    def wake(self): self.asleep = False

def early(c, ps, G):
    A, B, C, D = ps; load(c, TURN + CASINO + "s.players[3].coins=1", 'window.TEST_BET=60000'); check('everybody but the player at the Casino can bet', wait(B, BET) and wait(C, BET) and wait(D, BET) and not A.eval(BET)); check('a player with 1 coin reads what is missing', wait(D, "/You need 2 coins to bet/.test(%s)" % T)); pic(D, 'ph_poor')
    c.eval("document.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))"); time.sleep(1.2); check('space on the TV does not cut the phones off', B.eval(BET) and c.eval("/Waiting for the phones/.test(document.getElementById('stage').innerText)")); pic(c, 'tv_waiting')
    tap(B, '[data-bet="1"]'); tap(C, '[data-bet=no]'); check('it closes when the phones have answered', wait(c, "!document.getElementById('stage').className", 6)); check('then the phone says what you bet', wait(B, "/Side bets are closed. You bet 2 coins: Maya goes bust/.test(%s)" % T)); check('or that you have no bet', wait(C, "/You have no bet on this/.test(%s)" % T)); check('the player at the Casino just plays', wait(A, "!!document.querySelector('[data-do=roll]')") and not A.eval("/Side bets/.test(%s)" % T)); pic(B, 'ph_closed')
    load(c, TURN + CASINO, 'window.TEST_BET=2500'); wait(B, BET); tap(c, '#stage [data-k=go]'); check('and at the latest when the time is up', wait(c, "!document.getElementById('stage').className", 6))
    tap(B, '[data-tab=city]'); load(c, TURN + CASINO, 'window.TEST_BET=60000'); check('new bets come to the front, whatever page is open', wait(B, "!!PHONE.view.bet&&PHONE.tab==='now'"))

def sleep(c, ps, G, port):
    A, B, C, D = ps; host = re.search(r'//([\d.]+):', D.eval('location.href')).group(1); net = Sleepy(host, port); key = "Object.keys(localStorage).filter(k=>/seat/.test(k))[0]"; tok = D.eval("[%s,localStorage.getItem(%s)]" % (key, key)); u = D.eval('location.href').replace(':%d/' % port, ':%d/' % net.port)
    D.goto(u, .3); D.eval("localStorage.setItem(%s,%s)" % (json.dumps(tok[0]), json.dumps(tok[1]))); D.call('Page.reload'); check('a phone joins over a shaky link', wait(D, "!!window.PHONE&&!!PHONE.view&&PHONE.view.name==='Sam'", 10))
    # the Casino is one tap away on the TV; then the phone locks, and the bets open while it sleeps
    seat = G("S.board.map(k=>Engine.DISTRICTS[k].id).indexOf('casino')"); go = lambda: (load(c, TURN + "s.phase='act';s.done=[];s.dbl=false;s.players[0].pos=%d" % seat, 'window.TEST_BET=60000'), wait(c, "!!document.querySelector('#dock [data-k=power]')"), wait(D, "PHONE.view.yourTurn===false&&PHONE.view.turn==='Maya'"))
    go(); net.sleep(); time.sleep(.5); tap(c, '#dock [data-k=power]'); check('bets open while one phone is locked', wait(B, BET) and not D.eval(BET)); wait(c, "/Phone asleep/.test(%s)" % ROWS, 17); check('the TV says whose phone is asleep', 'S Sam Phone asleep. Unlock it!' in c.eval(ROWS), c.eval(ROWS)); pic(c, 'tv_asleep')
    net.wake(); t0 = time.time(); D.eval("document.dispatchEvent(new Event('visibilitychange'))"); ok = wait(D, BET + "&&!!document.querySelector('[data-bet=\"0\"]')", 10); print('      back after %.1f s' % (time.time() - t0)); check('unlocking brings the bets up at once', ok and time.time() - t0 < 2.5, time.time() - t0); check('and the bet counts', tap(D, '[data-bet="0"]') and wait(c, 'GAME.state.bets[3]===0')); check('the TV knows it is back', wait(c, "!/asleep/.test(%s)" % ROWS))
    # the link dies without the phone ever noticing that it was away
    go(); net.sleep(); time.sleep(.3); net.wake(); tap(c, '#dock [data-k=power]'); t0 = time.time(); ok = wait(D, BET, 16); print('      noticed after %.1f s' % (time.time() - t0)); check('a phone also finds a dead link by itself', ok, time.time() - t0)

def one(name, port):
    srv, tv = P.server(port); c = Chrome(1920, 1080); pc = Chrome(400, 760)
    try:
        ps = P.table(c, pc, tv, 5, 4, 0, 4); G = lambda js: c.eval('(function(){var S=GAME.state;return %s})()' % js)
        c.eval("window.TEST_SEED=21;World.speed=25;document.querySelector('[data-a=start]').click()"); wait(c, "!!GAME.state&&GAME.state.phase==='round'"); early(c, ps, G) if name == 'early' else sleep(c, ps, G, port)
        errs = [e for t in [c] + ps for e in t.errors if not any(k in e for k in ('how-to-play', 'favicon', 'navigator.vibrate', 'ERR_'))]; check('no errors', not errs, errs[:4])
    finally: c.close(); pc.close(); srv.terminate()
    sys.exit(bool(Q.bad))

if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--one': Q.out = sys.argv[3] if len(sys.argv) > 3 else ''; one(sys.argv[2], {'early': 5010, 'sleep': 5030}[sys.argv[2]])
    jobs = [subprocess.Popen([sys.executable, __file__, '--one', n] + sys.argv[1:2], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for n in ('early', 'sleep')]; texts = [p.communicate()[0] for p in jobs]
    print('\n'.join(texts)); fail = any([p.returncode for p in jobs]); print('PROBLEMS' if fail else 'ALL GOOD'); sys.exit(fail)
