"""Trailer-Test: python3 test/trailer_test.py [breitexhöhe ...] – Standbilder in shots/trailer_*"""
import asyncio, sys, pathlib
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
URL = (R / 'dist' / 'index.html').as_uri()
SIZES = sys.argv[1:] or ['375x812', '1440x900']
TIMES = [2, 7, 12.5, 18, 23.5, 28]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        bad = False
        for size in SIZES:
            w, h = map(int, size.split('x'))
            ctx = await b.new_context(viewport={'width': w, 'height': h})
            await ctx.add_init_script("try{localStorage.setItem('ir_music','false')}catch(e){}")
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await pg.wait_for_timeout(1200)
            gate = await pg.locator('.tr-start').count()
            await pg.screenshot(path=f'shots/trailer_{size}_gate.png')
            await pg.click('.tr-start'); t0 = 0
            for t in TIMES:
                await pg.wait_for_timeout(int((t - t0) * 1000)); t0 = t
                await pg.screenshot(path=f'shots/trailer_{size}_{t}.png')
            await pg.click('.tr-go'); await pg.wait_for_timeout(1000)
            gone = await pg.locator('.trailer').count() == 0
            seen = await pg.evaluate("localStorage.getItem('ir_introSeen')")
            await pg.reload(); await pg.wait_for_timeout(1200)
            again = await pg.locator('.trailer').count()
            await pg.goto(URL + '#spiel-ABCD'); 
            ctx2 = await b.new_context(viewport={'width': w, 'height': h}); pg2 = await ctx2.new_page()
            await pg2.goto(URL + '#spiel-ABCD'); await pg2.wait_for_timeout(1200)
            invite = await pg2.locator('.trailer').count()
            ok = gate and gone and seen and not again and not invite and not errs
            bad |= not ok
            print(('OK ' if ok else 'FEHLER ') + f'{size}: Startknopf {gate}, beendet {gone}, gemerkt {seen}, beim 2. Mal {again}, bei Einladung {invite}', errs[:3])
            await ctx.close(); await ctx2.close()
        await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
