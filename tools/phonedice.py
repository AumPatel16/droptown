"""Checks dice and side bets on phones, exactly: who may roll, when bets close, what they pay. Usage: python3 tools/phonedice.py [screenshot folder]"""
import json, os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phonetest as P
from chrome import Chrome
bad = []; out = ''
def check(name, ok, info=''):
    print(('ok    ' if ok else 'WRONG ') + name + ('' if ok else '  ' + json.dumps(info)[:500]), flush=True); ok or bad.append(name)
def tap(t, sel):
    x = t.eval("(/.{0,40}(undefined|NaN|\\bnull\\b|\\[object).{0,40}/.exec(document.body.innerText)||[''])[0]"); x and check('no broken text', False, x)
    return t.eval("(function(){var b=document.querySelector(%s);if(!b||b.disabled)return false;b.click();return true})()" % json.dumps(sel))
def pic(t, name):
    if out: time.sleep(.35); t.shot('%s/%s.png' % (out, name))
def wait(t, js, secs=8):
    end = time.time() + secs
    while time.time() < end:
        try:
            if t.eval(js): return True
        except RuntimeError: pass
        time.sleep(.05)
    return False
LOAD = """(function(){var s=Engine.apply(window.BASE||(window.BASE=GAME.state),{t:'round'}).state;%s;localStorage.setItem('droptown.save',JSON.stringify({s:s,tells:Bots.newTells(5)}))})()"""
def load(c, change, before=''): # puts the table into an exact situation, through a saved game
    c.eval("window.BASE=JSON.parse(sessionStorage.base||'null')||GAME.state;sessionStorage.base=JSON.stringify(BASE)"); c.eval(LOAD % change); c.eval("Object.defineProperty(window,'x',{value:1});localStorage.keep=localStorage['droptown.save']"); c.call('Page.reload'); time.sleep(.5)
    P.until(c, "!!document.querySelector('[data-k=resume]')&&['Maya','Dev','Priya','Sam'].every(n=>Phones.awake(n))"); c.eval("World.speed=6;%s;document.querySelector('[data-k=resume]').click()" % before)
def sneak(c, t, msg): # a phone that ignores its own screen and sends something anyway. Afterwards its own message counter is put back.
    seat = 'Phones.seat(%s).ack' % json.dumps(t.eval('PHONE.view.name')); ack = c.eval(seat); t.eval("(async function(){var tok=localStorage.getItem(Object.keys(localStorage).filter(k=>/seat/.test(k))[0]),m=Object.assign(%s,{tok:tok,i:Date.now()+1e6});return (await fetch('net/pub',{method:'POST',headers:{'X-Droptown':'1'},body:JSON.stringify({t:location.hash.slice(1)+'/up',m:JSON.stringify(m)})})).status})()" % json.dumps(msg)); got = wait(c, '%s>%d' % (seat, ack), 3); time.sleep(.3); c.eval('%s=%d' % (seat, ack)); got or bad.append('a sneaked message never arrived')
TURN = "s.order=[0,1,2,3,4];s.turn=0;s.players.forEach(function(p){p.coins=20;p.char=null});"

