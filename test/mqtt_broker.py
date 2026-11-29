"""Mini-MQTT-3.1.1-Broker über WebSocket für Tests (QoS 0, retained, exakte Topics).
python3 test/mqtt_broker.py [port]"""
import asyncio, sys, websockets
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
subs = {}      # topic -> set(ws)
retained = {}  # topic -> payload bytes

def enc_len(n):
    out = bytearray()
    while True:
        d = n % 128; n //= 128
        if n: d |= 128
        out.append(d)
        if not n: return bytes(out)
def pkt(t, body): return bytes([t]) + enc_len(len(body)) + body
def mstr(s): b = s.encode(); return len(b).to_bytes(2, 'big') + b
def publish_pkt(topic, payload, retain=False): return pkt(0x30 | (1 if retain else 0), mstr(topic) + payload)

async def handler(ws):
    buf = b''; mine = set()
    try:
        async for msg in ws:
            buf += msg if isinstance(msg, bytes) else msg.encode()
            while len(buf) >= 2:
                n, mul, i = 0, 1, 1
                while True:
                    if i >= len(buf): n = -1; break
                    d = buf[i]; i += 1; n += (d & 127) * mul; mul *= 128
                    if not d & 128: break
                if n < 0 or len(buf) < i + n: break
                t, flags, body = buf[0] >> 4, buf[0] & 15, buf[i:i + n]; buf = buf[i + n:]
                if t == 1: await ws.send(pkt(0x20, b'\x00\x00'))
                elif t == 8:
                    pid = body[:2]; p = 2; codes = b''
                    while p < len(body):
                        l = int.from_bytes(body[p:p + 2], 'big'); topic = body[p + 2:p + 2 + l].decode(); p += 3 + l
                        subs.setdefault(topic, set()).add(ws); mine.add(topic); codes += b'\x00'
                    await ws.send(pkt(0x90, pid + codes))
                    p = 2
                    while p < len(body):
                        l = int.from_bytes(body[p:p + 2], 'big'); topic = body[p + 2:p + 2 + l].decode(); p += 3 + l
                        if topic in retained: await ws.send(publish_pkt(topic, retained[topic], True))
                elif t == 10:
                    pid = body[:2]; l = int.from_bytes(body[2:4], 'big'); topic = body[4:4 + l].decode()
                    subs.get(topic, set()).discard(ws); mine.discard(topic)
                    await ws.send(pkt(0xB0, pid))
                elif t == 3:
                    l = int.from_bytes(body[:2], 'big'); topic = body[2:2 + l].decode(); p = 2 + l
                    if (flags >> 1) & 3: p += 2
                    payload = body[p:]
                    if flags & 1:
                        if payload: retained[topic] = payload
                        else: retained.pop(topic, None)
                    for s in list(subs.get(topic, ())):
                        try: await s.send(publish_pkt(topic, payload))
                        except Exception: pass
                elif t == 12: await ws.send(bytes([0xD0, 0]))
                elif t == 14: await ws.close(); return
    except websockets.ConnectionClosed: pass
    finally:
        for topic in mine: subs.get(topic, set()).discard(ws)

async def main():
    async with websockets.serve(handler, 'localhost', PORT, subprotocols=['mqtt'], max_size=4 * 1024 * 1024):
        print('broker on', PORT, flush=True); await asyncio.Future()
asyncio.run(main())
