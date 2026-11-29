"""Ereigniskarten im Browser: python3 test/events_test.py [breitexhöhe ...]"""
import asyncio, sys, pathlib, json
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
URL = (R / 'dist' / 'index.html').as_uri()
SIZES = sys.argv[1:] or ['375x812', '1440x900']
CFG = {'players': [{'name': 'Testerin', 'color': 'red', 'type': 'human'}, {'name': 'Kapitän Kurt', 'color': 'blue', 'type': 'normal'}, {'name': 'Bäuerin Berta', 'color': 'orange', 'type': 'normal'}], 'opts': {'events': 2}}
INIT = "try{localStorage.setItem('ir_introSeen','1');localStorage.setItem('ir_music','false');localStorage.setItem('ir_localCfg', %s);}catch(e){}" % json.dumps(json.dumps(CFG))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        bad = False
        for size in SIZES:
            w, h = map(int, size.split('x'))
            ctx = await b.new_context(viewport={'width': w, 'height': h}); await ctx.add_init_script(INIT)
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await pg.wait_for_timeout(700)
            await pg.click('text=Lokales Spiel einrichten', force=True); await pg.wait_for_timeout(600)
            await pg.click('[data-act=startLocal]', force=True); await pg.wait_for_timeout(1500)
            sk = pg.locator('text=Überspringen')
            if await sk.count(): await sk.first.click(force=True)
            await pg.evaluate("()=>{const s=G.clone(__A.S); s.players.forEach(p=>p.bot=true); __T.setState(s);}")
            card = 0; badge = 0; ids = set()
            for t in range(70):
                await pg.wait_for_timeout(1000)
                st = await pg.evaluate("({c:!!document.querySelector('#evcard'), b:!!document.querySelector('.evbadge'), id:__A.S.event&&__A.S.event.id})")
                if st['c'] and not card: await pg.screenshot(path=f'shots/ev_{size}_card.png')
                if st['b'] and not badge: await pg.screenshot(path=f'shots/ev_{size}_badge.png')
                card += st['c']; badge += st['b']
                if st['id']: ids.add(st['id'])
                if len(ids) >= 3 and card and badge: break
            ok = card > 0 and badge > 0 and not errs
            bad |= not ok
            print(('OK ' if ok else 'FEHLER ') + f'{size}: Karte gezeigt {card}s, Hinweis {badge}s, Ereignisse {sorted(ids)}', errs[:3])
            await ctx.close()
        await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
