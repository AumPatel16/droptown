"""Checks that the player list always says who started, who is done, who is playing and who is still to go. Usage: python3 tools/turntest.py [screenshot folder]"""
import json, os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phonetest as P, phonedice as Q
from phonedice import check, pic, wait, load, TURN
from chrome import Chrome
CASES = {'tv3': (3, 5, 1920, 1080), 'tv7': (7, 5, 1366, 768), 'tv10': (10, 5, 1920, 1080)}
WATCH = """window.SEEN={};window.WRONG=[];(function(){var last='';setInterval(function(){
  var S=GAME.state;if(!S||GAME.busy||!document.body.classList.contains('playing'))return void(last='');var n=S.players.length,turns=/^(roll|split|act|casino|duel)$/.test(S.phase),between=S.phase==='round';
  var order=between?Array.from({length:n},function(_,i){return (S.first+i)%n}):S.order,want=order.map(function(p,i){return 'pl'+p+':'+(between?(i?'To go':'First'):!turns?'':i<S.turn?'Done':i===S.turn?'Now':i===S.turn+1?'Next':'To go')}).join();
  var els=[].slice.call(document.querySelectorAll('#players .pl')),got=els.map(function(e){var t=e.querySelector('.st');return e.id+':'+(t?t.innerText:'')}).join(),key=want+got+S.phase;
  if(key!==last){last=key;return} // look again before judging: the list may be about to be redrawn
  if(got!==want&&WRONG.length<4)WRONG.push(['list',S.phase,S.turn,want,got]);SEEN[S.phase]=(SEEN[S.phase]||0)+1;if(turns)SEEN['turn '+(S.turn+1)]=1;
  if(els.filter(function(e){return e.querySelector('.tick')}).length!==(turns?S.turn:0))WRONG.push(['ticks',S.phase,S.turn]);
  if(document.getAnimations().some(function(a){return a.effect&&a.effect.target&&a.effect.target.closest&&a.effect.target.closest('#players')}))return;
  var a=els[0].getBoundingClientRect(),b=els[els.length-1].getBoundingClientRect();if((a.top<0||b.bottom>innerHeight)&&WRONG.length<4)WRONG.push(['off the screen',a.top,b.bottom,innerHeight,els.map(function(e){return e.innerText}).join(' / ')]);
  els.forEach(function(e){var t=e.querySelector('.st');if(!t)return;var r=t.getBoundingClientRect(),c=e.getBoundingClientRect(),i=e.querySelector('.in').getBoundingClientRect(),h=e.querySelector('.chip').getBoundingClientRect();if((r.right>i.left+1||r.left<c.left||r.bottom>c.bottom||r.top<h.bottom-1)&&WRONG.length<4)WRONG.push(['overlap',e.innerText,r.left-c.left,i.left-r.right,c.bottom-r.bottom,r.top-h.bottom])});
},15)})()"""

def tv(name):
    n, rounds, w, h = CASES[name]; c = Chrome(w, h)
    try:
        c.goto((P.root / 'index.html').as_uri(), 1.2); c.eval((P.root / 'sim/monkey.js').read_text()); c.eval(WATCH)
        c.eval("World.speed=30;window.TEST_SEED=%d;GAME.start(%s,%d);window.STOP=function(s){return %s};MONKEY(%d,1)" % (77 + n, json.dumps([{'name': ['Maximilian', 'Dev', 'Priya', 'Sam', 'Bartholomew', 'Zoe', 'Ashutosh', 'Lee', 'Christabelle', 'Kim'][k], 'cpu': False, 'color': ['#e4482f', '#2f7fd6', '#f2b41f', '#3fa65a', '#8b54c9', '#ee7ab0', '#19b3b0', '#f58a3c', '#7a5230', '#5c6b73'][k]} for k in range(n)]), rounds, "s.round===2&&s.turn===%d&&s.phase==='roll'&&!window.GO" % (n // 2), n))
        ok = wait(c, "!!MLOG.stopped&&!GAME.busy", 30); check('%d players: reached the middle of round 2' % n, ok); time.sleep(.4); pic(c, name + '_middle'); c.eval("window.GO=1;window.STOP=null;MLOG.stopped=false;MONKEY(%d,1)" % (n + 1)); wait(c, "MLOG.games>=1||MLOG.stuck", 60)
        L, seen, wrong = c.eval('MLOG'), c.eval('SEEN'), c.eval('WRONG'); check('%d players: the whole game was watched' % n, L['games'] >= 1 and not L['stuck'], L); check('every turn of a round was seen', all('turn %d' % (k + 1) in seen for k in range(n)) and 'round' in seen and 'vote' in seen, seen); check('the list was right every time (%d looks)' % sum(v for k, v in seen.items() if ' ' not in k), not wrong, wrong)
        errs = [e for e in c.errors if 'how-to-play' not in e]; check('no errors', not errs, errs[:3])
    finally: c.close()

def phones():
    srv, url = P.server(4980); c = Chrome(1920, 1080); pc = Chrome(400, 760); T = "document.getElementById('main').innerText"
    try:
        A, B, C, D = ps = P.table(c, pc, url, 5, 4, 0, 4); c.eval("window.TEST_SEED=21;World.speed=25;document.querySelector('[data-a=start]').click()"); wait(c, "!!GAME.state&&GAME.state.phase==='round'")
        load(c, TURN + "s.phase='roll';s.turn=1"); says = lambda t, x: wait(t, "/%s/.test(%s)" % (x, T), 4)
        check('a player who is done reads so', says(A, 'Your turn is done this round')); check('the next one too', says(C, 'You’re next!')); check('and the one after that', says(D, '1 player goes before you')); check('the one playing just gets the dice', wait(B, "!!document.querySelector('[data-do=roll]')") and not B.eval("!!document.querySelector('.queue')")); check('everybody is in the row, in order', C.eval("[].map.call(document.querySelectorAll('.q small'),function(x){return x.innerText}).join()") == '✓,Now,Next,,'); pic(A, 'ph_done'); pic(C, 'ph_next'); pic(c, 'tv_five')
        load(c, TURN + "s.phase='roll';s.turn=0"); check('more to wait for', says(D, '2 players go before you'))
        load(c, TURN + "s.phase='act';s.done=[];s.dbl=false;s.turn=3;s.order=[2,3,4,0,1]"); check('the row follows the turn order', says(A, 'Your turn! Look') and A.eval("[].map.call(document.querySelectorAll('.q .chip'),function(x){return x.innerText}).join('')") == 'PSHMD', A.eval("[].map.call(document.querySelectorAll('.q .chip'),function(x){return x.innerText}).join('')")); pic(A, 'ph_now')
        errs = [e for t in [c] + ps for e in t.errors if not any(k in e for k in ('how-to-play', 'favicon', 'navigator.vibrate', 'ERR_'))]; check('no errors', not errs, errs[:4])
    finally: c.close(); pc.close(); srv.terminate()

if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--one': Q.out = sys.argv[3] if len(sys.argv) > 3 else ''; phones() if sys.argv[2] == 'phones' else tv(sys.argv[2]); sys.exit(bool(Q.bad))
    jobs = [subprocess.Popen([sys.executable, __file__, '--one', n] + sys.argv[1:2], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for n in list(CASES) + ['phones']]; texts = [p.communicate()[0] for p in jobs]
    print('\n'.join(texts)); fail = any([p.returncode for p in jobs]); print('PROBLEMS' if fail else 'ALL GOOD'); sys.exit(fail)
