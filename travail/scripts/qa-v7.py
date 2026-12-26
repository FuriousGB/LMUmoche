import http.client
import json
import os
import pathlib
import subprocess
import time
import urllib.parse
import websocket

EDGE_EXE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
ROOT = pathlib.Path(__file__).resolve().parents[2]
JSON_PATH = ROOT / "lecture" / "LMU-Redesign.json"
SCRATCH = pathlib.Path(os.environ.get("LMU_QA_SCRATCH", ROOT / "travail" / "qa-artifacts"))
CDP_PORT = 9335

LIVE_PAGES = [
    ("cas", "cas.univ-lemans.fr", "https://cas.univ-lemans.fr/cas/login", False, True),
    ("ent", "ent.univ-lemans.fr", "https://ent.univ-lemans.fr/fr/index.html", False, True),
    ("monent", "mon-ent-etudiant.univ-lemans.fr", "https://mon-ent-etudiant.univ-lemans.fr/fr/index.html", False, True),
    ("www", "www.univ-lemans.fr", "https://www.univ-lemans.fr/fr/index.html", False, True),
    ("biblio", "bibliotheques.univ-lemans.fr", "https://bibliotheques.univ-lemans.fr/fr/index.html", False, True),
    ("umtice", "umtice.univ-lemans.fr", "https://umtice.univ-lemans.fr/", False, True),
    ("eportfolio", "eportfolio.univ-lemans.fr", "https://eportfolio.univ-lemans.fr/", False, True),
    ("gitlab", "e-gitlab.univ-lemans.fr", "https://e-gitlab.univ-lemans.fr/users/sign_in", True, True),
    ("ecandidat", "ecandidat.univ-lemans.fr", "https://ecandidat.univ-lemans.fr/", False, False),
    ("rdvmed", "rdv-med.univ-lemans.fr", "https://rdv-med.univ-lemans.fr/", False, False),
    ("laum", "laum.univ-lemans.fr", "https://laum.univ-lemans.fr/", False, True),
]

MOCKUP_PAGES = [
    ("mock_ent", "mon-ent-etudiant.univ-lemans.fr", (SCRATCH / "v5_harness_ent_papicons_dark.html").as_uri(), False, True),
    ("mock_webmail", "webmail.univ-lemans.fr", (SCRATCH / "v5_harness_webmail_papicons_dark.html").as_uri(), False, True),
    ("mock_ade", "planning.univ-lemans.fr", (SCRATCH / "v4_harness_ade_light.html").as_uri(), False, True),
    ("mock_cloud", "umbox.univ-lemans.fr", (SCRATCH / "v5_harness_cloud_light.html").as_uri(), False, True),
    ("mock_mdw", "mondossierweb.univ-lemans.fr", (SCRATCH / "v2_harness_mdw_dark.html").as_uri(), False, True),
    ("mock_umtice_my", "umtice.univ-lemans.fr", (SCRATCH / "v6_harness_umtice_my.html").as_uri(), False, True),
]

VIEWPORTS = [
    (1440, 900, False),
    (1024, 768, False),
    (390, 844, True),
]
SCHEMES = ["light", "dark"]

