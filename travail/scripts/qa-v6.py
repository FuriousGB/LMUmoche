import base64
import http.client
import json
import os
import pathlib
import subprocess
import time
import websocket

os.environ["NO_PROXY"] = "127.0.0.1,localhost"
os.environ.pop("HTTP_PROXY", None)
os.environ.pop("http_proxy", None)

ROOT = pathlib.Path(__file__).resolve().parents[2]
SCRATCH = pathlib.Path(os.environ.get("LMU_QA_SCRATCH", ROOT / "travail" / "qa-artifacts"))
JSON_PATH = ROOT / "lecture" / "LMU-Redesign.json"
EDGE_EXE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
CDP_PORT = 9333

LIVE_PAGES = [
    ("cas", "cas.univ-lemans.fr", "https://cas.univ-lemans.fr/cas/login", False),
    ("ent", "ent.univ-lemans.fr", "https://ent.univ-lemans.fr/fr/index.html", False),
    ("monent", "mon-ent-etudiant.univ-lemans.fr", "https://mon-ent-etudiant.univ-lemans.fr/fr/sante/ressources-sante.html", False),
    ("www", "www.univ-lemans.fr", "https://www.univ-lemans.fr/fr/index.html", False),
    ("biblio", "bibliotheques.univ-lemans.fr", "https://bibliotheques.univ-lemans.fr/fr/index.html", False),
    ("umtice", "umtice.univ-lemans.fr", "https://umtice.univ-lemans.fr/", False),
    ("eportfolio", "eportfolio.univ-lemans.fr", "https://eportfolio.univ-lemans.fr/", False),
    ("wiki", "wiki.univ-lemans.fr", "https://wiki.univ-lemans.fr/login", True),
    ("gitlab", "e-gitlab.univ-lemans.fr", "https://e-gitlab.univ-lemans.fr/users/sign_in", True),
    ("umotion", "umotion.univ-lemans.fr", "https://umotion.univ-lemans.fr/", False),
    ("visio", "portail-visio.univ-lemans.fr", "https://portail-visio.univ-lemans.fr/", False),
    ("ecandidat", "ecandidat.univ-lemans.fr", "https://ecandidat.univ-lemans.fr/", False),
    ("rdvmed", "rdv-med.univ-lemans.fr", "https://rdv-med.univ-lemans.fr/", False),
    ("pstage", "pstage.univ-lemans.fr", "https://pstage.univ-lemans.fr/", False),
    ("inscription", "inscription.univ-lemans.fr", "https://inscription.univ-lemans.fr/", False),
    ("reinscription", "reinscription.univ-lemans.fr", "https://reinscription.univ-lemans.fr/", False),
    ("activation", "activation.univ-lemans.fr", "https://activation.univ-lemans.fr/", False),
    ("laum", "laum.univ-lemans.fr", "https://laum.univ-lemans.fr/", False),
]

MOCKUP_PAGES = [
    ("mock_ent", "mon-ent-etudiant.univ-lemans.fr", (SCRATCH / "v5_harness_ent_papicons_dark.html").as_uri(), False),
    ("mock_webmail", "webmail.univ-lemans.fr", (SCRATCH / "v5_harness_webmail_papicons_dark.html").as_uri(), False),
    ("mock_ade", "planning.univ-lemans.fr", (SCRATCH / "v4_harness_ade_light.html").as_uri(), False),
    ("mock_cloud", "umbox.univ-lemans.fr", (SCRATCH / "v5_harness_cloud_light.html").as_uri(), False),
    ("mock_mdw", "mondossierweb.univ-lemans.fr", (SCRATCH / "v2_harness_mdw_dark.html").as_uri(), False),
    ("mock_umtice_my", "umtice.univ-lemans.fr", (SCRATCH / "v6_harness_umtice_my.html").as_uri(), False),
]

