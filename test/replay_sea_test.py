"""Rückblick-Test: python3 test/replay_test.py [breitexhöhe ...]"""
import asyncio, sys, pathlib, json
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
URL = (R / 'dist' / 'index.html').as_uri()
SIZES = sys.argv[1:] or ['375x812', '1440x900']
CFG = {'players': [{'name': 'Testerin', 'color': 'red', 'type': 'human'}, {'name': 'Kapitän Kurt', 'color': 'blue', 'type': 'normal'}, {'name': 'Bäuerin Berta', 'color': 'orange', 'type': 'hard'}], 'opts': {'events': 1, 'mode': 'sea', 'scen': 'nebel', 'vp': 11}}
INIT = "try{localStorage.setItem('ir_introSeen','1');localStorage.setItem('ir_music','false');localStorage.setItem('ir_localCfg', %s);}catch(e){}" % json.dumps(json.dumps(CFG))
PLAY = """()=>{let s=G.clone(__A.S); s.players.forEach(p=>p.bot=true); let now=Date.now();
 for(let k=0;k<20000&&s.phase!=='end';k++){const p=G.actor(s); let a=BOT.act(s,p); try{s=G.apply(s,p,a,now+=400)}catch(e){s=G.apply(s,p,{type:s.turn&&s.turn.mode==='sbp'?'sbpDone':'endTurn'},now+=400)}}
 s.players[0].bot=false; __T.setState(s); return [s.phase, s.chron.length];}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        bad = False
        for size in SIZES:
            w, h = map(int, size.split('x'))
            ctx = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True); await ctx.add_init_script(INIT)
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await pg.wait_for_timeout(600)
            await pg.click('text=Lokales Spiel einrichten', force=True); await pg.wait_for_timeout(500)
            await pg.click('[data-act=startLocal]', force=True); await pg.wait_for_timeout(1500)
            sk = pg.locator('text=Überspringen')
            if await sk.count(): await sk.first.click(force=True)
            res = await pg.evaluate(PLAY); await pg.wait_for_timeout(2500)
            await pg.screenshot(path=f'shots/rp_{size}_end.png')
            has_btn = await pg.locator('[data-act=replay]').count()
            async with pg.expect_download(timeout=8000) as dl:
                await pg.click('.modal [data-act=saveImg], [data-act=saveImg]', force=True)
            d = await dl.value; await d.save_as(f'shots/rp_{size}_summary.png')
            await pg.click('[data-act=replay]', force=True); await pg.wait_for_timeout(5000)
            await pg.screenshot(path=f'shots/rp_{size}_mid.png')
            await pg.click('[data-act=rpSpeed]', force=True); await pg.click('[data-act=rpSpeed]', force=True)
            await pg.evaluate("()=>{const r=document.querySelector('#rpRange'); r.value=r.max; r.dispatchEvent(new Event('input'))}"); await pg.wait_for_timeout(800)
            end_vis = await pg.evaluate("!document.querySelector('#rpEnd').classList.contains('hidden')")
            await pg.screenshot(path=f'shots/rp_{size}_final.png')
            await pg.click('#rpEnd [data-act=rpClose]', force=True); await pg.wait_for_timeout(800)
            back = await pg.locator('[data-act=replay]').count()
            ok = res[0] == 'end' and has_btn and end_vis and back and not errs
            bad |= not ok
            print(('OK ' if ok else 'FEHLER ') + f'{size}: Partie {res}, Knopf {has_btn}, Ende sichtbar {end_vis}, zurück zur Auswertung {back}', errs[:3])
            await ctx.close()
        await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