MEASURE_JS = r"""
(() => {
  const pathOf = (el) => {
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      let s = cur.tagName.toLowerCase();
      if (cur.id) { s += '#' + cur.id; parts.unshift(s); break; }
      const cls = (typeof cur.className === 'string' ? cur.className : '').trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
      if (cls) s += '.' + cls;
      let idx = 1, sib = cur.previousElementSibling;
      while (sib) { if (sib.tagName === cur.tagName) idx++; sib = sib.previousElementSibling; }
      s += ':nth-of-type(' + idx + ')';
      parts.unshift(s);
      cur = cur.parentElement;
    }
    return parts.join('>');
  };
  const isVis = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const parseRGBA = (str) => {
    const m = str && str.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(x => parseFloat(x.trim()));
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const blend = (fg, bg) => {
    const a = fg[3];
    return [fg[0]*a + bg[0]*(1-a), fg[1]*a + bg[1]*(1-a), fg[2]*a + bg[2]*(1-a), 1];
  };
  const lum = ([r, g, b]) => {
    const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const cr = (c1, c2) => {
    const l1 = lum(c1), l2 = lum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  const overflow = document.documentElement.scrollWidth - window.innerWidth;

  // Clickability (elementFromPoint) for visible in-viewport controls
  const blocked = [];
  const vw = window.innerWidth, vh = window.innerHeight;
  for (const el of document.querySelectorAll('a[href], button, input[type="submit"], [role="button"], .v-button, .x-btn')) {
    if (!isVis(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) continue;
    const cx = Math.min(vw - 1, Math.max(0, r.left + r.width / 2));
    const cy = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
    const hit = document.elementFromPoint(cx, cy);
    if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
      const hitCs = getComputedStyle(hit);
      if (hitCs.pointerEvents !== 'none' && !hit.closest('#tarteaucitronRoot') && !hit.classList.contains('sr-only')) {
        blocked.push(pathOf(el) + ' covered_by ' + pathOf(hit));
      }
    }
  }

  // ADE .event rects (uniquement sur les domaines planning/ade)
  const adeRects = {};
  if (/^(?:planning|edt|ade)\.univ-lemans\.fr$/.test(location.hostname) || document.querySelector('.ade-shell, .x-adePanel')) {
    document.querySelectorAll('.event, .eventRequest, .eventRelaxed, .eventRequestBooking').forEach(el => {
      const r = el.getBoundingClientRect();
      adeRects[pathOf(el)] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    });
  }

  // Webmail reading body white paper check
  let webmailPaper = null;
  const mb = document.querySelector('#messagebody, .message-htmlpart');
  if (mb) {
    const cs = getComputedStyle(mb);
    webmailPaper = { bg: cs.backgroundColor, color: cs.color };
  }

  // Contrast check
  const contrast = {};
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let tn;
  while ((tn = walker.nextNode())) {
    if (!tn.nodeValue || !tn.nodeValue.trim()) continue;
    const el = tn.parentElement;
    if (!el || !isVis(el)) continue;
    const cs = getComputedStyle(el);
    const fgRaw = parseRGBA(cs.color);
    if (!fgRaw || fgRaw[3] < 0.05) continue;
    let bgLayers = [], unknown = false, cur = el;
    while (cur && cur.nodeType === 1) {
      const ccs = getComputedStyle(cur);
      if ((ccs.backgroundImage && ccs.backgroundImage !== 'none') || cur.tagName === 'VIDEO') { unknown = true; break; }
      const bgc = parseRGBA(ccs.backgroundColor);
      if (bgc && bgc[3] > 0) bgLayers.push(bgc);
      cur = cur.parentElement;
    }
    if (unknown) continue;
    let bg = [255, 255, 255, 1];
    for (let i = bgLayers.length - 1; i >= 0; i--) bg = blend(bgLayers[i], bg);
    const fg = fgRaw[3] < 0.99 ? blend(fgRaw, bg) : fgRaw;
    const ratio = cr(fg, bg);
    const fs = parseFloat(cs.fontSize) || 14;
    const fw = parseInt(cs.fontWeight, 10) || 400;
    const req = (fs >= 24 || (fs >= 18.66 && fw >= 700)) ? 3.0 : 4.5;
    if (ratio < req) {
      contrast[pathOf(el)] = {
        ratio: Math.round(ratio * 100) / 100,
        req,
        fg: cs.color,
        bg: 'rgb(' + bg.slice(0, 3).map(Math.round).join(',') + ')',
        txt: (el.textContent || '').trim().slice(0, 36)
      };
    }
  }

  return { overflow, blocked, adeRects, webmailPaper, contrast };
})()
"""

class CDPClient:
    def __init__(self, ws_url):
        self.ws = websocket.create_connection(ws_url, timeout=25, http_proxy_host=None)
        self.seq = 0
        self.events = []

    def call(self, method, params=None, timeout=25):
        self.seq += 1
        mid = self.seq
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
        deadline = time.time() + timeout
        while time.time() < deadline:
            self.ws.settimeout(max(0.2, deadline - time.time()))
            try:
                raw = self.ws.recv()
            except websocket.WebSocketTimeoutException:
                continue
            msg = json.loads(raw)
            if msg.get("id") == mid:
                if "error" in msg:
                    raise RuntimeError(f"CDP {method} error: {msg['error']}")
                return msg.get("result", {})
            if "method" in msg:
                self.events.append(msg)
        raise TimeoutError(f"Timeout waiting for {method}")

    def eval_js(self, expr):
        res = self.call("Runtime.evaluate", {"expression": expr, "returnByValue": True})
        if "exceptionDetails" in res:
            raise RuntimeError(f"JS error: {res['exceptionDetails']}")
        return res.get("result", {}).get("value")

    def close(self):
        self.ws.close()

