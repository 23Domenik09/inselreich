"""Seefahrt im Browser: python3 test/sea_test.py [sekunden] [szenario] [breitexhöhe ...]"""
import asyncio, sys, pathlib, json
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
URL = (R / 'dist' / 'index.html').as_uri()
SECS = int(sys.argv[1]) if len(sys.argv) > 1 else 40
SCEN = sys.argv[2] if len(sys.argv) > 2 else 'inseln'
SIZES = sys.argv[3:] or ['375x812', '1440x900']
CFG = {'players': [{'name': 'Testerin', 'color': 'red', 'type': 'human'}] + [{'name': n, 'color': c, 'type': t} for n, c, t in  [('Kapitän Kurt', 'blue', 'normal'), ('Bäuerin Berta', 'orange', 'hard'), ('Händler Hugo', 'white', 'hard'), ]],
       'opts': {'vp': 11, 'size': 'normal', 'mode': 'sea', 'scen': SCEN, 'fairBoard': True, 'tips': True}}
INIT = "try{localStorage.setItem('ir_introSeen','1');localStorage.setItem('ir_music','false');localStorage.setItem('ir_localCfg', %s);}catch(e){}" % json.dumps(json.dumps(CFG))
async def run(b, size):
    w, h = map(int, size.split('x'))
    ctx = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=w < 768, has_touch=w < 768)
    await ctx.add_init_script(INIT); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(800)
    await pg.click('text=Lokales Spiel einrichten', force=True); await pg.wait_for_timeout(800)
    await pg.screenshot(path=f'shots/sea_' + SCEN + '_' + f'{size}_setup.png', full_page=True)
    await pg.click('[data-act=startLocal]', force=True); await pg.wait_for_timeout(1500)
    sk = pg.locator('text=Überspringen')
    if await sk.count(): await sk.first.click(force=True)
    await pg.wait_for_timeout(800)
    info0 = await pg.evaluate("({layout:__A.S.layout, n:__A.S.players.length, land:G.GEO.land.length})")
    await pg.evaluate("()=>{const s=G.clone(__A.S); s.players.forEach(p=>p.bot=true); __T.setState(s);}")
    t = 0; sbp = 0; over = False
    while t < SECS:
        await pg.wait_for_timeout(1000); t += 1
        st = await pg.evaluate("({m:__A.S.turn&&__A.S.turn.mode, ph:__A.S.phase, over:document.documentElement.scrollWidth>innerWidth+1})")
        over |= st['over']
        if t in (15, SECS // 2): await pg.screenshot(path=f'shots/sea_' + SCEN + '_' + f'{size}_game{t}.png')
        if st['ph'] == 'end': break
    await pg.screenshot(path=f'shots/sea_' + SCEN + '_' + f'{size}_last.png')
    info = await pg.evaluate("({turn:__A.S.turnNo, ph:__A.S.phase, blds:Object.keys(__A.S.bld).length, ships:(__A.S.fleet||[]).length, pir:__A.S.board.pirate, fog:__A.S.board.terrain.filter(t=>t==='fog').length})")
    await ctx.close()
    return size, info0, info, sbp, over, errs[:5]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        bad = False
        for s in SIZES:
            size, i0, i, sbp, over, errs = await run(b, s)
            ok = i0['layout'].startswith('sea_') and not errs and not over
            bad |= not ok
            print(('OK ' if ok else 'FEHLER ') + f'{size}: {i0} → Zug {i["turn"]}, Bauten {i["blds"]}, Schiffe {i["ships"]}, Nebel übrig {i["fog"]}, Überlauf {over}', errs)
        await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
