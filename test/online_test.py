"""Online-Test mit lokalem MQTT-Testserver: python3 test/online_test.py [sekunden]
Gastgeber erstellt Partie, Mitspieler tritt per Code bei, beide bereit, Start,
dann spielen Computer für beide; prüft Gleichstand und Fortsetzen nach Neuladen."""
import asyncio, sys, pathlib, subprocess, time
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
URL = (R / 'dist' / 'index.html').as_uri()
SECS = int(sys.argv[1]) if len(sys.argv) > 1 else 40
BIG = len(sys.argv) > 2 and sys.argv[2] == 'big'
SEA = len(sys.argv) > 2 and sys.argv[2] == 'sea'
INIT = "window.IR_BROKERS=['ws://localhost:8765'];try{localStorage.setItem('ir_introSeen','1');localStorage.setItem('ir_music','false');}catch(e){}"

async def page(b, name, w=412, h=915):
    ctx = await b.new_context(viewport={'width': w, 'height': h})
    await ctx.add_init_script(INIT)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(1500)
    await pg.fill('input[placeholder^="Dein Name"]', name)
    return ctx, pg, errs

async def main():
    br = subprocess.Popen([sys.executable, str(R / 'test/mqtt_broker.py')], stdout=subprocess.PIPE)
    time.sleep(1)
    ok = True
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            hc, H, he = await page(b, 'Gastgeber')
            await H.click('text=Neue Partie erstellen', force=True); await H.wait_for_timeout(2500)
            code = (await H.evaluate('location.hash')).split('-')[-1]
            print('Code', code)
            cc, C, ce = await page(b, 'Mitspieler', 1440, 900)
            await C.fill('input[placeholder="ABCD"]', code)
            await C.click('text=Beitreten', force=True); await C.wait_for_timeout(4000)
            joined = await H.evaluate("document.body.innerText.includes('Mitspieler')")
            print('Beitritt beim Gastgeber sichtbar:', joined); ok &= joined
            if SEA:
                await H.click('[data-optchoice=mode][data-v=sea]', force=True); await H.wait_for_timeout(1200)
                await H.click('[data-optchoice=scen][data-v=nebel]', force=True); await H.wait_for_timeout(1200)
            if BIG:
                await H.click('[data-optchoice=size][data-v=big]', force=True); await H.wait_for_timeout(1200)
                for _ in range(3):
                    await H.click('[data-act=addBot]', force=True); await H.wait_for_timeout(900)
            await C.click('text=Ich bin bereit', force=True); await H.wait_for_timeout(2500)
            await H.screenshot(path='shots/online_lobby.png', full_page=True)
            print('Lobby:', (await H.evaluate("document.body.innerText.match(/Spieler \\(\\d\\/\\d\\)[\\s\\S]{0,260}/)?.[0]")))
            await H.click('text=Spiel starten', force=True); await H.wait_for_timeout(4000)
            for pg in (H, C):
                sk = pg.locator('text=Überspringen')
                if await sk.count(): await sk.first.click(force=True)
            await H.wait_for_timeout(1500)
            await H.evaluate("()=>{const s=G.clone(__A.S); s.players.forEach(p=>p.bot=true); s.v++; Net.pushState(__A.gid, s); __T.setState(s);}")
            t = 0
            while t < SECS:
                await H.wait_for_timeout(3000); t += 3
            await H.wait_for_timeout(2000)
            print('Brett', await C.evaluate('__A.S.layout'), 'Spieler', await C.evaluate('__A.S.players.length'))
            hv, cv = await H.evaluate('__A.S.v'), await C.evaluate('__A.S.v')
            same = await H.evaluate('JSON.stringify(__A.S.bld)') == await C.evaluate('JSON.stringify(__A.S.bld)')
            size = await H.evaluate('JSON.stringify(__A.S).length')
            print(f'Version Gastgeber {hv}, Mitspieler {cv}, Bauten gleich: {same}, Zug {await H.evaluate("__A.S.turnNo")}, Spielstand {size//1024} KB')
            ok &= same and abs(hv - cv) <= 1
            await C.reload(); secs = 0; cv2 = None
            while secs < 20 and not cv2:
                await C.wait_for_timeout(1000); secs += 1
                cv2 = await C.evaluate('window.__A && __A.S && __A.S.v')
            await C.wait_for_timeout(1500); cv2 = await C.evaluate('__A.S && __A.S.v'); hv2 = await H.evaluate('__A.S.v')
            print('Wieder verbunden nach', secs, 's')
            print('Nach Neuladen Mitspieler:', cv2, 'Gastgeber:', hv2); ok &= bool(cv2) and abs(hv2 - cv2) <= 2
            await C.screenshot(path='shots/online_C.png'); await H.screenshot(path='shots/online_H.png')
            errs = he + ce
            print('\n'.join(errs[:10]) or 'keine JS-Fehler'); ok &= not errs
            await b.close()
    finally:
        br.terminate()
    print('ONLINE OK' if ok else 'ONLINE FEHLER'); sys.exit(0 if ok else 1)
asyncio.run(main())
