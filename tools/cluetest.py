"""Checks spying and unmasking on the TV: nobody is spied on twice, and a Home that everybody knows cannot be unmasked. Usage: python3 tools/cluetest.py [screenshot folder]"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phonetest as P, phonedice as Q
from phonedice import check, tap, pic, wait
from chrome import Chrome
Q.out = sys.argv[1] if len(sys.argv) > 1 else ''
NAMES = "[].map.call(document.querySelectorAll('#dock .person'),function(x){return x.innerText.split('\\n').filter(function(y){return y.length>1})[0]}).join()"
MAKE = """(function(){var E=Engine,s=E.createGame({players:['Maya','Dev','Priya','Sam'].map(function(n,i){return {name:n,color:['#e4482f','#2f7fd6','#f2b41f','#3fa65a'][i]}}),seed:5,rounds:7,board:'classic',chars:false});s=E.apply(s,{t:'round'}).state;
s.order=[0,1,2,3];s.turn=0;s.phase='act';s.done=[];s.dbl=false;s.players.forEach(function(p,i){p.coins=20;p.home=i;p.rival=i+5;p.not=[];p.among=[]});s.board[8]=E.DISTRICTS.findIndex(function(x){return x.id==='observatory'});s.players[0].pos=8;%s;localStorage.setItem('droptown.save',JSON.stringify({s:s,tells:Bots.newTells(4)}))})()"""
c = Chrome(1920, 1080); G = lambda js: c.eval('(function(){var S=GAME.state;return %s})()' % js)
def load(change):
    c.eval(MAKE % change); c.call('Page.reload'); time.sleep(.6); wait(c, "!!document.querySelector('[data-k=resume]')"); c.eval("World.speed=12;document.querySelector('[data-k=resume]').click()"); wait(c, "!!document.querySelector('#dock [data-k=busk]')")
def button(k): return c.eval("(function(){var b=document.querySelector('#dock [data-k=%s]');return b.disabled+'|'+b.innerText.replace(/\\s+/g,' ')})()" % k)
try:
    c.goto((P.root / 'index.html').as_uri(), 1.2)
    load(''); pic(c, 'tv_card'); tap(c, '#dock [data-k=power]'); wait(c, "!!document.querySelector('#dock .person')"); check('at first anybody can be spied on', c.eval(NAMES) == 'Dev,Priya,Sam', c.eval(NAMES)); check('and nothing is explained that need not be', not c.eval("/not listed/.test(document.getElementById('dock').innerText)")); tap(c, '#dock .person'); wait(c, 'GAME.state.players[1].among.length===1&&!GAME.busy', 9); check('the spy sees 3 districts', G('Engine.suspects(S,1).length') == 3)
    look = G("(function(){var t=JSON.parse(JSON.stringify(S));t.phase='act';t.order=[0,1,2,3];t.turn=0;t.done=[];t.players[0].pos=8;return Engine.powerTargets(t,8,0).list})()"); check('that player cannot be spied on again', look == [2, 3], look)
    load("s.players[1].among=[[1,4,9]]"); tap(c, '#dock [data-k=power]'); wait(c, "!!document.querySelector('#dock .person')"); check('the TV no longer lists them', c.eval(NAMES) == 'Priya,Sam', c.eval(NAMES)); check('and says why', c.eval("/3 or fewer are not listed/.test(document.getElementById('dock').innerText)")); pic(c, 'tv_spy')
    try: r = c.eval("(function(){try{Engine.apply(GAME.state,{t:'power',target:1});return 'allowed'}catch(e){return 'refused'}})()")
    except RuntimeError as e: r = str(e)
    check('the rules refuse it too', r == 'refused', r)
    load("[1,2,3].forEach(function(p){s.players[p].among=[[p,p+4,11]]})"); b = button('power'); check('everybody spied on: the power still pays 3 coins', b.startswith('false') and 'Nobody left to spy on. Take 3 coins.' in b, b); pic(c, 'tv_nobody'); tap(c, '#dock [data-k=power]'); check('and does', wait(c, 'GAME.state.players[0].coins===23&&GAME.state.turn===1'), G('S.players[0].coins'))
    # unmasking
    load("s.players[1].among=[[1,4,9]];s.players[1].not=[4,9];s.players[2].among=[[2,4,9]];s.players[2].not=[4]"); check('a Home narrowed down to one is public', c.eval("/Home: /.test(document.getElementById('pl1').innerText)")); tap(c, '#dock [data-k=unmask]'); wait(c, "!!document.querySelector('#dock .person')"); check('it cannot be unmasked for coins', c.eval(NAMES) == 'Priya,Sam', c.eval(NAMES)); check('and the TV says why', c.eval("/everybody knows are not listed/.test(document.getElementById('dock').innerText)")); pic(c, 'tv_unmask')
    check('the rules refuse it too', c.eval("(function(){try{Engine.apply(GAME.state,{t:'unmask',who:1,guess:1});return 'allowed'}catch(e){return 'refused'}})()") == 'refused'); check('two left is still a real guess', G("Engine.apply(S,{t:'unmask',who:2,guess:2}).state.players[0].coins") == 28)
    check('a wrong guess that leaves one ends it', G("(function(){var t=Engine.apply(S,{t:'unmask',who:2,guess:9}).state;return [t.players[0].coins,t.players[2].coins,Engine.suspects(t,2),Engine.unmaskTargets(t,1)]})()") == [16, 24, [2], [0, 3]], G("(function(){var t=Engine.apply(S,{t:'unmask',who:2,guess:9}).state;return [t.players[0].coins,t.players[2].coins,Engine.suspects(t,2),Engine.unmaskTargets(t,1)]})()"))
    load("[1,2,3].forEach(function(p){s.players[p].among=[[p,p+4,11]];s.players[p].not=[p+4,11]})"); b = button('unmask'); check('all known: Unmask is off', b.startswith('true') and 'Nobody left to unmask' in b, b)
    errs = [e for e in c.errors if 'how-to-play' not in e]; check('no errors', not errs, errs[:3])
finally: c.close()
print('PROBLEMS' if Q.bad else 'ALL GOOD'); sys.exit(bool(Q.bad))