def css_for_host(sections, host):
    out = []
    for s in sections:
        if any(host == d or host.endswith("." + d) for d in s["domains"]):
            out.append(s["code"])
    return "\n\n".join(out)

def main():
    stylus_data = json.loads(JSON_PATH.read_text(encoding="utf-8"))
    sections = stylus_data[0]["sections"]

    profile_dir = SCRATCH / "edge-qa-v7"
    profile_dir.mkdir(parents=True, exist_ok=True)
    proc = subprocess.Popen(
        [
            EDGE_EXE,
            "--headless=new",
            f"--remote-debugging-port={CDP_PORT}",
            "--remote-allow-origins=*",
            f"--user-data-dir={profile_dir}",
            "--disable-gpu",
            "--no-first-run",
            "--no-default-browser-check",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    report = {"pages": {}, "skipped": [], "total_overflow": 0, "total_blocked": 0, "total_ade_shifts": 0, "total_contrast": 0}
    try:
        for _ in range(40):
            try:
                conn = http.client.HTTPConnection("127.0.0.1", CDP_PORT, timeout=2)
                conn.request("GET", "/json/version")
                resp = conn.getresponse()
                if resp.status == 200:
                    ver = json.loads(resp.read().decode())
                    break
            except Exception:
                time.sleep(0.25)
        else:
            raise RuntimeError("Edge CDP did not start on port 9335")

        conn = http.client.HTTPConnection("127.0.0.1", CDP_PORT, timeout=2)
        conn.request("GET", "/json/list")
        targets = json.loads(conn.getresponse().read().decode())
        page_ws = next(t["webSocketDebuggerUrl"] for t in targets if t.get("type") == "page")
        b_cdp = CDPClient(ver["webSocketDebuggerUrl"])
        cdp = CDPClient(page_ws)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")

        def reset_tab():
            nonlocal cdp, page_ws
            try:
                old_id = page_ws.rsplit("/", 1)[-1]
                cdp.close()
                b_cdp.call("Target.closeTarget", {"targetId": old_id})
            except Exception:
                pass
            new_t = b_cdp.call("Target.createTarget", {"url": "about:blank"})
            page_ws = f"ws://127.0.0.1:{CDP_PORT}/devtools/page/{new_t['targetId']}"
            cdp = CDPClient(page_ws)
            cdp.call("Page.enable")
            cdp.call("Runtime.enable")

        pages = LIVE_PAGES + MOCKUP_PAGES
        for idx, (slug, host, url, allow_no_js, check_overflow) in enumerate(pages):
            page_flags = {"overflow": [], "blocked": [], "ade_shift": [], "contrast": [], "paper": []}
            variants_done = 0
            print(f"[{idx+1}/{len(pages)}] {slug} ({host})", flush=True)
            page_failed = False

            for vw, vh, is_mob in VIEWPORTS:
                if page_failed:
                    break
                for scheme in SCHEMES:
                    try:
                        cdp.call("Emulation.setScriptExecutionDisabled", {"value": False})
                        cdp.call("Emulation.setDeviceMetricsOverride", {
                            "width": vw, "height": vh, "deviceScaleFactor": 1, "mobile": is_mob
                        })
                        cdp.call("Emulation.setEmulatedMedia", {
                            "media": "screen",
                            "features": [
                                {"name": "prefers-color-scheme", "value": scheme},
                                {"name": "prefers-reduced-motion", "value": "reduce"}
                            ]
                        })
                        cdp.call("Page.navigate", {"url": "about:blank"})
                        time.sleep(0.1)
                        cdp.events.clear()
                        cdp.call("Page.navigate", {"url": url})
                        t0 = time.time()
                        loaded = False
                        while time.time() - t0 < 14:
                            try:
                                rs = cdp.eval_js("document.readyState")
                                if rs == "complete" or (time.time() - t0 > 5 and rs == "interactive"):
                                    loaded = True
                                    break
                            except Exception:
                                pass
                            time.sleep(0.2)
                        if not loaded and allow_no_js:
                            cdp.call("Emulation.setScriptExecutionDisabled", {"value": True})
                            cdp.call("Page.navigate", {"url": url})
                            time.sleep(2.5)
                            loaded = True
                        if not loaded:
                            raise TimeoutError(f"Timeout on {url}")
                        time.sleep(0.8)

                        base = cdp.eval_js(MEASURE_JS)
                        css_host = host
                        if url.startswith("http"):
                            active_host = cdp.eval_js("location.hostname")
                            if active_host:
                                css_host = active_host
                        active_css = css_for_host(sections, css_host)
                        css_json = json.dumps(active_css + "\n* { transition: none !important; animation: none !important; }")
                        cdp.eval_js(f"""(() => {{
                            const st = document.createElement('style');
                            st.id = 'lmu-v7-qa';
                            st.textContent = {css_json};
                            document.head.appendChild(st);
                        }})()""")
                        time.sleep(0.35)
                        styled = cdp.eval_js(MEASURE_JS)

                        if check_overflow and styled["overflow"] > 2 and styled["overflow"] > base["overflow"] + 2:
                            page_flags["overflow"].append(f"{vw}_{scheme}: +{styled['overflow']}px")

                        base_blk = set(base["blocked"])
                        for b in styled["blocked"]:
                            if b not in base_blk:
                                page_flags["blocked"].append(f"{vw}_{scheme} {b}")

                        for k, r1 in base["adeRects"].items():
                            r2 = styled["adeRects"].get(k)
                            if r2 and (abs(r2["x"] - r1["x"]) > 1 or abs(r2["w"] - r1["w"]) > 1 or abs(r2["y"] - r1["y"]) > 4 or abs(r2["h"] - r1["h"]) > 4):
                                page_flags["ade_shift"].append(f"{vw}_{scheme} {k}: {r1}->{r2}")

                        if styled["webmailPaper"] and styled["webmailPaper"]["bg"] != "rgb(255, 255, 255)":
                            page_flags["paper"].append(f"{vw}_{scheme} bg={styled['webmailPaper']['bg']}")

                        for k, info in styled["contrast"].items():
                            if k not in base["contrast"]:
                                page_flags["contrast"].append(
                                    f"{vw}_{scheme} {k} ({info['txt']}): {info['ratio']}<{info['req']} {info['fg']} on {info['bg']}"
                                )

                        if vw in (1440, 390):
                            shot = cdp.call("Page.captureScreenshot", {"format": "png", "fromSurface": True})
                            import base64
                            (SCRATCH / f"v7_{slug}_{vw}_{scheme}.png").write_bytes(base64.b64decode(shot["data"]))

                        variants_done += 1
                    except Exception as exc:
                        print(f"  [ERR] {slug} {vw}_{scheme}: {exc}", flush=True)
                        reset_tab()
                        if variants_done == 0:
                            report["skipped"].append({"slug": slug, "error": str(exc)})
                            page_failed = True
                            break

            if not page_failed:
                report["pages"][slug] = page_flags
                report["total_overflow"] += len(page_flags["overflow"])
                report["total_blocked"] += len(page_flags["blocked"])
                report["total_ade_shifts"] += len(page_flags["ade_shift"])
                report["total_contrast"] += len(page_flags["contrast"])
                print(
                    f"  -> variants={variants_done} ovf={len(page_flags['overflow'])} blk={len(page_flags['blocked'])} ade={len(page_flags['ade_shift'])} ctr={len(page_flags['contrast'])}",
                    flush=True,
                )

        try:
            cdp.close()
            b_cdp.close()
        except Exception:
            pass
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()

    (SCRATCH / "qa-v7-report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    lines = [
        f"QA V7 Summary: pages={len(report['pages'])} skipped={len(report['skipped'])} ovf={report['total_overflow']} blk={report['total_blocked']} ade={report['total_ade_shifts']} ctr={report['total_contrast']}"
    ]
    for slug, pf in report["pages"].items():
        if any(pf.values()):
            lines.append(f"\n=== {slug} ===")
            for cat, items in pf.items():
                for it in items[:12]:
                    lines.append(f"  {cat.upper()}: {it}")
    (SCRATCH / "qa-v7-report.txt").write_text("\n".join(lines), encoding="utf-8")
    print(lines[0], flush=True)

if __name__ == "__main__":
    main()
