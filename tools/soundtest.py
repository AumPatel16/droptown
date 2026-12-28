"""Checks the sound panel by measuring what the page really sends to the speakers. Usage: python3 tools/soundtest.py [screenshot folder]"""
import json, math, os, pathlib, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from chrome import Chrome
root = pathlib.Path(__file__).resolve().parent.parent; out = sys.argv[1] if len(sys.argv) > 1 else ''; bad = []
TAP = '''(function(){var real=AudioNode.prototype.connect;AudioNode.prototype.connect=function(d){if(d instanceof AudioDestinationNode&&!window.EAR){var a=window.EAR=this.context.createAnalyser();a.fftSize=2048;real.call(this,a);window.CTX=this.context}return real.apply(this,arguments)};
window.LISTEN=async function(ms){var x=new Float32Array(2048),e=0,n=0,p=0,t=performance.now();while(performance.now()-t<ms){EAR.getFloatTimeDomainData(x);for(var i=0;i<2048;i++){e+=x[i]*x[i];p=Math.max(p,Math.abs(x[i]))}n+=2048;await new Promise(r=>setTimeout(r,40))}return [10*Math.log10(e/n+1e-12),p]}})()'''
def check(name, ok, info=''):
    print(('ok    ' if ok else 'WRONG ') + name + ('  ' + str(info) if info != '' else ''), flush=True); ok or bad.append(name)
c = Chrome(1920, 1080); c.call('Page.addScriptToEvaluateOnNewDocument', source=TAP); url = (root / 'index.html').as_uri()
def pic(n):
    if out: time.sleep(.5); c.shot('%s/%s.png' % (out, n))
def click(sel): r = c.eval("(function(){var b=document.querySelector(%s);if(!b)return null;var r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()" % json.dumps(sel)); assert r, sel; mouse(*r)
def mouse(x, y):
    for k in ('mousePressed', 'mouseReleased'): c.call('Input.dispatchMouseEvent', type=k, x=x, y=y, button='left', clickCount=1)
def slide(k, v): r = c.eval("(function(){var r=document.getElementById('v-%s').getBoundingClientRect();return [r.x,r.width,r.y+r.height/2,parseFloat(getComputedStyle(document.documentElement).fontSize)*4]})()" % k); mouse(r[0] + r[3] / 2 + (r[1] - r[3]) * v / 100, r[2])
def key(k, code): [c.call('Input.dispatchKeyEvent', type=t, key=k, code=code, windowsVirtualKeyCode=ord(k.upper()) if len(k) == 1 else 39) for t in ('rawKeyDown', 'keyUp')]
def level(ms=1500): return c.eval('LISTEN(%d)' % ms)
def title():
    c.goto(url, .4)
    for _ in range(60):
        if c.eval("!!document.querySelector('[data-sound]')"): return
        time.sleep(.1)
try:
    title(); pic('p_title'); click('[data-sound]'); time.sleep(.3); pic('p_panel'); time.sleep(1.2); normal = level(3500); check('music plays at the start', normal[0] > -45, '%.0f dB' % normal[0])
    names = c.eval('Sound.tracks.map(t=>t.id)')
    for n in names:
        click('[data-t="%s"]' % n); time.sleep(1.4 if n != 'drift' else 2.6); a = level(1700); check('%s plays' % n, c.eval('Sound.playing()') == n and a[0] > normal[0] - 9 and c.eval("document.querySelector('[data-t=%s]').getAttribute('aria-pressed')" % n) == 'true', '%.0f dB' % a[0])
    click('[data-t="arcade"]'); time.sleep(1.2); a = level(2000)
    slide('music', 30); time.sleep(.5); b = level(2000); slide('music', 100); time.sleep(.5); d = level(2000); check('the music slider works', c.eval('Sound.vol.music') == 100 and b[0] < a[0] - 9 and d[0] > a[0] + 3, 'at 30: %.0f, at 70: %.0f, at 100: %.0f dB, peak %.2f' % (b[0], a[0], d[0], d[1]))
    slide('music', 0); time.sleep(1); z = level(1000); check('0 is silent', z[0] < -90, '%.0f dB' % z[0]); pic('p_off')
    slide('music', 70); time.sleep(.6); a = level(1500); check('it comes back at once', a[0] > -40, '%.0f dB' % a[0]); slide('music', 0); time.sleep(.8)
    def bang(v): slide('fx', v); time.sleep(.7); c.eval("Sound.play('anvil')"); return level(900)
    e = [bang(v) for v in (0, 30, 70, 100)]; check('the effects slider works', e[0][0] < -90 and e[1][0] < e[2][0] - 6 and e[3][0] > e[2][0] + .5 and e[3][1] < 1, ', '.join('%.0f' % x[0] for x in e) + ' dB at 0, 30, 70, 100; peak %.2f' % e[3][1])
    slide('fx', 50); click('[data-m="video"]'); check('mute works', c.eval('Sound.vol.video') == 0); click('[data-m="video"]'); slide('video', 40); check('unmute works', c.eval('Sound.vol.video') == 40)
    c.eval("document.getElementById('v-fx').focus()"); key('ArrowRight', 'ArrowRight'); check('arrow keys move a slider', c.eval('Sound.vol.fx') == 55, c.eval('Sound.vol.fx'))
    slide('music', 60); click('#modal [data-k=x]'); check('the panel closes and the title is still there', c.eval("!document.getElementById('modal').className&&!!document.querySelector('.logo')"))
    title(); check('choices survive a reload', c.eval('[Sound.track,Sound.vol.music,Sound.vol.fx,Sound.vol.video]') == ['arcade', 60, 55, 40], c.eval('[Sound.track,Sound.vol]'))
    key('m', 'KeyM'); time.sleep(.2); check('M switches the music off', c.eval('Sound.vol.music') == 0); key('m', 'KeyM'); check('and on again', c.eval('Sound.vol.music') == 60)
    click('[data-k=play]'); time.sleep(.4); check('the video uses its own volume', abs(c.eval("document.getElementById('video').volume") - .4) < .01); time.sleep(.5); check('and the music waits meanwhile', level(500)[0] < -60); click('#skip'); time.sleep(.6)
    c.eval("[...'ABC'].forEach(n=>document.getElementById('screen').add(n,true))"); pic('p_lobby'); click('[data-a=sound]'); time.sleep(.2); click('[data-t=mix]'); m0 = c.eval('Sound.playing()'); check('Surprise me starts something else', m0 != 'arcade', m0); click('#modal [data-k=x]'); check('the lobby is still there', c.eval("document.querySelectorAll('.seat').length") >= 3)
    c.eval("World.speed=40;window.H=[];document.querySelector('[data-len=\"5\"]').click();document.querySelector('[data-a=start]').click();var lr=0;setInterval(function(){var s=GAME.state;if(s&&s.round!==lr){lr=s.round;setTimeout(function(){H.push([s.round,Sound.playing()])},60)}},20)")
    t = time.time()
    while time.time() - t < 60 and not c.eval("window.GAME_OVER>0"): time.sleep(.3)
    h = [x[1] for x in c.eval('H') if x[0]]; check('a new track every round', len(h) == 5 and all(a != b for a, b in zip(h, h[1:])), h)
    c.eval("World.speed=1"); time.sleep(2.5); check('the final screen is calm and wide again', c.eval("!document.body.classList.contains('playing')")); pic('p_final')
    errs = [e for e in c.errors if 'how-to' not in e]; check('no errors', not errs, errs[:3] or '')
finally: c.close()
print('\nALL GOOD' if not bad else '\n%d PROBLEMS: %s' % (len(bad), bad)); sys.exit(bool(bad))