def rolls(c, ps, G):
    A, B, C, D = ps; R = "!!document.querySelector('[data-do=roll]')"
    load(c, TURN + "s.phase='roll'"); check('the player whose turn it is gets a Roll button', wait(A, R)); check('nobody else does', not any(t.eval(R) for t in (B, C, D))); pic(A, 'ph_roll'); pic(c, 'tv_roll')
    rid = A.eval('PHONE.view.roll.id'); sneak(c, B, {'k': 'roll', 'r': rid}); time.sleep(.5); check('another phone cannot roll for them', G('S.phase') == 'roll')
    A.eval("document.querySelector('[data-do=roll]').click()"); time.sleep(.12); check('the phone shows rolling dice', A.eval("!!document.querySelector('.dice.go')")); pic(A, 'ph_rolling')
    check('the TV rolls and asks where to fly', wait(c, "GAME.state.phase==='split'&&!!document.querySelector('#dock [data-k=\"0\"]')")); d = G('S.dice'); check('the phone shows the same dice', wait(A, "!!PHONE.view.dice&&/You rolled|Doubles/.test(document.getElementById('main').innerText)") and A.eval('PHONE.view.dice') == d, [d, A.eval('PHONE.view.dice')]); pic(A, 'ph_rolled'); pic(c, 'tv_split')
    sneak(c, A, {'k': 'roll', 'r': rid}); time.sleep(.4); check('one turn, one roll', G('S.dice') == d and G('S.phase') == 'split')
    check('undo gives the Roll button back', tap(c, '#bUndo') and wait(A, R)); tap(c, '#bMenu'); check('rolling also works while the TV menu is open', tap(A, '[data-do=roll]') and wait(c, "GAME.state.phase==='split'&&!GAME.busy") and G('S.dice') == d); tap(c, '#modal [data-k=x]')
    wait(c, "!document.getElementById('modal').className"); tap(c, '#dock [data-k="0"]'); check('the place is picked on the TV', wait(c, "GAME.state.phase==='act'&&!GAME.busy"))
    # somebody gives coins at the very moment the player taps Roll; then how long a tap takes when nothing is in the way
    load(c, TURN + "s.phase='roll'", 'World.speed=1'); wait(A, R); tap(B, '[data-tab=deal]'); tap(B, '[data-to="2"]'); tap(B, '[data-do=deal]'); hit = wait(c, 'GAME.busy', 3); t0 = time.time(); tap(A, '[data-do=roll]')
    check('a tap during a gift is not lost', hit and wait(c, "GAME.state.phase!=='roll'", 6) and G('S.players[2].coins') == 21, time.time() - t0); wait(c, "GAME.state.phase==='split'&&!GAME.busy")
    load(c, TURN + "s.phase='roll'", 'World.speed=1'); wait(A, R); time.sleep(1); c.eval("window.AT=0;var iv=setInterval(function(){if(GAME.state.phase!=='roll'){AT=Date.now();clearInterval(iv)}},4)"); t0 = A.eval("(document.querySelector('[data-do=roll]').click(),Date.now())"); wait(c, 'AT>0'); lag = c.eval('AT') - t0; print('      a tap reaches the TV in %d ms' % lag); check('the dice react quickly', lag < 400, lag)
    load(c, TURN + "s.phase='roll'"); wait(c, "!!document.querySelector('#dock [data-phone]')"); tap(c, '#dock [data-k=go]'); check('the TV can still roll for them', wait(c, "GAME.state.phase==='split'"))
    # the Casino: the stake is fixed, then roll again or take the money
    load(c, TURN + "s.phase='casino';s.pot={n:0,rolls:0};s.bets={};s.stakes={};s.players[4].cpu=true", 'window.TEST_BET=60000'); check('Casino bets are 2 coins', wait(B, "!!PHONE.view.bet&&PHONE.view.bet.min===2&&PHONE.view.bet.max===2&&!document.querySelector('[data-stake]')")); pic(B, 'ph_casinobet'); check('no roll before the bets are in', not A.eval(R))
    tap(B, '[data-bet="0"]'); tap(C, '[data-bet=no]'); tap(D, '[data-bet=no]'); check('then the player rolls on the phone', wait(A, R)); n = 0
    while n < 12 and wait(A, R, 4): tap(A, '[data-do=roll]'); n += 1; wait(c, '!GAME.busy', 6); time.sleep(.6); \
        n == 1 and A.eval("!!document.querySelector('[data-do=take]')") and (pic(A, 'ph_casino'), pic(c, 'tv_casino'))
    check('and rolls until the pot is lost or full', G("S.phase") != 'casino' and n > 0, [n, G('S.phase')])
    for _ in range(6): # take the money: try again if the first roll is a bust
        load(c, TURN + "s.phase='casino';s.pot={n:0,rolls:0};s.bets={};s.stakes={};s.rng=(s.rng||1)+%d" % (_ * 7919 + 5), 'window.TEST_BET=700'); wait(A, R); tap(A, '[data-do=roll]')
        if wait(A, "!!document.querySelector('[data-do=take]')", 3): break
    pot = G('S.pot.n'); pic(A, 'ph_take'); check('the Casino die shows on the phone too', A.eval("PHONE.view.threw.d.length===1&&PHONE.view.threw.d[0]>2&&document.querySelectorAll('.throw .dice circle').length===PHONE.view.threw.d[0]")); check('Take pays the pot', tap(A, '[data-do=take]') and wait(c, "GAME.state.players[0].coins===%d" % (20 + pot)), [pot, G('S.players[0].coins')])

