"""App-Installation, Offline-Start, Update, Zugsignal, Bildschirm an: python3 test/app_test.py"""
import asyncio, sys, pathlib, json, shutil, tempfile, threading, functools, http.server
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
W = pathlib.Path(tempfile.mkdtemp()) / 'inselreich'; W.mkdir()
for f in ['index.html', 'version.json', 'sw.js', 'manifest.webmanifest']: shutil.copy(R / f, W / f)
shutil.copytree(R / 'icons', W / 'icons')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('localhost', 0), functools.partial(H, directory=str(W.parent))); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://localhost:{srv.server_port}/inselreich/'
INIT = """try{localStorage.setItem('ir_introSeen','1');localStorage.setItem('ir_music','false')}catch(e){}
window.__vib=[];Object.defineProperty(navigator,'vibrate',{configurable:true,value:p=>{const s=window.__A&&__A.S;__vib.push(s.phase+(s.phase==='turn'?s.turnNo:s.setup.i));return true}});
window.__wl=0;Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async()=>{__wl++;const l=new EventTarget();l.release=async()=>{__wl--;l.dispatchEvent(new Event('release'))};return l}}});"""
bad = []
def want(c, m): print(('  ok  ' if c else '  FEHLER ') + m); c or bad.append(m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        c = await b.new_context(viewport={'width': 375, 'height': 812}, is_mobile=True, has_touch=True)
        await c.add_init_script(INIT); g = await c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
        await g.goto(URL); await g.evaluate("navigator.serviceWorker.ready"); await g.wait_for_timeout(1500)
        cdp = await c.new_cdp_session(g)
        m = await cdp.send('Page.getAppManifest'); want(m['url'].endswith('manifest.webmanifest') and not m['errors'], f'Manifest gültig {m["errors"]}')
        ie = await cdp.send('Page.getInstallabilityErrors'); ie = [e['errorId'] for e in ie['installabilityErrors'] if e['errorId'] != 'in-incognito']; want(not ie, f'installierbar {ie}')
        want(await g.evaluate("(async()=>!!(await caches.match(location.href)))()"), 'Spiel gespeichert')
        # neue Version online
        t = (W / 'index.html').read_text(encoding='utf-8'); cur = json.loads((W / 'version.json').read_text())['v']
        (W / 'index.html').write_text(t.replace(f"APP_VERSION = '{cur}'", "APP_VERSION = '9.9.9'"), encoding='utf-8'); (W / 'version.json').write_text('{"v":"9.9.9"}')
        await g.reload(); await g.wait_for_timeout(800); want(await g.evaluate('IR_VERSION') == '9.9.9', 'neue Version wird beim nächsten Start geladen')
        # offline
        await c.set_offline(True); srv.shutdown(); srv.server_close()
        await g.reload(); await g.wait_for_timeout(1500); want(await g.evaluate('IR_VERSION') == '9.9.9', 'startet ohne Internet')
        await g.goto(URL + '#spiel-ABCD'); await g.reload(); await g.wait_for_timeout(600); await g.goto(URL); await g.reload(); await g.wait_for_timeout(800)
        await g.click('[data-act=quickBot]', force=True); await g.wait_for_timeout(1500)
        k = g.locator('text=Überspringen')
        if await k.count(): await k.first.click(force=True)
        await g.wait_for_timeout(800); want(await g.evaluate('__wl') == 1, 'Bildschirm bleibt an')
        await g.evaluate("""()=>{window.__bell=0;const o=AudioContext.prototype.createOscillator;AudioContext.prototype.createOscillator=function(){__bell++;return o.call(this)}}""")
        # menschlicher Platz: auf den eigenen Zug spielen, dann einmal weitergeben
        r = await g.evaluate("""async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms));let n=0;const me=__A.S.players.findIndex(p=>!p.bot);const out=[];
          for(;n<900;n++){const s=__A.S;if(s.phase==='turn'&&s.turnNo>=4&&s.cur===me)break;const a=G.actor(s);if(a===me){try{__T.setState(G.apply(s,a,BOT.act(s,a),Date.now()))}catch(e){}}await w(a===me?900:60)}
          return {ph:__A.S.phase,turn:__A.S.turnNo,mine:__A.S.cur===me,vib:__vib.length}}""")
        await g.wait_for_timeout(9000); print('  Signale bei', await g.evaluate('__vib')); vib, bell = await g.evaluate('[__vib.length,__bell]')
        want(r['ph'] == 'turn' and r['mine'], f'offline gegen Computer gespielt {r}'); want(vib >= 2 and bell > 0, f'Signal: {vib}× vibriert, Töne {bell}'); want(vib <= 5, 'nicht zu oft')
        v0 = vib; await g.wait_for_timeout(3000); want(await g.evaluate('__vib.length') == v0, 'keine Wiederholung im selben Zug')
        await g.evaluate("()=>{const x=document.querySelector('#pass');if(x)x.remove()}")
        await g.locator('[data-act=menu]:visible').first.click(force=True); await g.wait_for_timeout(300)
        want(await g.locator('[data-act=install]').count() == 1, 'Knopf im Menü'); await g.screenshot(path='shots/app_menu.png')
        await g.click('[data-act=install]', force=True); await g.wait_for_timeout(300); await g.screenshot(path='shots/app_install.png')
        want('Als App installieren' in await g.inner_text('body'), 'Anleitung öffnet')
        await g.click('[data-act=close]', force=True); await g.wait_for_timeout(300); await g.screenshot(path='shots/app_spiel.png')
        await g.evaluate("()=>{document.querySelector('[data-act=menu]').click()}"); await g.wait_for_timeout(200)
        await g.locator('.foot [data-act=home]').first.click(force=True); await g.wait_for_timeout(500); want(await g.evaluate('__wl') == 0, 'auf der Startseite darf der Bildschirm wieder ausgehen')
        want(not errs, f'keine JS-Fehler {errs[:3]}'); await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
