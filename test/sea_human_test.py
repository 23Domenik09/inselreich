"""Seefahrt-Bedienung durch einen Menschen: Schiff bauen über das Menü, Gold wählen. python3 test/sea_human_test.py [breitexhöhe]"""
import asyncio, sys, pathlib, json
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
URL = (R / 'dist' / 'index.html').as_uri()
SIZE = sys.argv[1] if len(sys.argv) > 1 else '1440x900'
CFG = {'players': [{'name': 'Testerin', 'color': 'red', 'type': 'human'}, {'name': 'Kapitän Kurt', 'color': 'blue', 'type': 'normal'}, {'name': 'Bäuerin Berta', 'color': 'orange', 'type': 'normal'}], 'opts': {'mode': 'sea', 'scen': 'ufer', 'vp': 13}}
INIT = "localStorage.setItem('ir_introSeen','1');localStorage.setItem('ir_music','false');localStorage.setItem('ir_localCfg',%s)" % json.dumps(json.dumps(CFG))
TO_MY_TURN = """()=>{let s=G.clone(__A.S); const me=__A.me; s.players.forEach((p,i)=>p.bot=true); let now=Date.now();
 for(let k=0;k<4000;k++){ if(s.phase==='turn'&&G.actor(s)===me&&s.turn.mode==='main'&&s.turn.rolled&&G.legalShips(s,me).length) break;
   const p=G.actor(s); let a=BOT.act(s,p); if(p===me&&s.phase==='turn'&&s.turn.mode==='main'&&s.turn.rolled&&a.type!=='endTurn'){} try{s=G.apply(s,p,a,now+=400)}catch(e){try{s=G.apply(s,p,{type:s.turn&&s.turn.mode==='sbp'?'sbpDone':'endTurn'},now+=400)}catch(e2){}} }
 s.players.forEach((p,i)=>p.bot=i!==me); s.players[me].res={wood:3,brick:1,wool:3,grain:1,ore:0}; s.v++; __T.setState(s); return [s.phase, s.turn.mode, s.turn.rolled, G.legalShips(s,me).length, Object.keys(s.ships).length];}"""
async def main():
    w, h = map(int, SIZE.split('x'))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': w, 'height': h}); await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(600)
        await pg.click('text=Lokales Spiel einrichten', force=True); await pg.wait_for_timeout(500)
        await pg.click('[data-act=startLocal]', force=True); await pg.wait_for_timeout(1500)
        sk = pg.locator('text=Überspringen')
        if await sk.count(): await sk.first.click(force=True)
        st = await pg.evaluate(TO_MY_TURN); await pg.wait_for_timeout(1200)
        await pg.evaluate("()=>{const o=document.querySelector('#evcard'); if(o) o.remove();}")
        print('Zustand', st)
        if w < 700: await pg.click('[data-act=bmenu]', force=True); await pg.wait_for_timeout(300)
        await pg.click('[data-act=build][data-k=ship]', force=True); await pg.wait_for_timeout(500)
        pos = await pg.evaluate("[...document.querySelectorAll('#gHi [data-e]')].map(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})[0]")
        n0 = await pg.evaluate("Object.keys(__A.S.ships).length")
        await pg.mouse.click(*pos); await pg.wait_for_timeout(400); await pg.mouse.click(*pos); await pg.wait_for_timeout(1200)
        n1 = await pg.evaluate("Object.keys(__A.S.ships).length")
        await pg.screenshot(path=f'shots/seahuman_{SIZE}_ship.png')
        # Gold
        await pg.evaluate("()=>{const s=G.clone(__A.S); s.turn.gold=[{p:__A.me,n:2}]; s.turn.afterGold='main'; s.turn.mode='gold'; s.v++; __T.setState(s);}"); await pg.wait_for_timeout(800)
        modal = await pg.locator('text=Goldfluss!').count()
        await pg.screenshot(path=f'shots/seahuman_{SIZE}_gold.png')
        ore0 = await pg.evaluate("__A.S.players[__A.me].res.ore")
        await pg.click('[data-act=gsc][data-r=ore][data-d="1"]', force=True); await pg.wait_for_timeout(200)
        await pg.click('[data-act=gsc][data-r=ore][data-d="1"]', force=True); await pg.wait_for_timeout(200)
        await pg.click('[data-act=doGold]', force=True); await pg.wait_for_timeout(800)
        ore1 = await pg.evaluate("__A.S.players[__A.me].res.ore"); mode = await pg.evaluate("__A.S.turn.mode")
        ok = n1 == n0 + 1 and modal and ore1 == ore0 + 2 and mode == 'main' and not errs
        print(('OK ' if ok else 'FEHLER ') + f'{SIZE}: Schiffe {n0}→{n1}, Gold-Dialog {modal}, Erz {ore0}→{ore1}, Modus danach {mode}', errs[:3])
        await b.close()
    sys.exit(0 if ok else 1)
asyncio.run(main())