def duels(c, ps, G):
    A, B, C, D = ps; R = "!!document.querySelector('[data-do=roll]')"; DUEL = "s.phase='duel';s.duel={p:0,who:1};s.bets={};s.stakes={};"
    load(c, TURN + DUEL + 's.order=[0,2,1,3,4]'); check('the others are asked to bet', wait(C, "!!PHONE.view.bet") and wait(D, "!!PHONE.view.bet")); t0 = time.time(); left = c.eval("Phones.host.left('Priya')"); check('they have 15 seconds', 13500 < left <= 15000, left)
    check('the two duellists cannot bet', not A.eval('!!PHONE.view.bet') and not B.eval('!!PHONE.view.bet')); pic(C, 'ph_bet'); sneak(c, A, {'k': 'bet', 'b': C.eval('PHONE.view.bet.id'), 'side': 0, 'n': 5}); check('and cannot roll yet', not A.eval(R))
    tap(C, '[data-stake="1"]'); tap(C, '[data-stake="1"]'); tap(C, '[data-bet="0"]'); tap(D, '[data-stake="-1"]'); check('1 coin is the least', not tap(D, '[data-stake="-1"]')); tap(D, '[data-bet="0"]'); tap(D, '[data-bet="1"]'); [tap(D, '[data-stake="1"]') for _ in range(7)]
    time.sleep(.7); check('each phone sets its own bet and can change it', G('[S.bets,S.stakes]') == [{'2': 0, '3': 1}, {'2': 4, '3': 5}], G('[S.bets,S.stakes]')); check('coins are put down', G('S.players.map(p=>p.coins)') == [20, 20, 16, 15, 20], G('S.players.map(p=>p.coins)')); pic(C, 'ph_bet_in'); pic(c, 'tv_bets')
    tap(c, '[data-q="4"][data-s="1"]'); tap(c, '[data-q="4"][data-i="1"]'); check('someone without a phone bets on the TV', G('[S.bets[4],S.stakes[4]]') == [1, 3], G('[S.bets,S.stakes]'))
    check('bets stay open for the full time', wait(c, "!document.getElementById('stage').className", 17) and 13.5 < time.time() - t0 < 17, time.time() - t0); bid = 'x'
    sneak(c, C, {'k': 'bet', 'b': bid, 'side': 1, 'n': 5}); check('the challenger rolls first', wait(A, R) and not B.eval(R)); check('no change after the bell', G('[S.bets,S.stakes]') == [{'2': 0, '3': 1, '4': 1}, {'2': 4, '3': 5, '4': 3}]); pic(A, 'ph_duel1'); pic(c, 'tv_duel1')
    tap(A, '[data-do=roll]'); check('then the other one, who sees the target', wait(B, R) and wait(B, "/Maya has/.test(document.getElementById('main').innerText)")); a = G('S.duel.a'); check('the first one sees their own dice', wait(A, "/You rolled/.test(document.getElementById('main').innerText)") and A.eval('PHONE.view.threw.d') == a); pic(A, 'ph_duel_wait'); pic(B, 'ph_duel2'); pic(c, 'tv_duel2')
    tap(B, '[data-tab=deal]'); check('no hiding coins between the rolls', B.eval("/when the duel is over/.test(document.getElementById('main').innerText)")); sneak(c, B, {'k': 'give', 'to': 2, 'n': 20}); time.sleep(.5); check('not even by trickery', G('S.players[1].coins') == 20); tap(B, '[data-tab=now]')
    c.eval("window.EV=[];var h=document.getElementById('stage')"); tap(B, '[data-do=roll]'); check('the duel is settled', wait(c, "!GAME.state.duel&&!GAME.busy", 12)); w = G('S.players.map(p=>p.coins)'); won = w[0] > 20; check('both phones show how it ended', wait(A, "/You %s the duel/.test(document.getElementById('main').innerText)" % ('win' if won else 'lose')) and wait(B, "/You %s the duel/.test(document.getElementById('main').innerText)" % ('lose' if won else 'win'))); pic(B, 'ph_duel_end')
    check('duel and bets pay exactly', w == ([28, 12, 24, 15, 17] if won else [17, 23, 16, 25, 23]), [won, a, w])
    # Undo while the bets are open takes the challenge back, and leaves nothing running
    load(c, TURN + "s.phase='act';s.done=[];s.dbl=false;s.board[4]=Engine.DISTRICTS.findIndex(function(x){return x.id==='arena'});s.players[0].pos=4", 'window.TEST_BET=60000'); wait(c, "!!document.querySelector('#dock [data-k=power]')")
    def challenge(): tap(c, '#dock [data-k=power]'); wait(c, "!!document.querySelector('#dock .person')"); tap(c, '#dock .person'); return wait(c, "GAME.state.phase==='duel'&&!!document.querySelector('.betrows button')") and wait(D, "!!PHONE.view.bet")
    check('a challenge opens the bets', challenge()); tap(D, '[data-bet="1"]'); wait(c, 'GAME.state.bets[3]===1'); n = len(c.errors); check('Undo works during the bets', tap(c, '#bUndo') and wait(c, "GAME.state.phase==='act'")); time.sleep(.7); c.eval('1') # reads whatever went wrong meanwhile
    check('nothing breaks in the background', len(c.errors) == n, c.errors[n:n + 1]); check('the bet is paid back', G('S.players[3].coins') == 20 and wait(D, '!PHONE.view.bet')); check('the challenge can be made again', challenge()); c.errors[:] = c.errors[:n]
    # everybody has answered: no need to sit out the clock
    load(c, TURN + DUEL + "s.players[4].cpu=true"); wait(C, "!!PHONE.view.bet"); tap(C, '[data-bet="0"]'); time.sleep(1); check('it waits for the last one', c.eval("!!document.getElementById('stage').className")); tap(D, '[data-bet=no]'); t1 = time.time(); ok = wait(c, "!document.getElementById('stage').className", 9); check('and closes early when all have answered', ok and 1.5 < time.time() - t1 < 5, time.time() - t1)
    # a phone that still shows an older version of the page
    C.eval("window.OLD=1;delete sessionStorage.app"); c.eval("(function(){var v=Phones.host.view;Phones.host.view=function(s){var x=v(s);x.app=99;return x}})()"); check('an outdated phone page reloads itself', wait(C, "!window.OLD&&!!window.PHONE&&!!PHONE.view&&!!PHONE.view.name", 9)); C.eval('window.OLD=1'); time.sleep(2); check('but only once', C.eval('window.OLD===1'))
    # a computer duels a person
    load(c, TURN + DUEL + "s.players[0].cpu=true", 'window.TEST_BET=800'); check('against a computer only the person taps', wait(B, R, 9) and G('!!S.duel.a')); tap(B, '[data-do=roll]'); check('and it ends', wait(c, "!GAME.state.duel", 9))

