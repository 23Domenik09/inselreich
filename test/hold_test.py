"""Baukosten beim Gedrückthalten: python3 test/hold_test.py"""
import asyncio, sys, pathlib, json
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
URL = (R / 'dist' / 'index.html').as_uri()
CFG = {'players': [{'name': 'Testerin', 'color': 'red', 'type': 'human'}, {'name': 'Kurt', 'color': 'blue', 'type': 'normal'}, {'name': 'Berta', 'color': 'orange', 'type': 'normal'}],
       'opts': {'vp': 11, 'size': 'normal', 'mode': 'sea', 'scen': 'inseln', 'fairBoard': True, 'tips': True}}
INIT = "try{localStorage.setItem('ir_introSeen','1');localStorage.setItem('ir_music','false');localStorage.setItem('ir_localCfg', %s);}catch(e){}" % json.dumps(json.dumps(CFG))
SET = """([res,rolled])=>{let s=G.clone(__A.S),n=0,now=Date.now();while(s.phase!=='turn'&&n++<200){const p=G.actor(s);s=G.apply(s,p,BOT.act(s,p),now+=500);}
 s.cur=0;s.turn.mode='main';s.turn.rolled=rolled;s.players[0].res=Object.assign(G.zero(),res);s.evs=[];clearTimeout(__A.botTimer);__T.setState(s);}"""
async def run(b, w, h, touch):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=touch, has_touch=touch)
    await ctx.add_init_script(INIT); pg = await ctx.new_page(); errs = []; bad = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(600)
    await pg.click('text=Lokales Spiel einrichten', force=True); await pg.wait_for_timeout(500)
    await pg.click('[data-act=startLocal]', force=True); await pg.wait_for_timeout(1200)
    sk = pg.locator('text=Überspringen')
    if await sk.count(): await sk.first.click(force=True)
    await pg.wait_for_timeout(800)
    cdp = await ctx.new_cdp_session(pg)
    async def hold(sel, ms, shot=None, rerender=False):
        bx = await pg.locator(sel).first.bounding_box(); x, y = bx['x'] + bx['width'] / 2, bx['y'] + bx['height'] / 2
        if touch: await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        else: await pg.mouse.move(x, y); await pg.mouse.down()
        await pg.wait_for_timeout(ms)
        if rerender: await pg.evaluate("()=>__T.setState(G.clone(__A.S))")
        tip = await pg.evaluate("()=>{const o=document.querySelector('#costTip');if(!o)return null;const r=o.getBoundingClientRect();return {t:o.innerText.replace(/\\s+/g,' '),ok:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight}}")
        if shot: await pg.screenshot(path=f'shots/hold_{w}_{shot}.png')
        if touch: await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        else: await pg.mouse.up()
        await pg.wait_for_timeout(150)
        after = await pg.evaluate("()=>({tip:!!document.querySelector('#costTip'),build:__A.build,dev:__A.S.players[0].dev.length})")
        if tip and not tip['ok']: bad.append(sel + ': ragt aus dem Bild')
        if after['tip']: bad.append(sel + ': bleibt stehen')
        return tip and tip['t'], after
    def want(c, m):
        if not c: bad.append(m)
    async def setres(res, rolled): await pg.evaluate(SET, [res, rolled]); await pg.wait_for_timeout(900); await pg.evaluate("()=>{clearTimeout(__A.botTimer)}")
    async def menu():
        if await pg.locator('.bmtog').is_visible() and not await pg.locator('#bmenu.open').count(): await pg.click('.bmtog', force=True); await pg.wait_for_timeout(250)
    await setres({'wood': 1, 'wool': 1}, False)
    narrow = await pg.locator('.bmtog').is_visible()
    if narrow: t, _ = await hold('.bmtog', 600, 'alle'); want(t and 'Stadt' in t and 'Schiff' in t, f'Übersicht: {t}')
    else: t, _ = await hold('[data-cost=city]', 600); want(t and 'Dir fehlt' in t, f'vor dem Würfeln: {t}')
    await setres({'wood': 1, 'wool': 1}, True); await menu()
    t, a = await hold('[data-cost=settlement]', 600, 'fehlt'); want(t and 'Lehm' in t and 'Dir fehlt' in t and not a['build'], f'Siedlung fehlt: {t} {a}')
    print('  ', t)
    await setres({'wood': 5, 'brick': 5, 'wool': 5, 'grain': 5, 'ore': 5}, True); await menu()
    t, a = await hold('[data-cost=settlement]', 600, 'ok', True); want(t and 'Du hast alles' in t and not a['build'], f'Siedlung ok: {t} {a}')
    await menu(); t, a = await hold('[data-cost=dev]', 600); want(t and a['dev'] == 0, f'Halten hat gekauft: {t} {a}')
    await menu(); await pg.wait_for_timeout(100); t, a = await hold('[data-cost=road]', 60); want(t is None and a['build'] == 'road', f'kurzes Tippen baut nicht: {t} {a}')
    await ctx.close(); bad += errs
    print(('FEHLER ' if bad else 'OK ') + f'{w}x{h} {"Finger" if touch else "Maus"}', bad); return bool(bad)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        r = [await run(b, *c) for c in [(375, 812, True), (820, 1180, True), (1180, 820, True), (1440, 900, False)]]
        await b.close()
    sys.exit(1 if any(r) else 0)
asyncio.run(main())
