
(function(){
  const cfg = window.STUDY_SWEEP_CONFIG || {};
  const $app = document.getElementById('app');

  // Prices
  const PRICES = {
    oneTime: { "Light Clean": 35, "Standard Clean": 50, "Deep Clean": 75, "Organize": 40 },
    subscriptions: { weeklyStandard: 8.99, weeklyDeep: 14.99, semesterBundle: 360 },
    promo: { weeklyDeepFirstMonth: 12.99, freeOrganization: true }
  };

  function calculateOrder({ plan, service, addOrg, firstTimeWeeklyDeep }){
    const weeksPerMonth = 4;
    const summary = { subtotal: 0, details: [], recurring: false, firstMonthTotal: null };
    if (plan === "one-time"){
      const base = PRICES.oneTime[service] || 0;
      let orgAdd = addOrg ? PRICES.oneTime["Organize"] : 0;
      summary.subtotal = base + orgAdd;
      summary.details.push(`${service}: $${base}`);
      if (addOrg) summary.details.push(`Organization add-on: $${orgAdd}`);
      return summary;
    }
    if (plan === "weekly-standard"){
      summary.recurring = true;
      summary.subtotal = PRICES.subscriptions.weeklyStandard;
      summary.firstMonthTotal = +(summary.subtotal * weeksPerMonth).toFixed(2);
      summary.details.push(`Weekly Standard Clean: $${summary.subtotal}/week`);
      return summary;
    }
    if (plan === "weekly-deep"){
      summary.recurring = true;
      const reg = PRICES.subscriptions.weeklyDeep;
      const promo = firstTimeWeeklyDeep ? PRICES.promo.weeklyDeepFirstMonth : reg;
      summary.subtotal = reg;
      summary.firstMonthTotal = +(promo * weeksPerMonth).toFixed(2);
      summary.details.push(`Weekly Deep Clean: $${reg}/week`);
      if (firstTimeWeeklyDeep) summary.details.push(`Promo: $${promo}/week first month + free organization`);
      return summary;
    }
    if (plan === "semester-bundle"){
      summary.subtotal = PRICES.subscriptions.semesterBundle;
      summary.details.push(`Semester Subscription: $${summary.subtotal}`);
      return summary;
    }
    return summary;
  }

  function saveBookingLocally(booking){
    try{
      const raw = localStorage.getItem("studySweepBookings") || "[]";
      const arr = JSON.parse(raw);
      arr.push({ booking, savedAt: new Date().toISOString() });
      localStorage.setItem("studySweepBookings", JSON.stringify(arr));
      return true;
    }catch(e){
      console.warn("Failed to save booking locally", e);
      return false;
    }
  }

  async function postBooking(booking){
    if (!cfg.ENDPOINT_URL) throw new Error("No endpoint configured");
    const resp = await fetch(cfg.ENDPOINT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(booking)
    });
    if (!resp.ok){
      const text = await resp.text();
      throw new Error("Server error: " + resp.status + " " + text);
    }
    return resp.json?.();
  }

  // Simple router
  function route(){
    const hash = location.hash.replace('#','');
    if (hash.startsWith('/book')) renderBook();
    else renderHome();
  }
  window.addEventListener('hashchange', route);

  function renderHome(){
    $app.innerHTML = `
      <section class="hero">
        <h1>Study hard. <span style="color:var(--accent)">We’ll sweep the rest.</span></h1>
        <p class="subtitle">Your Stan State dorm cleaning service — fast, affordable, and student‑friendly!</p>
        <div class="row center" style="justify-content:center;gap:8px">
          <a class="btn" href="#/book">Book Now</a>
          <a class="btn secondary" href="#/book">See Plans</a>
        </div>
      </section>

      <section class="section">
        <div class="grid cols-3">
          <div class="card"><div class="card-h">Light Clean - $35</div><div class="card-c">Basic tidy-up for quick refresh before study sessions.</div></div>
          <div class="card"><div class="card-h">Standard Clean - $50</div><div class="card-c">Full clean including dusting, wiping surfaces, and trash removal.</div></div>
          <div class="card"><div class="card-h">Deep Clean - $75</div><div class="card-c">Thorough cleaning, move-out ready, includes appliances and hard-to-reach spots.</div></div>
        </div>
      </section>

      <section class="section center">
        <div class="card" style="display:inline-block;max-width:720px">
          <div class="card-h">Special Subscriptions</div>
          <div class="card-c">
            <p>Weekly Standard Clean: $8.99/week</p>
            <p>Weekly Deep Clean: $14.99/week</p>
            <p>Semester Subscription (Standard + Organizing): $360</p>
            <p><span class="badge">Deal</span> First-time Weekly Deep Clean: $12.99/week for first month + ONE Organization FREE!</p>
          </div>
        </div>
      </section>

      <section class="section center">
        <h2>Why Choose Study Sweep?</h2>
        <p>• Fast and reliable student-run cleaning service</p>
        <p>• Affordable plans for every budget</p>
        <p>• Serving Stanislaus State dorms and apartments</p>
        <p>• Book easily with one click below!</p>
        <div style="margin-top:8px"><a class="btn" href="#/book">Book Now</a></div>
      </section>
    `;
  }

  function renderBook(){
    const state = {
      name: "",
      village: "1",
      unit: "",
      room: "",
      date: "",
      plan: "one-time",
      service: "Standard Clean",
      addOrg: false,
      firstTimeWeeklyDeep: true,
      status: { loading:false, success:null, message:null }
    };

    function updateSummary(){
      const order = calculateOrder(state);
      const list = order.details.map(d => `<div class="row"><span>✔️</span><div>${d}</div></div>`).join("");
      document.getElementById("summary-details").innerHTML = list;
      document.getElementById("summary-total").textContent = (order.firstMonthTotal || order.subtotal);
    }

    function onConfirm(){
      const order = calculateOrder(state);
      const booking = {
        createdAt: new Date().toISOString(),
        name: state.name,
        village: state.village,
        unit: state.unit,
        room: state.room,
        date: state.date,
        plan: state.plan,
        service: state.service,
        addOrganization: !!state.addOrg,
        promoFirstMonth: !!state.firstTimeWeeklyDeep,
        orderSummary: order
      };

      setStatus({ loading:true, success:null, message:null });

      (async () => {
        if (cfg.ENDPOINT_URL){
          try{
            await postBooking(booking);
            setStatus({ loading:false, success:true, message:"Booking confirmed and sent to the spreadsheet!" });
            clearForm();
            return;
          }catch(e){
            console.warn("POST failed, falling back to local save:", e);
          }
        }
        const ok = saveBookingLocally(booking);
        if (ok){
          setStatus({ loading:false, success:true, message:"Booking saved locally (no endpoint configured)." });
          clearForm();
        }else{
          setStatus({ loading:false, success:false, message:"Failed to save booking. Please copy your info and contact us." });
        }
      })();
    }

    function setStatus(s){
      state.status = s;
      const box = document.getElementById("status-box");
      if (!s.message){ box.innerHTML = ""; return; }
      box.innerHTML = `<div class="alert ${s.success ? 'success':'error'}">${s.message}</div>`;
    }
    function clearForm(){
      state.name = "";
      state.village = "1";
      state.unit = "";
      state.room = "";
      state.date = "";
      state.plan = "one-time";
      state.service = "Standard Clean";
      state.addOrg = false;
      state.firstTimeWeeklyDeep = true;
      document.getElementById("booking-form").reset();
      updateSummary();
    }

    $app.innerHTML = `
      <section class="section">
        <h2>Book Your Cleaning</h2>
        <div class="grid" style="grid-template-columns:2fr 1fr; gap:16px">
          <div class="card">
            <div class="card-h">Booking Details</div>
            <div class="card-c">
              <form id="booking-form" class="form-grid">
                <div>
                  <label class="label">Full Name</label>
                  <input class="input" id="f-name" placeholder="Your name">
                </div>
                <div class="form-grid cols-2">
                  <div>
                    <label class="label">Village</label>
                    <select class="select" id="f-village">
                      <option value="1">Village 1</option>
                      <option value="2">Village 2</option>
                      <option value="3">Village 3</option>
                    </select>
                  </div>
                  <div>
                    <label class="label">Unit</label>
                    <input class="input" id="f-unit" placeholder="e.g., B-203">
                  </div>
                </div>
                <div class="form-grid cols-2">
                  <div>
                    <label class="label">Room #</label>
                    <input class="input" id="f-room" placeholder="e.g., 2">
                  </div>
                  <div>
                    <label class="label">Preferred Date</label>
                    <input type="date" class="input" id="f-date">
                  </div>
                </div>
                <div>
                  <label class="label">Plan</label>
                  <select class="select" id="f-plan">
                    <option value="one-time">One‑Time</option>
                    <option value="weekly-standard">Weekly Standard</option>
                    <option value="weekly-deep">Weekly Deep</option>
                    <option value="semester-bundle">Semester Bundle</option>
                  </select>
                </div>
                <div>
                  <label class="label">Cleaning Level</label>
                  <select class="select" id="f-service">
                    <option>Light Clean</option>
                    <option selected>Standard Clean</option>
                    <option>Deep Clean</option>
                  </select>
                </div>
                <div class="row">
                  <input type="checkbox" id="f-addorg">
                  <label for="f-addorg">Add Organization ($40 one-time)</label>
                </div>
                <div class="row" id="promo-row">
                  <input type="checkbox" id="f-promo" checked>
                  <label for="f-promo">First‑time Promo: $12.99/week first month + ONE Organization free</label>
                </div>
                <div class="row" style="gap:8px;margin-top:6px">
                  <button type="button" id="btn-confirm" class="btn">Confirm Booking</button>
                  <button type="button" id="btn-save" class="btn secondary">Save Locally</button>
                  <a href="#/" class="btn ghost">Back to Home</a>
                </div>
                <div id="status-box"></div>
              </form>
            </div>
          </div>

          <div class="card">
            <div class="card-h">Order Summary</div>
            <div class="card-c">
              <div id="summary-details"></div>
              <div class="summary">Total: $<span id="summary-total">0</span></div>
              <small>Subscriptions show a 4‑week first month estimate.</small>
            </div>
          </div>
        </div>
      </section>
    `;

    // Wire inputs
    function q(id){ return document.getElementById(id); }
    q("f-name").addEventListener("input", e => { state.name = e.target.value; });
    q("f-village").addEventListener("change", e => { state.village = e.target.value; });
    q("f-unit").addEventListener("input", e => { state.unit = e.target.value; });
    q("f-room").addEventListener("input", e => { state.room = e.target.value; });
    q("f-date").addEventListener("change", e => { state.date = e.target.value; });
    q("f-plan").addEventListener("change", e => { 
      state.plan = e.target.value; 
      document.getElementById("promo-row").style.display = state.plan === "weekly-deep" ? "flex" : "none";
      updateSummary();
    });
    q("f-service").addEventListener("change", e => { state.service = e.target.value; updateSummary(); });
    q("f-addorg").addEventListener("change", e => { state.addOrg = e.target.checked; updateSummary(); });
    q("f-promo").addEventListener("change", e => { state.firstTimeWeeklyDeep = e.target.checked; updateSummary(); });

    q("btn-confirm").addEventListener("click", onConfirm);
    q("btn-save").addEventListener("click", () => {
      const order = calculateOrder(state);
      const ok = saveBookingLocally({ createdAt:new Date().toISOString(), ...state, order });
      setStatus(ok ? {loading:false, success:true, message:"Saved locally."} : {loading:false, success:false, message:"Local save failed."});
    });

    // Initial render
    document.getElementById("promo-row").style.display = state.plan === "weekly-deep" ? "flex" : "none";
    updateSummary();
  }

  // Dev tests (console)
  (function devTests(){
    try{
      localStorage.removeItem("studySweepBookings");
      saveBookingLocally({ test:true });
      console.assert(JSON.parse(localStorage.getItem("studySweepBookings")).length === 1, "Local save should store one record");
      let o = calculateOrder({ plan:"one-time", service:"Light Clean", addOrg:false });
      console.assert(o.subtotal === 35, "Light Clean should be $35");
      o = calculateOrder({ plan:"one-time", service:"Deep Clean", addOrg:true });
      console.assert(o.subtotal === 115, "Deep + org should be $115");
      o = calculateOrder({ plan:"weekly-standard" });
      console.assert(o.recurring && o.subtotal === 8.99 && o.firstMonthTotal === +(8.99*4).toFixed(2), "Weekly Standard math");
      o = calculateOrder({ plan:"weekly-deep", firstTimeWeeklyDeep:true });
      console.assert(o.recurring && o.firstMonthTotal === +(12.99*4).toFixed(2), "Weekly Deep first-month promo math");
      o = calculateOrder({ plan:"semester-bundle" });
      console.assert(o.subtotal === 360, "Semester bundle should be $360");
      console.debug("[Study Sweep] Dev tests passed");
    }catch(e){ console.error("[Study Sweep] Dev tests failed", e); }
  })();

  // Start app
  route();

})();