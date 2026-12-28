"""Checks that every secret character can be found and used at the right moment, on phones and on the TV. Usage: python3 tools/phonechar.py [screenshot folder]"""
import json, os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phonetest as P, phonedice as Q
from phonedice import check, tap, pic, wait, load, TURN
from chrome import Chrome
SHOWN = "(function(){var b=document.querySelector('#main [data-do=openchar]');return !!b&&!b.disabled})()"
TEXT = "document.getElementById('main').innerText"; FIRST = "document.querySelector('#nav [aria-current=true]').dataset.tab==='now'"; ROLL = "!!document.querySelector('[data-do=roll]')"
HOUSES = "s.districts.forEach(function(d){d.houses=[];d.alive=true});s.districts[2].houses=[0,1];s.districts[5].houses=[2];"
NOHOUSE = "s.districts.forEach(function(d){d.houses=[]});"
def char(p, id): return "s.players[%d].char='%s';" % (p, id)
def choose(t, sel, v): t.eval("(function(){var s=document.querySelector('[data-sel=%s]');s.value='%s';s.dispatchEvent(new Event('change',{bubbles:true}))})()" % (sel, v))
def quiet(c, phase): return wait(c, "GAME.state.phase==='%s'&&!GAME.busy" % phase)

def smuggler(c, ps, G):
    A, B, C, D = ps
    load(c, TURN + HOUSES + char(0, 'smuggler') + char(1, 'smuggler') + "s.phase='roll'"); check('the Smuggler sees the button before rolling', wait(A, ROLL) and wait(A, SHOWN) and A.eval(FIRST)); pic(A, 'ph_roll')
    check('without naming the character', not A.eval("/smuggler/i.test(%s)" % TEXT)); check('a Smuggler whose turn it is not sees none', not B.eval(SHOWN)); check('and neither does anybody else', not C.eval(SHOWN) and not D.eval(SHOWN)); check('the TV gives nothing away', not c.eval("!!document.getElementById('bChar')||/smuggler/i.test(document.body.innerText)"))
    tap(A, '[data-do=openchar]'); check('it opens right there', wait(A, "!!document.querySelector('[data-sel=h]')") and A.eval(FIRST)); pic(A, 'ph_pick'); check('nothing to confirm yet', not tap(A, '[data-do=char]')); tap(A, '[data-do=shutchar]'); check('Not now goes back to the dice', wait(A, ROLL)); tap(A, '[data-do=openchar]')
    choose(A, 'h', '0'); choose(A, 'to', '7'); pic(A, 'ph_picked'); check('house and place chosen', tap(A, '[data-do=char]')); check('the house moves and 4 coins arrive', wait(c, "GAME.state.players[0].charUsed&&!GAME.busy") and G('[S.districts[2].houses,S.districts[7].houses,S.players[0].coins]') == [[1], [0], 24], G('[S.districts[2].houses,S.districts[7].houses,S.players[0].coins]'))
    check('then the player still rolls', wait(A, ROLL) and tap(A, '[data-do=roll]') and quiet(c, 'split')); check('and the button is gone for good', wait(A, '!!PHONE.view.dice') and not A.eval(SHOWN))
    load(c, TURN + HOUSES + char(0, 'smuggler') + "s.phase='roll';s.round=s.rounds"); wait(A, ROLL); check('the last round says so', wait(A, "/Last round/.test(%s)" % TEXT)); tap(A, '[data-do=roll]'); quiet(c, 'split'); check('the button is next to the dice', wait(A, '!!PHONE.view.dice&&' + SHOWN)); pic(A, 'ph_rolled')
    tap(c, '#dock [data-k="0"]'); quiet(c, 'act'); check('and after landing', wait(A, '!PHONE.view.dice&&' + SHOWN)); pic(A, 'ph_landed'); tap(A, '[data-do=openchar]'); choose(A, 'h', '2'); choose(A, 'to', '3'); tap(A, '[data-do=char]'); check('it works after landing too', wait(c, "GAME.state.players[0].charUsed&&!GAME.busy") and G('S.districts[3].houses') == [2] and G("S.phase") == 'act')
    # too late, and what happens to a half-made choice
    load(c, TURN + HOUSES + char(0, 'smuggler') + "s.phase='act';s.done=[];s.dbl=false"); wait(A, SHOWN); tap(A, '[data-do=openchar]'); choose(A, 'h', '0'); tap(c, '#dock [data-k=busk]'); check('a turn that ends too soon is explained', wait(A, "/came too late/.test(%s)" % TEXT)); pic(A, 'ph_late'); check('and nothing was used', not G('S.players[0].charUsed'))
    load(c, TURN + HOUSES + char(0, 'smuggler') + "s.phase='act';s.dbl=true;s.done=[];s.players[0].pos=1"); wait(A, SHOWN); tap(A, '[data-do=openchar]'); choose(A, 'h', '2'); tap(c, '#dock [data-k=build]'); check('when the houses change, the choice starts again', wait(c, "GAME.state.done.length===1&&!GAME.busy") and wait(A, "PHONE.view.char.can&&PHONE.view.char.can.list.length===4") and A.eval("document.querySelector('[data-sel=h]').value") == '')
    load(c, TURN + NOHOUSE + char(0, 'smuggler') + char(1, 'smuggler') + "s.phase='roll'"); check('no houses: the phone says why', wait(A, ROLL) and wait(A, "/needs a house to move/.test(%s)" % TEXT) and not A.eval(SHOWN)); pic(A, 'ph_nohouse'); check('only to the player whose turn it is', not B.eval("/needs a house/.test(%s)" % TEXT)); tap(A, '[data-tab=card]'); check('also on the Card page', wait(A, "/needs a house to move/.test(%s)" % TEXT))

