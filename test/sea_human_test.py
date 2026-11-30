"""Seefahrt (Inselwelt) durch einen Menschen: Schiff bauen, segeln, an Land gehen, Gold wählen. python3 test/sea_human_test.py [breitexhöhe] [inseln|nebel] [normal|big]"""
import asyncio, sys, pathlib, json
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
URL = (R / 'dist' / 'index.html').as_uri()
SIZE = sys.argv[1] if len(sys.argv) > 1 else '1440x900'
SCEN = sys.argv[2] if len(sys.argv) > 2 else 'inseln'
BIG = sys.argv[3] if len(sys.argv) > 3 else 'normal'
CFG = {'players': [{'name': 'Testerin', 'color': 'red', 'type': 'human'}, {'name': 'Kapitän Kurt', 'color': 'blue', 'type': 'normal'}, {'name': 'Bäuerin Berta', 'color': 'orange', 'type': 'normal'}], 'opts': {'mode': 'sea', 'scen': SCEN, 'size': BIG, 'vp': 11}}
INIT = "localStorage.setItem('ir_introSeen','1');localStorage.setItem('ir_music','false');localStorage.setItem('ir_localCfg',%s)" % json.dumps(json.dumps(CFG))
TO_MY_TURN = """()=>{let s=G.clone(__A.S); const me=__A.me; s.players.forEach((p,i)=>p.bot=true); let now=Date.now();
 for(let k=0;k<4000;k++){ if(s.phase==='turn'&&G.actor(s)===me&&s.turn.mode==='main'&&s.turn.rolled) break;
   const p=G.actor(s); const a=BOT.act(s,p); try{s=G.apply(s,p,a,now+=400)}catch(e){try{s=G.apply(s,p,{type:s.turn&&s.turn.mode==='sbp'?'sbpDone':'endTurn'},now+=400)}catch(e2){}} }
 s.players.forEach((p,i)=>p.bot=i!==me); s.fleet=s.fleet.filter(b=>b.p!==me);
 if(!G.shipBuildSpots(s,me).length){ for(const hb of s.board.harbors){ const E=G.GEO.E[hb.e]; const v=[E.a,E.b].find(v=>!s.bld[v]&&G.GEO.V[v].adj.every(a=>!s.bld[a])); if(v!==undefined){ s.bld[v]={p:me,city:false}; if(G.shipBuildSpots(s,me).length) break; delete s.bld[v]; } } } s.players[me].res={wood:4,brick:2,wool:2,grain:3,ore:0}; s.v++; __T.setState(s); return [s.phase, s.turn.mode, G.shipBuildSpots(s,me).length];}"""
