"""Plays complete games through the real screens in several headless browsers at once.
Usage: python3 tools/playtest.py [speed]"""
import json, pathlib, subprocess, sys, time, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
root = pathlib.Path(__file__).resolve().parent.parent
CASES = [(3, 0, 7), (7, 0, 7), (10, 0, 5), (7, 4, 7), (5, 5, 7), (4, 1, 5)]
SEED = int(os.environ.get('SEED', 1000))   # players, of which computers, rounds

def one(i, speed, out):
    from chrome import Chrome
    n, cpu, rounds = CASES[i]; c = Chrome(1280, 720)
    try:
        c.goto((root / 'index.html').as_uri(), 1.2); c.eval((root / 'sim/monkey.js').read_text())
        c.eval("World.speed=%s; window.TEST_SEED=%d; GAME.start(%s, %d); MONKEY(%d, 1)" % (speed, SEED + i * 17, json.dumps([{'name': 'P%d' % (k + 1), 'cpu': k >= n - cpu, 'color': ['#e4482f','#2f7fd6','#f2b41f','#3fa65a','#8b54c9','#ee7ab0','#19b3b0','#f58a3c','#3d4a57','#f6f1e4'][k]} for k in range(n)]), rounds, SEED % 97 + 77 + i))
        t = time.time(); r = {}
        while time.time() - t < 100:
            time.sleep(.5); r = c.eval("({log: MLOG, phase: GAME.state && GAME.state.phase, round: GAME.state && GAME.state.round})")
            if r['log']['games'] >= 1 or r['log']['stuck']: break
        errs = [e for e in c.errors if 'how-to-play' not in e]
        ok = r['log']['games'] >= 1 and not r['log']['stuck'] and not errs
        print('%s  %d players (%d computers), %d rounds: %d clicks, %s gifts in %ds, phase %s round %s %s' % ('PASS' if ok else 'FAIL', n, cpu, rounds, r['log']['clicks'], r['log']['seen'].get('gifts', 0), time.time() - t, r['phase'], r['round'], '' if ok else json.dumps([r['log']['stuck'], errs[:4]])[:900]))
        if out: c.shot(out + '/play%d.png' % i)
    finally: c.close()

if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--one': one(int(sys.argv[2]), float(sys.argv[3]), sys.argv[4] if len(sys.argv) > 4 else '')
    else:
        sp = sys.argv[1] if len(sys.argv) > 1 else '45'; out = sys.argv[2] if len(sys.argv) > 2 else ''
        ps = [subprocess.Popen([sys.executable, __file__, '--one', str(i), sp, out]) for i in range(len(CASES))]
        sys.exit(any(p.wait() for p in ps))
