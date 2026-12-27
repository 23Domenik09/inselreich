"""Zwei ganze Seefahrt-Partien gegen Computer im Browser: python3 test/match_test.py [max. Sekunden]"""
import asyncio, sys, pathlib, json
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).resolve().parent.parent
URL = (R / 'dist' / 'index.html').as_uri(); SECS = int(sys.argv[1]) if len(sys.argv) > 1 else 500
def cfg(scen): return {'players': [{'name': 'Testerin', 'color': 'red', 'type': 'human'}, {'name': 'Kurt', 'color': 'blue', 'type': 'normal'}, {'name': 'Berta', 'color': 'orange', 'type': 'hard'}, {'name': 'Hugo', 'color': 'white', 'type': 'hard'}],
    'opts': {'vp': 11, 'size': 'normal', 'mode': 'sea', 'scen': scen, 'fairBoard': True, 'tips': True}}
# Uhr im Browser 12× schneller, sonst unverändert; protokolliert jede sichtbare Piratenposition
FAST = "(()=>{const st=window.setTimeout.bind(window),si=window.setInterval.bind(window);window.setTimeout=(f,ms,...a)=>st(f,(ms||0)/12,...a);window.setInterval=(f,ms,...a)=>si(f,Math.max(16,(ms||0)/12),...a);})();"
async def run(b, scen, w, h):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, has_touch=True)
    await ctx.add_init_script(FAST + "try{localStorage.setItem('ir_introSeen','1');localStorage.setItem('ir_music','false');localStorage.setItem('ir_sound','false');localStorage.setItem('ir_localCfg', %s);}catch(e){}" % json.dumps(json.dumps(cfg(scen))))
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_timeout(600)
    await pg.click('text=Lokales Spiel einrichten', force=True); await pg.wait_for_timeout(400)
    await pg.click('[data-act=startLocal]', force=True); await pg.wait_for_timeout(1000)
    sk = pg.locator('text=Überspringen')
    try: await sk.first.click(force=True, timeout=1500)
    except Exception: pass  # Intro schon vorbei
    await pg.wait_for_timeout(500)
    await pg.evaluate("()=>{const s=G.clone(__A.S);s.players.forEach(p=>p.bot=true);__T.setState(s);window.__pos=[];si=setInterval(()=>{const e=document.querySelector('#pirate');if(!e)return;const v=e.style.transform;if(__pos[__pos.length-1]!==v)__pos.push(v)},16)}")
    last = None; same = 0; t = 0
    while t < SECS:
        await pg.wait_for_timeout(1000); t += 1
        i = await pg.evaluate("()=>({ph:__A.S.phase,n:__A.S.logN})")
        if i['ph'] == 'end': break
        same = same + 1 if i['n'] == last else 0; last = i['n']
        if same > 40: errs.append('Partie hängt'); break
    r = await pg.evaluate("""()=>{const s=__A.S,P=s.chron.filter(c=>c[2]==='P').map(c=>c[3]),D=s.chron.filter(c=>c[2]==='d');let still=0;P.forEach((h,i)=>{if(i&&h===P[i-1])still++});
      return {ph:s.phase,turn:s.turnNo,sieger:s.winner!=null&&s.phase==='end'?s.players[s.winner].name:null,vp:s.players.map((p,i)=>G.vpOf(s,i,true)),fahrten:P.length,still,felder:new Set(P).size,gesehen:__pos.length,route:s.board.route.length,geraubt:s.stats.lost,schiffe:s.chron.filter(c=>c[2]==='b').length,evs:s.chron.filter(c=>c[2]==='e').length,sieben:D.filter(d=>d[3]===7).length,wuerfe:D.length}}""")
    await pg.wait_for_timeout(800); await pg.screenshot(path=f'shots/match_{scen}.png'); await ctx.close()
    ok = r['ph'] == 'end' and not r['still'] and not errs
    print(('OK ' if ok else 'FEHLER ') + f'{scen} {w}x{h} nach {t}s', json.dumps(r, ensure_ascii=False), errs[:5], flush=True); return ok
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        r = await asyncio.gather(run(b, 'inseln', 1180, 820), run(b, 'nebel', 820, 1180)); await b.close()
    sys.exit(0 if all(r) else 1)
asyncio.run(main())
