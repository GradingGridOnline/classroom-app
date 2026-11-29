// ===== The Google account linked to this GradingGrid account =====
// Your GradingGrid sign-in (Supabase email + password) can be any email address. Google features —
// Class Material files in Google Drive, emailing students through Gmail, Google Forms — use ONE Google
// account that you link in Settings → Google account. The link is saved with your GradingGrid data
// (google-link.json), so every computer you sign in on uses the same Google account, and choosing a
// different account in Google's window is caught instead of silently writing to the wrong Drive.
// The Drive backup keeps its own connection (drivebackup.js).
// Load after the storage providers, before app.js.
(function () {
  const FILE = "google-link.json";
  const OLD_KEY = "ggo-cm-google"; // the account Class Material remembered in this browser before linking existed
  const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
  const listeners = new Set();

  const GoogleLink = {
    email: "",
    _uid: null,
    _loading: null,
    uid() {
      try { return typeof storage !== "undefined" && storage && storage.isSignedIn() && storage.session ? storage.session.user.id : null; } catch (e) { return null; }
    },
    /** Loads the linked account for the signed-in user (once per user). Resolves to the email ("" = none). */
    async ready() {
      const uid = this.uid();
      if (!uid) { this.email = ""; this._uid = null; return ""; }
      if (this._uid === uid) return this.email;
      if (!this._loading) {
        this._loading = (async () => {
          let d = null;
          try { d = await storage.loadFile(FILE); } catch (e) {}
          let email = d && typeof d.email === "string" ? d.email : "";
          if (!d) { // never linked: adopt the account Class Material already used in this browser
            try { email = localStorage.getItem(OLD_KEY) || ""; } catch (e) {}
            if (email) { try { await storage.saveFile(FILE, { email, linkedAt: new Date().toISOString() }); } catch (e) {} }
          }
          this.email = email; this._uid = uid;
          this._notify();
        })().finally(() => { this._loading = null; });
      }
      await this._loading;
      return this.email;
    },
    async set(email) {
      await storage.saveFile(FILE, { email, linkedAt: new Date().toISOString() });
      this.email = email; this._uid = this.uid();
      try { localStorage.setItem(OLD_KEY, email); } catch (e) {}
      this._notify();
    },
    async unlink() {
      await storage.saveFile(FILE, { email: "", unlinkedAt: new Date().toISOString() });
      this.email = ""; this._uid = this.uid();
      try { localStorage.removeItem(OLD_KEY); } catch (e) {}
      this.forgetTokens();
      this._notify();
    },
    /** Signs out of Google in this browser (Class Material's token and the Gmail/Forms token). */
    forgetTokens() {
      try { if (storage && storage.google && storage.google.signOut) storage.google.signOut(); } catch (e) {}
      window.dispatchEvent(new CustomEvent("ggo-google-forget"));
    },
    /** Called after every Google sign-in with the account that was chosen. Links it if nothing is linked yet; otherwise it must be the linked account. */
    async accept(email) {
      await this.ready();
      if (!email || !this.uid()) return;
      if (!this.email) { await this.set(email); return; }
      if (same(email, this.email)) return;
      throw new Error(`You chose ${email}, but this GradingGrid account uses ${this.email} for Google. Try again and choose ${this.email} — or change the linked account in Settings → Google account.`);
    },
    /** Opens Google's account chooser (must be called from a click) and links the chosen account. */
    async pick() {
      await waitForGis();
      const token = await new Promise((resolve, reject) => {
        const client = google.accounts.oauth2.initTokenClient({
          client_id: APP_CONFIG.google.clientId,
          scope: "https://www.googleapis.com/auth/userinfo.email",
          callback: (r) => (r.error ? reject(new Error(r.error_description || r.error)) : resolve(r.access_token)),
          error_callback: (e) => reject(new Error(e && e.type === "popup_failed_to_open" ? "The Google window was blocked. Allow pop-ups for this site and try again." : "Google sign-in was cancelled.")),
        });
        client.requestAccessToken({ prompt: "select_account" });
      });
      const r = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: "Bearer " + token } });
      const j = await r.json().catch(() => ({}));
      try { google.accounts.oauth2.revoke(token, () => {}); } catch (e) {}
      if (!j.email) throw new Error("Google didn't say which account was chosen. Please try again.");
      if (this.email && !same(this.email, j.email)) this.forgetTokens(); // switching accounts: drop the old account's sign-ins
      await this.set(j.email);
      return j.email;
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    _notify() { listeners.forEach((fn) => { try { fn(this.email); } catch (e) {} }); },
  };
  window.GoogleLink = GoogleLink;

  async function waitForGis() {
    const t0 = Date.now();
    while (!(window.google && google.accounts && google.accounts.oauth2)) {
      if (Date.now() - t0 > 8000) throw new Error("Google's sign-in library didn't load. Check your connection and reload.");
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  // ----- Settings → Google account -----
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let block = null, draw = () => {};
  function buildSettings() {
    const account = document.getElementById("account-block");
    if (!account || (block && document.body.contains(block))) return;
    block = mk("div", "settings-block"); block.id = "google-link-block";
    block.appendChild(mk("h3", "", "Google account"));
    block.appendChild(mk("p", "hint",
      "The Google account where Class Material keeps your slideshows, documents and spreadsheets (in the Drive folder “GradingGrid Class Material”). " +
      "Emailing students and quiz/email Google Forms use it too. It doesn't have to match the email you sign in to GradingGrid with — for example, sign in with your school address and link a Gmail account here. " +
      "GradingGrid can only see the Drive files it made itself."));
    const who = mk("p", "glink-row"); const linked = mk("p", "glink-row");
    block.append(who, linked);
    const acts = mk("div", "periods-actions");
    const pickBtn = mk("button", "btn btn-primary btn-small"); pickBtn.type = "button";
    const unBtn = mk("button", "btn btn-ghost btn-small", "Unlink"); unBtn.type = "button";
    const st = mk("span", "status");
    acts.append(pickBtn, unBtn, st); block.appendChild(acts);
    block.appendChild(mk("p", "hint", "The Drive backup (further down) has its own Google connection."));
    account.parentNode.insertBefore(block, account.nextSibling);

    draw = () => {
      const on = !!GoogleLink.uid();
      block.hidden = !on;
      let me = ""; try { me = on && storage.session.user.email ? storage.session.user.email : ""; } catch (e) {}
      who.textContent = ""; who.append(mk("b", "", "GradingGrid sign-in: "), document.createTextNode(me || "—"));
      linked.textContent = ""; linked.append(mk("b", "", "Linked Google account: "), document.createTextNode(GoogleLink.email || "none yet"));
      pickBtn.textContent = GoogleLink.email ? "Change Google account…" : "Link a Google account";
      unBtn.hidden = !GoogleLink.email;
    };
    pickBtn.addEventListener("click", async () => {
      if (GoogleLink.email && !confirm(`Change the linked Google account?\n\nFiles already made in ${GoogleLink.email}'s Drive stay there; GradingGrid can't open them from a different Google account.`)) return;
      st.textContent = "Opening Google…";
      try { const e = await GoogleLink.pick(); st.textContent = `Linked ${e} ✓`; } catch (e) { st.textContent = e.message; }
      draw();
    });
    unBtn.addEventListener("click", async () => {
      if (!confirm(`Unlink ${GoogleLink.email}?\n\nYour files stay in that Drive. Next time you use a Google feature, you'll be asked which account to link.`)) return;
      try { await GoogleLink.unlink(); st.textContent = "Unlinked."; } catch (e) { st.textContent = `Couldn't unlink: ${e.message}`; }
      draw();
    });
    draw();
  }
  GoogleLink.onChange(() => draw());

  const css = mk("style");
  css.textContent = "#google-link-block .glink-row { margin: 4px 0; }";
  document.head.appendChild(css);

  let lastUid;
  function tick() {
    buildSettings();
    const uid = GoogleLink.uid();
    if (uid !== lastUid) { lastUid = uid; GoogleLink.ready().then(() => draw()); draw(); }
  }
  setInterval(tick, 1000);
  tick();
})();
