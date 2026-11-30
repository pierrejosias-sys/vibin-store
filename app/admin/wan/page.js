'use client'

import { useEffect, useRef } from 'react'

// The Wan control panel, copied from the standalone vibin-wan site
// (~/wan-relay/site/index.html on Josias's Mac) so it lives inside the
// store admin. Same interface, same script logic — the only changes:
//   * API calls go to /api/admin/wan/* (admin-gated) instead of /api/*
//   * the admin login replaces the Wan password prompt (the login section
//     below never shows; boot() always finds the admin signed in)
//   * the old "Sign out" button now goes back to /admin
//   * CSS is scoped under .wan-panel so it can't leak into the store
// The Mac relay key is attached server-side in app/lib/wan-relay.js.

const CSS = `
.wan-panel { --bg:#0f1115; --card:#181b22; --line:#2a2f3a; --text:#e8eaf0; --muted:#9aa3b2; --accent:#6c8cff; --err:#ff6b6b; --ok:#4cd388; font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif; background:var(--bg); color:var(--text); min-height:100vh; }
.wan-panel * { box-sizing:border-box; }
.wan-panel main { max-width:640px; margin:0 auto; padding:20px 16px 48px; }
.wan-panel header { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:16px; }
.wan-panel h1 { font-size:1.3rem; margin:0; }
.wan-panel .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:16px; margin-bottom:14px; }
.wan-panel label { display:block; font-weight:600; margin:0 0 6px; }
.wan-panel .hint { color:var(--muted); font-size:.85rem; margin-top:4px; }
.wan-panel .drop { border:2px dashed var(--line); border-radius:12px; padding:18px; text-align:center; cursor:pointer; }
.wan-panel .drop img { max-width:100%; max-height:280px; border-radius:8px; display:block; margin:0 auto; }
.wan-panel textarea, .wan-panel input, .wan-panel select { width:100%; background:#0c0e12; color:var(--text); border:1px solid var(--line); border-radius:10px; padding:10px; font:inherit; }
.wan-panel select:disabled { opacity:.45; }
.wan-panel textarea { min-height:90px; resize:vertical; }
.wan-panel .row { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.wan-panel button { width:100%; padding:14px; border:0; border-radius:12px; background:var(--accent); color:#fff; font:600 1rem system-ui; cursor:pointer; }
.wan-panel button.link { width:auto; padding:6px 10px; background:transparent; color:var(--muted); border:1px solid var(--line); font-size:.85rem; }
.wan-panel button:disabled { opacity:.55; cursor:wait; }
.wan-panel #status, .wan-panel #loginMsg { min-height:1.5em; margin-top:10px; color:var(--muted); }
.wan-panel .err { color:var(--err) !important; }
.wan-panel .dot { display:inline-block; width:9px; height:9px; border-radius:50%; background:var(--muted); margin-right:6px; }
.wan-panel .dot.on { background:var(--ok); } .wan-panel .dot.off { background:var(--err); }
.wan-panel video { width:100%; border-radius:12px; background:#000; display:none; }
.wan-panel #outImg { width:100%; border-radius:12px; display:block; }
.wan-panel [hidden] { display:none !important; }
.wan-panel .bl { display:flex; gap:12px; align-items:center; padding:10px 0; border-top:1px solid var(--line); }
.wan-panel .bl:first-of-type { border-top:0; }
.wan-panel .bl img { width:56px; height:80px; object-fit:cover; border-radius:8px; background:#0c0e12; flex:none; }
.wan-panel .bl .m { flex:1; min-width:0; } .wan-panel .bl .m div { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.wan-panel .bl .m div:first-child { white-space:normal; }
.wan-panel .bl .acts { display:flex; gap:8px; flex:none; } .wan-panel .bl a, .wan-panel .bl button.link { color:var(--accent); font-size:.85rem; text-decoration:none; cursor:pointer; }
`

