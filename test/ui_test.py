"""Oberflächentest: python3 test/ui_test.py [sekunden] [breitexhöhe ...]
Startet ein lokales Spiel, lässt alle Plätze vom Computer spielen, prüft JS-Fehler,
waagrechtes Überlaufen und macht Screenshots in shots/."""
import asyncio, sys, pathlib, json
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
URL = (R / 'dist' / 'index.html').as_uri()
SECS = int(sys.argv[1]) if len(sys.argv) > 1 else 40
SIZES = sys.argv[2:] or ['375x812', '412x915', '768x1024', '1024x768', '1440x900']
INIT = "try{localStorage.setItem('ir_introSeen','1');localStorage.setItem('ir_music','false');}catch(e){}"

async def run(b, size, extra_init=''):
    w, h = map(int, size.split('x'))
    mobile = w < 768
    ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    await ctx.add_init_script(INIT + extra_init)
    pg = await ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and 'ERR_' not in m.text and 'net::' not in m.text and 'WebSocket' not in m.text else None)
    await pg.goto(URL)
    await pg.wait_for_timeout(800)
    tag = size
    await pg.screenshot(path=f'shots/{tag}_home.png')
    await pg.fill('input[placeholder^="Dein Name"]', 'Testerin')
    await pg.click('text=Schnellstart gegen 2 Computer', force=True)
    await pg.wait_for_timeout(1500)
    sk = pg.locator('text=Überspringen')
    if await sk.count(): await sk.first.click(force=True)
    await pg.wait_for_timeout(800)
    await pg.evaluate("()=>{const s=G.clone(__A.S); s.players.forEach(p=>p.bot=true); __T.setState(s);}")
    shots = 0; t = 0; problems = set()
    while t < SECS:
        await pg.wait_for_timeout(2000); t += 2
        info = await pg.evaluate("""()=>({ph:__A.S&&__A.S.phase, turn:__A.S&&__A.S.turnNo,
            over: document.documentElement.scrollWidth > innerWidth + 1,
            clipped: [...document.querySelectorAll('#actions button span, .pchip .nm')].filter(e=>e.offsetParent && e.scrollWidth>e.clientWidth+1 && getComputedStyle(e).textOverflow!=='ellipsis').map(e=>e.textContent).slice(0,4)})""")
        if info['over']: problems.add('waagrechter Überlauf')
        for c in info['clipped']: problems.add('abgeschnitten: ' + c)
        if t % 10 == 0 and shots < 4:
            await pg.screenshot(path=f'shots/{tag}_game{shots}.png'); shots += 1
        if info['ph'] == 'end': break
    await pg.screenshot(path=f'shots/{tag}_last.png')
    await ctx.close()
    return {'size': size, 'phase': info['ph'], 'turn': info['turn'], 'errors': errs[:8], 'problems': sorted(problems)}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
        res = []
        for s in SIZES: res.append(await run(b, s))
        await b.close()
    bad = False
    for r in res:
        ok = not r['errors'] and not r['problems']
        bad |= not ok
        print(('OK  ' if ok else 'FEHLER ') + f"{r['size']}: Phase {r['phase']}, Zug {r['turn']}" + ('' if ok else ' | ' + ' ; '.join(r['problems'] + r['errors'])))
    sys.exit(1 if bad else 0)
asyncio.run(main())