def one(name, port):
    srv, tv = P.server(port); c = Chrome(1920, 1080); pc = Chrome(400, 760)
    try:
        ps = P.table(c, pc, tv, 5, 4, 0, 4); G = lambda js: c.eval('(function(){var S=GAME.state;return %s})()' % js)
        c.eval("window.TEST_SEED=21;World.speed=25;document.querySelector('[data-a=start]').click()"); wait(c, "!!GAME.state&&GAME.state.phase==='round'")
        {'rolls': rolls, 'duels': duels}[name](c, ps, G)
        errs = [e for t in [c] + ps for e in t.errors if not any(k in e for k in ('how-to-play', 'favicon', 'navigator.vibrate', 'ERR_'))]; check('no errors', not errs, errs[:4])
    finally: c.close(); pc.close(); srv.terminate()
    sys.exit(bool(bad))

if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--one': out = sys.argv[3] if len(sys.argv) > 3 else ''; one(sys.argv[2], {'rolls': 4900, 'duels': 4920}[sys.argv[2]])
    jobs = [subprocess.Popen([sys.executable, __file__, '--one', n] + sys.argv[1:2], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for n in ('rolls', 'duels')]; texts = [p.communicate()[0] for p in jobs]
    print('\n'.join(texts)); fail = any([p.returncode for p in jobs]); print('PROBLEMS' if fail else 'ALL GOOD'); sys.exit(fail)