export default function AdminWanPage() {
  const ranRef = useRef(false)

  useEffect(() => {
    if (ranRef.current) return
    ranRef.current = true

    // ---- Wan UI script, copied from the standalone site (API paths updated) ----
    const $ = (id) => document.getElementById(id);
    let imageData = null, portrait = true;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    function show(which) { $("login").hidden = which !== "login"; $("app").hidden = which !== "app"; }
    function status(msg, err) { $("status").textContent = msg; $("status").className = err ? "err" : ""; }

    async function boot() {
      const r = await fetch("/api/admin/wan/login").then((r) => r.json()).catch(() => ({}));
      if (r.authed) { show("app"); checkMac(); resumeJob(); loadBuilds(); loadStatus(); setInterval(loadStatus, 30000); } else { show("login"); $("pw").focus(); }
    }

    // Admin addition: live connection bar (Relay / ComfyUI / Draw Things),
    // checked server-side via /api/admin/wan/status.
    async function loadStatus() {
      const d = await fetch("/api/admin/wan/status").then((r) => r.json()).catch(() => null);
      const set = (id, v) => { $(id).className = "dot " + (v === true ? "on" : v === false ? "off" : ""); };
      if (!d) { set("stRelay", false); set("stComfy", null); set("stDT", false); $("stNote").textContent = "Status check failed."; return; }
      set("stRelay", d.relay); set("stComfy", d.comfyui); set("stDT", d.drawthings);
      $("stNote").textContent = !d.configured ? "Relay env vars not set yet."
        : !d.relay ? "Mac relay unreachable."
        : d.comfyui === null ? "ComfyUI light needs the updated relay (see docs)."
        : "";
    }

    async function resumeJob() {
      let id = null, kind = "video";
      try { id = localStorage.getItem("wanJob"); kind = localStorage.getItem("wanKind") || "video"; } catch {}
      if (!id) return;
      $("go").disabled = true; status("Picking your job back up…");
      try { await poll(id, kind); } catch (e) { status(e.message || "Something went wrong.", true); }
      finally { $("go").disabled = false; }
    }

    $("loginBtn").onclick = async () => {
      $("loginBtn").disabled = true; $("loginMsg").textContent = ""; $("loginMsg").className = "";
      const r = await fetch("/api/admin/wan/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: $("pw").value }) });
      const d = await r.json().catch(() => ({}));
      $("loginBtn").disabled = false;
      if (r.ok) { $("pw").value = ""; show("app"); checkMac(); resumeJob(); loadBuilds(); }
      else { $("loginMsg").textContent = d.error || "Sign-in failed."; $("loginMsg").className = "err"; }
    };
    $("pw").addEventListener("keydown", (e) => { if (e.key === "Enter") $("loginBtn").click(); });
    // Inside the admin there is no Wan sign-out — this button goes back to the dashboard.
    $("logout").onclick = () => { window.location.href = "/admin"; };

    async function checkMac() {
      const r = await fetch("/api/admin/wan/jobs").catch(() => null);
      const ok = r && r.ok;
      $("macDot").className = "dot " + (ok ? "on" : "off");
      if (ok) { $("macState").textContent = "Your Mac is connected."; return; }
      const d = r ? await r.json().catch(() => ({})) : {};
      $("macState").textContent = d.error || "Your Mac isn't reachable right now.";
    }

    // Show only the options that apply to the chosen mode.
    function syncOptions() {
      const long = $("mode").value === "long";
      $("totalWrap").hidden = !long;
      $("durLabel").textContent = long ? "Each clip (sec)" : "Length (sec)";
      const hint = long ? "Your Mac makes the clips one after another and joins them. Each starts from the last frame of the one before, so the picture can soften after the first couple." : "";
      $("optHint").textContent = hint; $("optHint").hidden = !hint;
    }
    $("mode").onchange = syncOptions;

    // Video and image use different options.
    const HINTS = {
      video: "On your Mac, 2 seconds of video at Large size takes about 10 minutes. If you close this page, open it again and it picks the job back up.",
      image: "Images are made on your Mac. The first one can take a while. If you close this page, open it again and it picks the job back up.",
    };
    function syncKind() {
      const image = $("kind").value === "image";
      $("photoCard").hidden = image; $("videoCard").hidden = image; $("imageCard").hidden = !image;
      $("promptLabel").textContent = image ? "Describe the image" : "Describe the video";
    }
    $("kind").onchange = () => { syncKind(); if (!$("go").disabled) status(HINTS[$("kind").value]); };

    $("drop").onclick = () => $("file").click();
    $("file").onchange = () => {
      const f = $("file").files[0]; if (!f) return;
      const img = new Image();
      img.onload = () => {
        // Shrink before upload so it stays well under the size limit.
        const max = 1024, s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        imageData = c.toDataURL("image/jpeg", 0.88);
        portrait = img.height >= img.width;
        $("preview").src = imageData; $("preview").hidden = false; $("dropText").hidden = true;
      };
      img.src = URL.createObjectURL(f);
    };

    const SIZES = { small: [352, 640], medium: [480, 832], large: [576, 1024] };
    function dims() {
      const [short, long] = SIZES[$("size").value] || SIZES.large;
      return portrait ? { width: short, height: long } : { width: long, height: short };
    }

    function showDownload(href, name, label) {
      $("dlLink").href = href; $("dlLink").download = name; $("dlLink").textContent = label;
      $("dl").hidden = false; $("outHint").hidden = true;
    }
    function showResult(src, dlHref, name) {
      $("outImg").hidden = true;
      $("out").src = src; $("out").style.display = "block";
      showDownload(dlHref || src, name || "vibin-wan.mp4", "Download video");
    }
    function showImage(src, dlHref, name) {
      $("out").pause(); $("out").style.display = "none";
      $("outImg").src = src; $("outImg").hidden = false;
      showDownload(dlHref || src, name || "vibin-image.png", "Download image");
    }
    function showBuild(id, kind) {
      const src = "/api/admin/wan/result?id=" + encodeURIComponent(id);
      if (kind === "image") showImage(src, src + "&dl=1", "wan-" + id + ".png");
      else showResult(src, src + "&dl=1", "wan-" + id + ".mp4");
    }

    // ---- On the Mac: one job. The Mac chains and joins long videos itself. ----
    async function sendToMac(body, kind) {
      status("Sending the job to your Mac…");
      const r = await fetch("/api/admin/wan/jobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.id) throw new Error(d.error || "Your Mac didn't accept the job.");
      try { localStorage.setItem("wanJob", d.id); localStorage.setItem("wanKind", kind); } catch {}
      await poll(d.id, kind);
    }

    async function runMac(prompt) {
      const long = $("mode").value === "long";
      const body = { prompt, seconds: Number(long ? $("total").value : $("duration").value), image: imageData, ...dims() };
      if (long) body.segment_seconds = Number($("duration").value);
      await sendToMac(body, "video");
    }

    const SHAPES = { portrait: [768, 1024], square: [1024, 1024], landscape: [1024, 768] };
    async function runImage(prompt) {
      const [width, height] = SHAPES[$("shape").value] || SHAPES.portrait;
      await sendToMac({ kind: "image", prompt, width, height }, "image");
    }

    async function poll(id, kind) {
      const started = Date.now();
      while (true) {
        await sleep(10000);
        const r = await fetch("/api/admin/wan/jobs?id=" + encodeURIComponent(id));
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { if (r.status === 404) { try { localStorage.removeItem("wanJob"); } catch {} } throw new Error(d.error || "Lost track of the job."); }
        const mins = Math.floor((Date.now() - started) / 60000);
        if (d.state === "done") {
          showBuild(id, kind);
          try { localStorage.removeItem("wanJob"); } catch {}
          loadBuilds(); return status("Done.");
        }
        if (d.state === "error") { try { localStorage.removeItem("wanJob"); } catch {} throw new Error(d.error || "Your Mac hit an error making the video."); }
        status(`${d.state === "queued" ? "Waiting in line" : (d.clips > 1 ? `Generating clip ${d.clip} of ${d.clips}` : "Generating")} on your Mac… ${mins} min so far.`);
      }
    }

    $("go").onclick = async () => {
      const prompt = $("prompt").value.trim();
      const image = $("kind").value === "image";
      if (!prompt) return status(image ? "Describe the image first." : "Describe the video first.", true);
      $("go").disabled = true;
      try {
        if (image) await runImage(prompt); else await runMac(prompt);
      } catch (e) {
        status(e && e.message ? e.message : "Something went wrong.", true);
      } finally {
        $("go").disabled = false;
      }
    };

    function fmtSize(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.round(b / 1024) + " KB"; }
    async function loadBuilds() {
      const box = $("builds");
      try {
        const r = await fetch("/api/admin/wan/builds"); const d = await r.json();
        if (!r.ok) throw new Error(d.error || "failed");
        if (!d.builds.length) { box.textContent = "Nothing yet."; return; }
        box.className = ""; box.textContent = "";
        for (const b of d.builds) {
          const row = document.createElement("div"); row.className = "bl";
          const img = document.createElement("img"); img.loading = "lazy"; img.alt = ""; img.src = "/api/admin/wan/thumb?id=" + encodeURIComponent(b.id);
          const m = document.createElement("div"); m.className = "m";
          const t = document.createElement("div"); t.textContent = new Date(b.created).toLocaleString() + (b.kind === "image" ? " · Image" : b.seconds ? " · " + b.seconds + " s" : "");
          const s = document.createElement("div"); s.className = "hint"; s.textContent = fmtSize(b.bytes) + (b.prompt ? " · " + b.prompt : "");
          m.append(t, s);
          const acts = document.createElement("div"); acts.className = "acts";
          const isImage = b.kind === "image";
          const play = document.createElement("button"); play.className = "link"; play.textContent = isImage ? "View" : "Play";
          play.onclick = () => {
            showBuild(b.id, b.kind);
            $(isImage ? "outImg" : "out").scrollIntoView({ behavior: "smooth", block: "center" });
            if (!isImage) $("out").play().catch(() => {});
          };
          const dl = document.createElement("a"); dl.textContent = "Download"; dl.href = "/api/admin/wan/result?id=" + encodeURIComponent(b.id) + "&dl=1"; dl.download = "wan-" + b.id + (isImage ? ".png" : ".mp4");
          acts.append(play, dl);
          row.append(img, m, acts); box.append(row);
        }
      } catch (e) { box.textContent = "Couldn't load previous builds: " + (e.message || e); }
    }

    syncKind();
    syncOptions();
    boot();
    // ---- end copied script ----
  }, [])

  return (
    <div className="wan-panel">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <main>
        <section id="login" hidden>
          <header><h1>Wan 2.2 on my Mac</h1></header>
          <div className="card">
            <label htmlFor="pw">Password</label>
            <input type="password" id="pw" autoComplete="current-password" />
            <div style={{ height: '12px' }}></div>
            <button id="loginBtn">Sign in</button>
            <div id="loginMsg"></div>
          </div>
        </section>

        <section id="app" hidden>
          <header>
            <h1>Wan 2.2 on my Mac</h1>
            <button className="link" id="logout">← Admin</button>
          </header>
          <div className="card" style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span><span className="dot" id="stRelay"></span>Relay</span>
            <span><span className="dot" id="stComfy"></span>ComfyUI</span>
            <span><span className="dot" id="stDT"></span>Draw Things</span>
            <span className="hint" id="stNote" style={{ marginTop: 0 }}></span>
          </div>
          <div className="hint" style={{ margin: '-8px 0 14px' }}><span className="dot" id="macDot"></span><span id="macState">Checking your Mac…</span></div>

          <div className="card">
            <label htmlFor="kind">Make</label>
            <select id="kind" defaultValue="video"><option value="video">Video</option><option value="image">Image (from text)</option></select>
          </div>

          <div className="card" id="photoCard">
            <label>Photo (optional)</label>
            <div className="drop" id="drop"><span id="dropText">Tap to choose a photo</span><img id="preview" alt="" hidden /></div>
            <input type="file" id="file" accept="image/*" hidden />
            <div className="hint">Leave empty to make a video from text only.</div>
          </div>

          <div className="card">
            <label htmlFor="prompt" id="promptLabel">Describe the video</label>
            <textarea id="prompt" defaultValue="Slow cinematic camera pan, soft studio lighting, gentle movement." />
          </div>

          <div className="card" id="imageCard" hidden>
            <label htmlFor="shape">Shape</label>
            <select id="shape" defaultValue="portrait"><option value="portrait">Portrait (768 x 1024)</option><option value="square">Square (1024 x 1024)</option><option value="landscape">Landscape (1024 x 768)</option></select>
            <div className="hint">Images are made on your Mac from the description only.</div>
          </div>

          <div className="card" id="videoCard">
            <div className="row">
              <div>
                <label htmlFor="mode">Mode</label>
                <select id="mode" defaultValue="single"><option value="single">Single clip</option><option value="long">Long video</option></select>
              </div>
              <div id="totalWrap" hidden>
                <label htmlFor="total">Total length</label>
                <select id="total" defaultValue="10"><option value="10">10 sec</option><option value="15">15 sec</option><option value="20">20 sec</option></select>
              </div>
            </div>
            <div style={{ height: '12px' }}></div>
            <div className="row">
              <div>
                <label htmlFor="duration" id="durLabel">Length (sec)</label>
                <select id="duration" defaultValue="2"><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5 (max)</option></select>
              </div>
              <div>
                <label htmlFor="size">Size</label>
                <select id="size" defaultValue="large"><option value="small">Small (fastest)</option><option value="medium">Medium</option><option value="large">Large (best, slow)</option></select>
              </div>
            </div>
            <div className="hint" id="optHint" hidden></div>
          </div>

          <button id="go">Generate</button>
          <div id="status">On your Mac, 2 seconds of video at Large size takes about 10 minutes. If you close this page, open it again and it picks the job back up.</div>

          <div className="card" style={{ marginTop: '14px' }}>
            <video id="out" controls playsInline loop></video>
            <img id="outImg" alt="Your image" hidden />
            <div id="dl" hidden style={{ marginTop: '10px', textAlign: 'center' }}><a id="dlLink" style={{ color: 'var(--accent)' }} download>Download video</a></div>
            <div className="hint" id="outHint">Your result will appear here.</div>
          </div>
          <div className="card">
            <label>Previous builds</label>
            <div id="builds" className="hint">Loading…</div>
          </div>
          <div className="card">
            <label>Run it on your own computer</label>
            <div className="hint" style={{ marginBottom: '10px' }}>Got a faster machine? Download the relay + website bundle and run the generator locally. The README inside walks through setup — you invent your own keys, nothing secret is included.</div>
            <a href="/api/admin/wan/runner" download="wan-local-runner.zip" style={{ color: 'var(--accent)', fontSize: '.95rem' }}>⬇ Download wan-local-runner.zip</a>
          </div>
        </section>
      </main>
    </div>
  )
}