VIEWPORTS = [
    (1440, 900, False),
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
      if (cur.id) {
        s += '#' + cur.id;
        parts.unshift(s);
        break;
      }
      const cls = (typeof cur.className === 'string' ? cur.className : '')
        .trim().split(/\s+/).filter(Boolean).slice(0, 3).sort().join('.');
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
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };

  const rects = {};
  const els = document.querySelectorAll('a,button,input,select,textarea,label,[role="button"],[role="link"],[role="menuitem"],[role="tab"]');
  for (const el of els) {
    const p = pathOf(el);
    const vis = isVis(el);
    const r = el.getBoundingClientRect();
    rects[p] = {
      v: vis,
      x: r.left + window.scrollX,
      y: r.top + window.scrollY,
      w: r.width,
      h: r.height,
      tag: el.tagName.toLowerCase(),
      txt: (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().slice(0, 35)
    };
  }

  const parseRGBA = (str) => {
    if (!str || str === 'transparent') return [0, 0, 0, 0];
    const m = str.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const n = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return [n[0], n[1], n[2], n.length >= 4 ? n[3] : 1];
  };
  const blend = (fg, bg) => {
    const a = fg[3];
    return [
      fg[0] * a + bg[0] * (1 - a),
      fg[1] * a + bg[1] * (1 - a),
      fg[2] * a + bg[2] * (1 - a),
      1
    ];
  };
  const lum = (rgb) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  };
  const cr = (c1, c2) => {
    const l1 = lum(c1), l2 = lum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };

  const contrast = {};
  const all = document.querySelectorAll('body, body *');
  for (const el of all) {
    if (!isVis(el)) continue;
    let hasDirect = false;
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.nodeValue.trim().length > 0) { hasDirect = true; break; }
    }
    if (!hasDirect) continue;
    const cs = getComputedStyle(el);
    if (cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)' || cs.color === 'rgba(0, 0, 0, 0)') continue;
    const fgRaw = parseRGBA(cs.color);
    if (!fgRaw || fgRaw[3] < 0.05) continue;

    let bgLayers = [];
    let unknown = false;
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const ccs = getComputedStyle(cur);
      if ((ccs.backgroundImage && ccs.backgroundImage !== 'none') || cur.tagName === 'VIDEO') {
        unknown = true;
        break;
      }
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
    const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const req = large ? 3.0 : 4.5;
    if (ratio < req) {
      contrast[pathOf(el)] = {
        ratio: Math.round(ratio * 100) / 100,
        req,
        fg: cs.color,
        bg: 'rgb(' + bg.slice(0,3).map(Math.round).join(',') + ')',
        txt: (el.textContent || '').trim().slice(0, 40)
      };
    }
  }
  return { rects, contrast };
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

    def wait_event(self, method_name, timeout=20):
        for i, ev in enumerate(self.events):
            if ev.get("method") == method_name:
                self.events.pop(i)
                return ev
        deadline = time.time() + timeout
        while time.time() < deadline:
            self.ws.settimeout(max(0.2, deadline - time.time()))
            try:
                raw = self.ws.recv()
            except websocket.WebSocketTimeoutException:
                continue
            msg = json.loads(raw)
            if msg.get("method") == method_name:
                return msg
            if "method" in msg:
                self.events.append(msg)
        raise TimeoutError(f"Timeout waiting for event {method_name}")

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

    profile_dir = SCRATCH / "edge-qa"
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

    report = {"pages": {}, "skipped": [], "total_geometry_flags": 0, "total_introduced_contrast": 0}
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
            raise RuntimeError("Edge CDP did not start on port 9333")

        conn = http.client.HTTPConnection("127.0.0.1", CDP_PORT, timeout=2)
        conn.request("GET", "/json/list")
        targets = json.loads(conn.getresponse().read().decode())
        page_ws = next(t["webSocketDebuggerUrl"] for t in targets if t.get("type") == "page")
        browser_ws = ver["webSocketDebuggerUrl"]
        b_cdp = CDPClient(browser_ws)
        cdp = CDPClient(page_ws)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")

        def reset_tab():
            nonlocal cdp
            try:
                old_id = page_ws.rsplit("/", 1)[-1]
                cdp.close()
                b_cdp.call("Target.closeTarget", {"targetId": old_id})
            except Exception:
                pass
            new_t = b_cdp.call("Target.createTarget", {"url": "about:blank"})
            new_ws = f"ws://127.0.0.1:{CDP_PORT}/devtools/page/{new_t['targetId']}"
            cdp = CDPClient(new_ws)
            cdp.call("Page.enable")
            cdp.call("Runtime.enable")
            return new_ws

        pages = LIVE_PAGES + MOCKUP_PAGES
        for idx, (slug, host, url, allow_no_js) in enumerate(pages):
            page_css = css_for_host(sections, host)
            geo_flags_all = []
            intro_contrast_all = []
            baseline_only_all = []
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
                        time.sleep(0.15)
                        cdp.events.clear()
                        cdp.call("Page.navigate", {"url": url})
                        t0 = time.time()
                        loaded = False
                        while time.time() - t0 < 16:
                            try:
                                rs = cdp.eval_js("document.readyState")
                                if rs == "complete" or (time.time() - t0 > 6 and rs == "interactive"):
                                    loaded = True
                                    break
                            except Exception:
                                pass
                            time.sleep(0.25)
                        if not loaded and allow_no_js:
                            cdp.call("Emulation.setScriptExecutionDisabled", {"value": True})
                            cdp.call("Page.navigate", {"url": url})
                            t0 = time.time()
                            while time.time() - t0 < 12:
                                try:
                                    rs = cdp.eval_js("document.readyState")
                                    if rs in ("complete", "interactive"):
                                        loaded = True
                                        break
                                except Exception:
                                    pass
                                time.sleep(0.25)
                        if not loaded:
                            raise TimeoutError(f"Page load timeout on {url}")
                        time.sleep(1.5)
                        cdp.eval_js("""(() => {
                            document.querySelectorAll('style[id^="lmu-"]').forEach(s => s.remove());
                            document.documentElement.classList.remove('dark-mode');
                        })()""")

                        b1 = cdp.eval_js(MEASURE_JS)
                        time.sleep(1.0)
                        b2 = cdp.eval_js(MEASURE_JS)

                        css_host = host
                        if url.startswith("http"):
                            active_host = cdp.eval_js("location.hostname")
                            if active_host:
                                css_host = active_host
                        active_css = css_for_host(sections, css_host)

                        unstable = set()
                        for k, r1 in b1["rects"].items():
                            r2 = b2["rects"].get(k)
                            if not r2 or r1["v"] != r2["v"] or any(abs(r1[a] - r2[a]) > 1.0 for a in ("x", "y", "w", "h")):
                                unstable.add(k)

                        css_json = json.dumps(active_css + "\n* { transition: none !important; animation: none !important; }")
                        cdp.eval_js(f"""(() => {{
                            const st = document.createElement('style');
                            st.id = 'lmu-qa';
                            st.textContent = {css_json};
                            document.head.appendChild(st);
                        }})()""")
                        time.sleep(0.5)
                        styled = cdp.eval_js(MEASURE_JS)

                        for k, r1 in b1["rects"].items():
                            if k in unstable:
                                continue
                            rs = styled["rects"].get(k)
                            if not rs:
                                continue
                            if r1["v"] != rs["v"]:
                                geo_flags_all.append(f"{vw}_{scheme} VIS {k} ({r1['txt']}): base={r1['v']} styled={rs['v']}")
                            elif r1["v"] and rs["v"]:
                                diffs = {a: round(rs[a] - r1[a], 2) for a in ("x", "y", "w", "h") if abs(rs[a] - r1[a]) > 1.0}
                                if diffs:
                                    geo_flags_all.append(f"{vw}_{scheme} SHIFT {k} ({r1['txt']}): {diffs}")

                        for k, info in styled["contrast"].items():
                            if k not in b1["contrast"]:
                                intro_contrast_all.append(f"{vw}_{scheme} {k} ({info['txt']}): {info['ratio']}<{info['req']} {info['fg']} on {info['bg']}")
                            else:
                                baseline_only_all.append(f"{vw}_{scheme} {k} ({info['txt']}): {info['ratio']}")

                        shot = cdp.call("Page.captureScreenshot", {"format": "png", "fromSurface": True}, timeout=15)
                        (SCRATCH / f"v6_{slug}_{vw}_{scheme}.png").write_bytes(base64.b64decode(shot["data"]))
                        variants_done += 1
                    except Exception as e:
                        print(f"  [SKIP] {slug} {vw}_{scheme}: {e}", flush=True)
                        report["skipped"].append({"page": slug, "url": url, "reason": str(e)})
                        page_ws = reset_tab()
                        page_failed = True
                        break

            report["pages"][slug] = {
                "host": host,
                "variants": variants_done,
                "geometry_flags": geo_flags_all,
                "introduced_contrast": intro_contrast_all,
                "baseline_contrast_count": len(baseline_only_all),
            }
            report["total_geometry_flags"] += len(geo_flags_all)
            report["total_introduced_contrast"] += len(intro_contrast_all)
            print(f"  -> variants={variants_done} geo_flags={len(geo_flags_all)} intro_contrast={len(intro_contrast_all)}", flush=True)

        cdp.close()
        b_cdp.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()

    (SCRATCH / "qa-v6-report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    lines = [
        f"QA V6 Summary: pages={len(report['pages'])} skipped={len(report['skipped'])} total_geo_flags={report['total_geometry_flags']} total_introduced_contrast={report['total_introduced_contrast']}",
        "Skipped: " + json.dumps(report["skipped"], ensure_ascii=False),
    ]
    for slug, info in report["pages"].items():
        if info["geometry_flags"] or info["introduced_contrast"]:
            lines.append(f"\n=== {slug} ({info['host']}) ===")
            for g in info["geometry_flags"][:15]:
                lines.append("  GEO: " + g)
            for c in info["introduced_contrast"][:15]:
                lines.append("  CR:  " + c)
    (SCRATCH / "qa-v6-report.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(lines[0])

if __name__ == "__main__":
    main()
