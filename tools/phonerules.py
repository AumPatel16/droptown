"""Checks exactly what the phones may and may not do, with the TV page and real phone pages. Usage: python3 tools/phonerules.py [screenshot folder]"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phonetest as P
from chrome import Chrome
out = sys.argv[1] if len(sys.argv) > 1 else ''; bad = []
def check(name, ok, info=''):
    print(('ok    ' if ok else 'WRONG ') + name + ('' if ok else '  ' + json.dumps(info)[:600]), flush=True)
    if not ok: bad.append(name)
def tap(t, sel): return t.eval("(function(){var b=document.querySelector(%s);if(!b||b.disabled)return false;b.click();return true})()" % json.dumps(sel))
def pic(t, name):
    if out: time.sleep(.3); t.shot('%s/%s.png' % (out, name))
def wait(t, js, secs=8):
    end = time.time() + secs
    while time.time() < end:
        if t.eval(js): return True
        time.sleep(.08)
    return False

PORT = 4860; srv, tv = P.server(PORT); c = Chrome(1920, 1080); pc = Chrome(400, 760)
try:
    ps = P.table(c, pc, tv, 5, 4, 0, 4); A, B, C, D = ps; G = lambda js: c.eval('(function(){var S=GAME.state;return %s})()' % js)
    pic(c, 'tv_lobby'); pic(A, 'ph_lobby')
    # a taken name
    X = pc.phone(); X.goto(c.eval('Phones.url()'), .4); wait(X, "!!document.getElementById('nm')"); pic(X, 'ph_join')
    X.eval("document.getElementById('nm').value='maya'; document.querySelector('#jf button').click()"); check('a taken name is refused', wait(X, "/already joined/.test(document.body.innerText)") and not X.eval('PHONE.view.name'))
    c.eval("window.TEST_VOTE=60000;window.TEST_SEED=21;World.speed=25;document.querySelector('[data-a=start]').click()")
    check('cards arrive on phones', all(wait(t, "PHONE.view&&PHONE.view.stage==='cards'&&!!PHONE.view.card") for t in ps)); pic(c, 'tv_cards')
    A.eval("document.querySelector('[data-tab=card]').click()"); pic(A, 'ph_card_shut')
    def finger(t, kind, js): p = t.eval("(function(){var r=%s.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()" % js) if js else None; t.call('Input.dispatchTouchEvent', type=kind, touchPoints=[{'x': p[0], 'y': p[1]}] if p else [])
    H = "document.getElementById('hold')"; OPEN = "/Your Home/.test(document.getElementById('hold').innerText)"
    finger(A, 'touchStart', H); check('a finger opens the card', wait(A, OPEN, 2)); pic(A, 'ph_card_open'); finger(A, 'touchEnd', ''); check('lifting it hides the card', wait(A, '!' + OPEN, 1))
    finger(A, 'touchStart', H); wait(A, OPEN, 2); A.call('Input.dispatchTouchEvent', type='touchMove', touchPoints=[{'x': 200, 'y': 40}]); finger(A, 'touchEnd', ''); check('also after sliding off it', wait(A, '!' + OPEN, 1))
    finger(A, 'touchStart', H); wait(A, OPEN, 2); finger(A, 'touchCancel', ''); check('also when a call interrupts', wait(A, '!' + OPEN, 1))
    S = c.eval('GAME.state'); names = c.eval('GAME.state.board.map(k=>Engine.DISTRICTS[k].name)')
    for i, t in enumerate(ps):
        v = t.eval('PHONE.view'); me = S['players'][i]; check('%s sees the right card' % v['name'], v['card']['home']['name'] == names[me['home']] and v['card']['rival']['name'] == names[me['rival']] and v['char']['id'] == me['char'], [v['card'], me])
        j = json.dumps({**v, 'card': 0, 'char': 0}); check('%s sees no one else’s secrets' % v['name'], '"home"' not in j and '"rival": ""' in j and all(q['char'] == '' for q in v['players']) and all(len(q['homes']) == 12 for q in v['players']), j[:300])
    check('no gifts before the start', not A.eval('PHONE.view.dealsOpen'))
    # to the first vote: the TV clicks through the turns
    c.eval((P.root / 'sim/monkey.js').read_text()); c.eval("window.STOP=function(s){return s.phase==='vote'&&!!GAME.ballot};(function(){var g=GAME.start})();MONKEY(5,1)")
    c.eval("setInterval(function(){['bDeal','bMenu','bUndo'].forEach(function(i){var b=document.getElementById(i);if(b&&!window.FREE)b.disabled=true})},20)")
    ok = wait(c, "!!MLOG.stopped", 45); check('reached a vote', ok, G("[S.phase,S.round]"))
    for t in ps: wait(t, "!!(PHONE.view.ballot)")
    N = G('S.nominees'); check('nothing is picked at the start', all(t.eval('PHONE.view.ballot.vote') is None and t.eval("document.querySelectorAll('.vote[aria-pressed=true]').length") == 0 for t in ps)); pic(A, 'ph_vote_empty'); time.sleep(.5); pic(c, 'tv_vote')
    # A votes, B changes, C picks nothing, D takes it back
    tap(A, '[data-vote="%d"]' % N[0]); tap(B, '[data-vote="%d"]' % N[1]); time.sleep(.2); tap(B, '[data-vote="%d"]' % N[2]); tap(D, '[data-vote="%d"]' % N[0]); time.sleep(.2); tap(D, '[data-vote="%d"]' % N[0]); time.sleep(.6)
    got = c.eval('GAME.ballot.votes'); check('the TV has the last pick of each phone', got == {'0': N[0], '1': N[2], '3': None}, got); pic(A, 'ph_vote_picked'); pic(c, 'tv_vote2')
    # B gives coins to C during the vote: the vote stays on screen
    b0 = G('S.players.map(p=>p.coins)'); tap(B, '[data-tab=deal]'); time.sleep(.2); pic(B, 'ph_deal'); tap(B, '[data-to="2"]'); tap(B, '[data-do=deal]'); wait(c, "GAME.state.players[2].coins===%d" % (b0[2] + 1)); b1 = G('S.players.map(p=>p.coins)')
    check('a gift crosses during the vote', b1[1] == b0[1] - 1 and b1[2] == b0[2] + 1, [b0, b1]); check('and the vote screen stays', c.eval("/Which one do we drop|Opposite Day/.test(document.getElementById('stage').innerText)")); pic(c, 'tv_gift')
    # secret deal: A pays C if the district A votes for falls
    tap(A, '[data-tab=deal]'); tap(A, '[data-dk=secret]'); tap(A, '[data-to="2"]'); A.eval("var s=document.querySelector('[data-dd]');s.value='%d';s.dispatchEvent(new Event('change',{bubbles:true}))" % N[2]); pic(A, 'ph_deal_secret'); tap(A, '[data-do=deal]')
    check('the offer reaches C', wait(C, "PHONE.view.offers.length===1")); tap(C, '[data-tab=deal]'); pic(C, 'ph_offer'); check('B sees nothing of it', B.eval("PHONE.view.offers.length+PHONE.view.deals.length") == 0)
    tap(C, '[data-ans]'); check('the deal is struck', wait(c, "GAME.state.deals.length===1")); check('both see it', wait(A, "PHONE.view.deals.length===1") and wait(C, "PHONE.view.deals.length===1")); check('B still sees nothing', B.eval("PHONE.view.deals.length") == 0); pic(c, 'tv_deal')
    # clue page and city page
    tap(C, '[data-tab=clues]'); pic(C, 'ph_clues'); tap(C, '[data-tab=city]'); pic(C, 'ph_city'); tap(C, '[data-tab=now]')
    # the TV page reloads in the middle of the vote
    c.call('Page.reload'); time.sleep(.5); P.until(c, "!!document.querySelector('[data-k=resume]')"); c.eval("window.TEST_VOTE=5000;window.TEST_TRICK=2500;World.speed=25;document.querySelector('[data-k=resume]').click()")
    check('after the TV reloads, phones are back in the vote', all(wait(t, "!!PHONE.view.ballot&&!PHONE.view.ballot.closed&&PHONE.view.ballot.vote===null") for t in ps), [t.eval('PHONE.view.ballot') for t in ps]); check('the deal survived', G('S.deals.length') == 1)
    bid = c.eval('GAME.ballot.id')
    for t in ps: tap(t, '[data-tab=now]')
    tap(A, '[data-vote="%d"]' % N[2]); tap(B, '[data-vote="%d"]' % N[2]); time.sleep(.3)
    # one player has no phone: the TV asks for that vote after the time is up
    check('votes lock when the time is up', wait(c, "GAME.ballot&&GAME.ballot.closed", 9)); time.sleep(.1); wait(D, "/locked/i.test(document.getElementById('main').innerText)"); pic(D, 'ph_locked')
    wait(c, "GAME.ballot&&GAME.ballot.closed", 4)
    A.eval("window.L=1"); late = A.eval("(async function(){var tok=localStorage.getItem(Object.keys(localStorage).filter(k=>/seat/.test(k))[0]),room=location.hash.slice(1);var r=await fetch('net/pub',{method:'POST',headers:{'X-Droptown':'1'},body:JSON.stringify({t:room+'/up',m:JSON.stringify({k:'vote',tok:tok,i:Date.now()+5e8,b:%s,d:%d})})});return r.status})()" % (json.dumps(bid), N[0])); time.sleep(.4)
    v = c.eval('GAME.ballot&&GAME.ballot.votes'); check('a vote after the bell changes nothing', late == 200 and (v is None or v['0'] == N[2]), [late, v])
    ok = wait(c, "!!document.querySelector('[data-done]')", 8); check('the TV asks the player without a phone', ok); pic(c, 'tv_hand'); tap(c, '[data-done]')
    ok = wait(c, "GAME.state.votes&&GAME.state.phase!=='vote'", 5); check('votes counted as picked, empty ones not counted', G('S.votes') == [N[2], N[2], None, None, None], G('S.votes')); c0 = G('S.players.map(p=>p.coins)')
    check('last tricks', wait(c, "/last tricks/.test(document.getElementById('stage').innerText)", 8) or G("S.phase") != 'reveal', G('S.phase')); pic(c, 'tv_reveal'); [pic(t, 'ph_trick') for t in ps if t.eval('PHONE.view.trick')]
    c.eval("window.DROP=setInterval(function(){var b=document.querySelector('#stage [data-k=drop]');if(b)b.click()},300)"); fell = wait(c, "GAME.state.fallen.length===1", 25); check('the district falls', fell and G('S.fallen[0]') == N[2], G('[S.phase,S.fallen]'))
    paid = [e for e in [G('S.deals')]]; check('deals are settled', G('S.deals.length') == 0, paid)
    # somebody else takes over Maya: the first phone is out, the TV says so
    X.eval("window.confirm=function(){return true}"); wait(X, "!!document.querySelector('[data-claim]')"); tap(X, '[data-claim="0"]'); check('taking over a name works and is announced', wait(X, "PHONE.view.name==='Maya'") and wait(A, "!PHONE.view.name") and wait(c, "/moved to another phone|is on the phone/.test(document.getElementById('toasts').innerText)", 2)); pic(A, 'ph_out')
    # the computer's server stops and starts again
    srv.terminate(); srv.wait(); time.sleep(1); srv, tv2 = P.server(PORT); check('phones come back after the server restarts', tv2 == tv and wait(B, "document.getElementById('net').hidden", 25)); b = G('S.players.map(p=>p.coins)')
    errs = [e for t in [c] + ps + [X] for e in t.errors if not any(k in e for k in ('how-to-play', 'favicon', 'navigator.vibrate', 'ERR_'))]; check('no errors', not errs, errs[:4])
finally: c.close(); pc.close(); srv.terminate()
print('\nALL GOOD' if not bad else '\n%d PROBLEMS' % len(bad)); sys.exit(bool(bad))