center = "(sel)=>{const e=document.querySelector(sel); if(!e) return null; const r=e.getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2];}"
async def main():
    w, h = map(int, SIZE.split('x'))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': w, 'height': h}); await ctx.add_init_script(INIT)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e) + ' @ ' + (e.stack or '')[:300]))
        await pg.goto(URL); await pg.wait_for_timeout(600)
        await pg.click('text=Lokales Spiel einrichten', force=True); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'shots/seahuman_{SIZE}_setup.png')
        await pg.click('[data-act=startLocal]', force=True); await pg.wait_for_timeout(1500)
        sk = pg.locator('text=Überspringen')
        if await sk.count(): await sk.first.click(force=True)
        st = await pg.evaluate(TO_MY_TURN); await pg.wait_for_timeout(1500)
        await pg.evaluate("()=>{const o=document.querySelector('#evcard'); if(o) o.remove();}")
        print('Zustand', st)
        await pg.screenshot(path=f'shots/seahuman_{SIZE}_board.png')
        # 1) Schiff bauen über das Menü
        if w < 700 and not await pg.evaluate("!!document.querySelector('#bmenu.open')"): await pg.click('[data-act=bmenu]', force=True); await pg.wait_for_timeout(300)
        await pg.click('[data-act=build][data-k=ship]', force=True); await pg.wait_for_timeout(500)
        nh = await pg.evaluate("document.querySelectorAll('#gHi [data-h]').length")
        pos = await pg.evaluate(center, '#gHi [data-h]')
        await pg.mouse.click(*pos); await pg.wait_for_timeout(300)
        await pg.click('[data-act=confirmSel]', force=True); await pg.wait_for_timeout(1200)
        n1 = await pg.evaluate("__A.S.fleet.filter(b=>b.p===__A.me).length")
        # 2) Schiff antippen und segeln
        await pg.evaluate("()=>{const o=document.querySelector('#evcard'); if(o) o.remove();}")
        # wie ein Mensch: Menü „Schiff segeln“, dann das (hervorgehobene) Schiff antippen
        if w < 700 and not await pg.evaluate("!!document.querySelector('#bmenu.open')"): await pg.click('[data-act=bmenu]', force=True); await pg.wait_for_timeout(300)
        await pg.click('[data-act=build][data-k=moveShip]', force=True); await pg.wait_for_timeout(400)
        sp = await pg.evaluate(center, '#gHi [data-h]')
        await pg.mouse.click(*sp); await pg.wait_for_timeout(500)
        picked = await pg.evaluate("__A.shipFrom")
        if picked is None: print('Hinweis: Schiff per Tippen nicht gewählt', sp)
        nd = await pg.evaluate("document.querySelectorAll('#gHi [data-h]').length")
        far = await pg.evaluate("()=>{const id=__A.shipFrom; const r=G.shipReach(__A.S,id); let best=null,bd=-1; for(const h in r) if(r[h]>bd){bd=r[h];best=h;} const e=document.querySelector('#gHi [data-h=\"'+best+'\"]'); const b=e.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2,bd];}")
        await pg.mouse.click(far[0], far[1]); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f'shots/seahuman_{SIZE}_sail.png')
        await pg.click('[data-act=confirmSel]', force=True); await pg.wait_for_timeout(1000)
        steps = await pg.evaluate("Object.values(__A.S.turn.shipSteps||{})[0]||0")
        # nach dem Segeln muss man normal weiterbauen können (Strasse)
        await pg.evaluate("()=>{const s=G.clone(__A.S); s.players[__A.me].res.wood+=1; s.players[__A.me].res.brick+=1; s.v++; __T.setState(s);}"); await pg.wait_for_timeout(500)
        if w < 700 and not await pg.evaluate("!!document.querySelector('#bmenu.open')"): await pg.click('[data-act=bmenu]', force=True); await pg.wait_for_timeout(300)
        await pg.click('[data-act=build][data-k=road]', force=True); await pg.wait_for_timeout(400)
        r0 = await pg.evaluate("Object.values(__A.S.roads).filter(x=>x===__A.me).length")
        ep = await pg.evaluate(center, '#gHi [data-e]')
        if ep: await pg.mouse.click(*ep); await pg.wait_for_timeout(300); await pg.click('[data-act=confirmSel]', force=True); await pg.wait_for_timeout(900)
        r1 = await pg.evaluate("Object.values(__A.S.roads).filter(x=>x===__A.me).length")
        if r1 != r0 + 1: errs.append(f'Strasse nach Segeln nicht gebaut {r0}->{r1}')
        # 3) An Land gehen: Schiff an eine fremde Insel setzen und Siedlung bauen
        land = await pg.evaluate("""()=>{const s=G.clone(__A.S), me=__A.me, GEO=G.GEO; const b=s.fleet.find(x=>x.p===me);
          const have=new Set(); for(const v in s.bld) if(s.bld[v].p===me) GEO.V[v].hexes.forEach(h=>have.add(GEO.H[h].isl));
          for(let h=0;h<GEO.H.length;h++){ if(s.board.terrain[h]!=='sea'||h===s.board.pirate||s.fleet.some(x=>x.h===h)) continue;
            const vs=GEO.H[h].v.filter(v=>v!==undefined&&!s.bld[v]&&GEO.V[v].adj.every(a=>!s.bld[a])&&GEO.V[v].hexes.some(x=>!have.has(GEO.H[x].isl)&&G.isLandHex(s,x)));
            if(vs.length){ b.h=h; s.players[me].res={wood:1,brick:1,wool:1,grain:1,ore:0}; s.v++; __T.setState(s); return [h,vs[0]]; } }
          return null;}""")
        await pg.wait_for_timeout(800)
        if w < 700 and not await pg.evaluate("!!document.querySelector('#bmenu.open')"): await pg.click('[data-act=bmenu]', force=True); await pg.wait_for_timeout(300)
        await pg.click('[data-act=build][data-k=settlement]', force=True); await pg.wait_for_timeout(400)
        vp = await pg.evaluate(center, '#gHi [data-v="%d"]' % land[1]) if land else None
        if vp: await pg.mouse.click(*vp); await pg.wait_for_timeout(300); await pg.click('[data-act=confirmSel]', force=True); await pg.wait_for_timeout(1200)
        landed = await pg.evaluate("[__A.S.bld[%d]&&__A.S.bld[%d].p===__A.me, __A.S.fleet.filter(b=>b.p===__A.me).length]" % (land[1], land[1])) if land else [False, -1]
        await pg.screenshot(path=f'shots/seahuman_{SIZE}_landed.png')
        # 4) Gold
        await pg.evaluate("()=>{const s=G.clone(__A.S); s.turn.gold=[{p:__A.me,n:2}]; s.turn.afterGold='main'; s.turn.mode='gold'; s.v++; __T.setState(s);}"); await pg.wait_for_timeout(800)
        modal = await pg.locator('text=Goldfluss!').count()
        ore0 = await pg.evaluate("__A.S.players[__A.me].res.ore")
        await pg.click('[data-act=gsc][data-r=ore][data-d="1"]', force=True); await pg.wait_for_timeout(200)
        await pg.click('[data-act=gsc][data-r=ore][data-d="1"]', force=True); await pg.wait_for_timeout(200)
        await pg.click('[data-act=doGold]', force=True); await pg.wait_for_timeout(800)
        ore1 = await pg.evaluate("__A.S.players[__A.me].res.ore")
        ok = nh > 0 and n1 == 1 and nd > 0 and steps == far[2] and landed == [True, 0] and modal and ore1 == ore0 + 2 and not errs
        print(('OK ' if ok else 'FEHLER ') + f'{SIZE} {SCEN} {BIG}: Bauplätze {nh}, Schiffe {n1}, Ziele {nd}, gesegelt {steps}/{far[2]}, gelandet {landed}, Gold {ore0}→{ore1}', errs[:3])
        await b.close()
    sys.exit(0 if ok else 1)
asyncio.run(main())