def others(c, ps, G):
    A, B, C, D = ps
    load(c, TURN + HOUSES + char(0, 'saboteur') + "s.phase='roll'"); check('the Saboteur sees the button', wait(A, ROLL) and wait(A, SHOWN)); tap(A, '[data-do=openchar]'); choose(A, 'x', '4'); tap(A, '[data-do=char]'); check('and the anvil lands', wait(c, "GAME.state.districts[4].anvil===3&&!GAME.busy"))
    load(c, TURN + HOUSES + char(0, 'mayor') + char(1, 'ghost') + "s.phase='roll'"); wait(A, ROLL); check('a character for after the vote has no button now', not A.eval(SHOWN)); tap(A, '[data-tab=card]'); check('and the Card page says what to expect', wait(A, "/a button also appears/.test(%s)" % TEXT)); pic(A, 'ph_card')
    VOTE = TURN + HOUSES + "s.phase='reveal';s.nominees=[2,5,8];s.votes=[2,2,5,5,8];s.powers=[1,1,1,1,1];s.cut={};s.bonus={};s.bets={};s.players[0].home=1;s.players[0].rival=4;"
    if G('Array.isArray(S.cut)'): VOTE = VOTE.replace('s.cut={}', 's.cut=[]')
    for id, steps, done in (('mayor', [], "S.bonus[2]===2"), ('agent', [], "S.players[0].home===4&&S.players[0].rival===1"), ('judge', ['[data-pc=x][data-v="2"]'], "S.cut[2]===true&&S.players[0].coins===24"), ('ghost', ['[data-pc=who][data-v="2"]', '[data-pc=to][data-v="8"]'], "S.votes[2]===8")):
        load(c, VOTE + char(0, id), 'window.TEST_TRICK=20000;World.speed=2'); check('after the vote the %s is asked' % id, wait(A, "!!PHONE.view.trick&&!!document.querySelector('[data-do=char]')") and A.eval(FIRST), A.eval(TEXT)[:200]); [tap(A, x) for x in steps]; check('and it works', tap(A, '[data-do=char]') and wait(c, "(function(){var S=GAME.state;return %s})()" % done, 5), G('[S.phase,S.votes,S.cut,S.bonus]'))
    # a player without a phone uses the TV
    HAND = "s.order=[4,0,1,2,3];s.turn=0;s.players.forEach(function(p){p.coins=20;p.char='tycoon'});" + HOUSES; B_ = "document.querySelector('#dock #bChar')"
    for id in ('smuggler', 'gambler', 'ghost'): load(c, HAND + char(4, id) + "s.phase='roll'"); check('on the TV the %s has the same button' % id, wait(c, '!!' + B_)); id == 'smuggler' and pic(c, 'tv_roll')
    load(c, HAND + char(4, 'smuggler') + "s.phase='split';s.dice=[3,5];s.dbl=false"); check('while choosing where to fly', wait(c, '!!' + B_)); pic(c, 'tv_split'); tap(c, '#dock [data-k="0"]'); quiet(c, 'act'); check('and after landing', wait(c, '!!' + B_)); pic(c, 'tv_act'); tap(c, '#bChar')
    wait(c, "/which house/.test(document.getElementById('modal').innerText)"); tap(c, '#modal [data-k="0"]'); wait(c, "/which district/.test(document.getElementById('modal').innerText)"); pic(c, 'tv_pick'); tap(c, '#modal [data-k="0"]'); check('the house moves from the TV', wait(c, "GAME.state.players[4].charUsed&&GAME.state.players[4].coins>=24&&!GAME.busy")); check('the turn goes on, without the button', wait(c, "!!document.querySelector('#dock [data-k=busk]')") and not c.eval('!!' + B_) and tap(c, '#dock [data-k=busk]') and wait(c, 'GAME.state.turn===1'))
    load(c, HAND + char(4, 'smuggler') + NOHOUSE + "s.phase='roll'"); wait(c, '!!' + B_); tap(c, '#bChar'); check('no houses: the TV explains', wait(c, "/needs a house to move/.test(document.getElementById('modal').innerText)")); tap(c, '#modal [data-k=x]'); check('and the turn goes on', wait(c, "!document.getElementById('modal').className") and tap(c, '#dock [data-k=go]') and wait(c, "GAME.state.phase==='split'"))

def one(name, port):
    srv, tv = P.server(port); c = Chrome(1920, 1080); pc = Chrome(400, 760)
    try:
        ps = P.table(c, pc, tv, 5, 4, 0, 4); G = lambda js: c.eval('(function(){var S=GAME.state;return %s})()' % js)
        c.eval("window.TEST_SEED=21;World.speed=25;document.querySelector('[data-a=start]').click()"); wait(c, "!!GAME.state&&GAME.state.phase==='round'"); {'smuggler': smuggler, 'others': others}[name](c, ps, G)
        errs = [e for t in [c] + ps for e in t.errors if not any(k in e for k in ('how-to-play', 'favicon', 'navigator.vibrate', 'ERR_'))]; check('no errors', not errs, errs[:4])
    finally: c.close(); pc.close(); srv.terminate()
    sys.exit(bool(Q.bad))

if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == '--one': Q.out = sys.argv[3] if len(sys.argv) > 3 else ''; one(sys.argv[2], {'smuggler': 4940, 'others': 4960}[sys.argv[2]])
    jobs = [subprocess.Popen([sys.executable, __file__, '--one', n] + sys.argv[1:2], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True) for n in ('smuggler', 'others')]; texts = [p.communicate()[0] for p in jobs]
    print('\n'.join(texts)); fail = any([p.returncode for p in jobs]); print('PROBLEMS' if fail else 'ALL GOOD'); sys.exit(fail)
