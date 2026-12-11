/* Checkpoint 1 patch: six menu groups, isolated fixture rendering and responsive layout. */
(function () {
  const normalized = value => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const categoryKey = category => normalized((category && category.id || "") + " " + (category && category.name || ""));
  const section = (id, title, afterId) => {
    let node = document.getElementById(id);
    if (node) return node;
    node = document.createElement("section");
    node.id = id;
    node.className = "grp big qo-extra-group";
    node.innerHTML = '<div class="sec-h disp"></div><div class="row"></div>';
    node.querySelector(".sec-h").textContent = title;
    const after = document.getElementById(afterId);
    if (!after || !after.parentNode) throw new Error("Quick Order menu group anchor is missing: " + afterId);
    after.insertAdjacentElement("afterend", node);
    return node;
  };

  section("beans", "Beans", "tops");
  section("addons", "Add Ons", "beans");
  const proteinHeading = document.querySelector("#fills .sec-h");
  const veggieHeading = document.querySelector("#tops .sec-h");
  if (proteinHeading) proteinHeading.textContent = "Protein";
  if (veggieHeading) veggieHeading.textContent = "Veggies";

  const illustration = (name) => {
    const n = normalized(name);
    let main = "#e8b95f", detail = "#9a5b2d";
    if (n.includes("kidney")) { main = "#8e3c32"; detail = "#54221f"; }
    else if (n.includes("chick")) { main = "#e9c77f"; detail = "#b28a49"; }
    else if (n.includes("guac")) { main = "#78a94a"; detail = "#3d713c"; }
    else if (n.includes("egg")) { main = "#f0e6c9"; detail = "#e6b84f"; }
    else if (n.includes("nach")) { main = "#e7a83c"; detail = "#b56a24"; }
    else if (n.includes("hummus")) { main = "#e8d4a2"; detail = "#b58c53"; }
    else if (n.includes("mashed")) { main = "#e9dfc7"; detail = "#c4ad83"; }
    else if (n.includes("paprika")) { main = "#bf4c2e"; detail = "#e4a04d"; }
    else if (n.includes("garlic")) { main = "#e8e2ce"; detail = "#a6a083"; }
    const safeLabel = String(name).replace(/[&<>"]/g, "");
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120">' +
      '<defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".96"/><stop offset="1" stop-color="#d5d8d9"/></linearGradient>' +
      '<linearGradient id="food" x2=".2" y2="1"><stop stop-color="' + main + '"/><stop offset="1" stop-color="' + detail + '"/></linearGradient></defs>' +
      '<rect x="5" y="5" width="170" height="110" rx="12" fill="url(#bg)" stroke="#9da5a8" stroke-width="3"/>' +
      '<ellipse cx="90" cy="66" rx="69" ry="39" fill="#59635e" opacity=".18"/>' +
      '<ellipse cx="90" cy="61" rx="68" ry="38" fill="#f6f0e4" stroke="#b4a997" stroke-width="5"/>' +
      '<ellipse cx="90" cy="57" rx="59" ry="29" fill="url(#food)"/>' +
      '<g fill="' + main + '" stroke="' + detail + '" stroke-width="2">' +
      '<ellipse cx="57" cy="49" rx="13" ry="9" transform="rotate(-24 57 49)"/>' +
      '<ellipse cx="88" cy="72" rx="12" ry="8" transform="rotate(18 88 72)"/>' +
      '<ellipse cx="119" cy="48" rx="14" ry="9" transform="rotate(-18 119 48)"/>' +
      '<ellipse cx="132" cy="69" rx="10" ry="7" transform="rotate(22 132 69)"/>' +
      '<ellipse cx="72" cy="80" rx="9" ry="6" transform="rotate(-15 72 80)"/></g>' +
      '<path d="M35 59 Q55 20 90 35 T145 54" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="5"/>' +
      '<text x="90" y="105" font-family="Arial,sans-serif" font-size="10" font-weight="700" fill="#35433c" text-anchor="middle">' +
      safeLabel + '</text></svg>';
    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  };

  const assignMissingAsset = (item, category, menuGroup) => {
    const n = normalized(item.name);
    const hasMenuImage = category.itemImages && category.itemImages[item.name];
    if (menuGroup === "veggies" && n === "greens") {
      item.src = IMG["greens.webp"];
      return;
    }
    if (menuGroup === "addons" || n.includes("hummus") || n.includes("mashed potato")) {
      item.src = hasMenuImage || illustration(item.name);
    }
  };

  const originalBottle = bottle;
  bottle = function (item) {
    if (!item || !item.genericBottle) return originalBottle(item);
    const label = String(item.apiName || item.name || "Dressing").replace(/[&<>"]/g, "");
    return '<div class="bot qo-generic-bottle" style="--qo-bottle:' + (item.c || "#c65b36") +
      ';--qo-bottle-light:' + (item.h || "#f2b17b") + '">' +
      '<div class="qo-bottle-cap"></div><div class="qo-bottle-neck"></div><div class="qo-bottle-body">' +
      '<div class="qo-bottle-label"><b>UNDERGROUND</b><span>' + label.toUpperCase() + '</span></div></div></div>';
  };

  const originalPicks = picks;
  picks = function () {
    originalPicks();
    const renderExtra = (items, selector, offset) => {
      const one = (item, index) => {
        const visual = item.menuGroup === "beans"
          ? '<div class="heap tub"><img class="cb" src="' + CUP + '" alt=""><div class="fill fsrc" style="background-image:url(&quot;' + item.src + '&quot;)"></div><img src="' + CUPF + '" alt=""></div>'
          : '<div class="heap pan"><div class="well fsrc" style="background-image:url(&quot;' + item.src + '&quot;)"></div></div>';
        const dot = '<b><img src="' + item.src + '" alt=""></b>';
        return '<button class="pick" data-id="' + item.id + '" style="--d:' +
          (0.15 + (index + offset) * 0.05).toFixed(2) + 's" aria-pressed="false">' +
          visual + '<span class="pill">' + dot + item.name + '</span></button>';
      };
      const row = document.querySelector(selector);
      if (row) row.innerHTML = (items || []).map(one).join("");
    };
    renderExtra(M.beans, "#beans .row", 2);
    renderExtra(M.addons, "#addons .row", 4);
    qoAddScoopControls();
  };

  const originalRebuildMenu = qoRebuildMenu;
  qoRebuildMenu = function (categories) {
    if (!Array.isArray(categories) || !categories.length) return originalRebuildMenu(categories);
    const find = pattern => categories.find(category => pattern.test(categoryKey(category))) || null;
    const base = find(/\bbase\b|foundation/);
    const protein = find(/\bprotein\b|filling/);
    const beans = find(/\bbeans?\b|pulses?/);
    const veggies = categories.find(category => category.selectionMode === "VEGETABLE_MIX" ||
      /\bveggies?\b|vegetables?/.test(categoryKey(category))) || null;
    const dressing = find(/\bdressing\b|\bsauces?\b/);
    const addons = find(/add\s*ons?|extras?/) || find(/\btoppings?\b/);
    const used = new Set();
    const make = (category, menuGroup, renderCategory) => category
      ? (category.items || []).map((name, index) => {
          const item = qoItem(renderCategory, category, String(name), index, used);
          item.menuGroup = menuGroup;
          const normalizedName = normalized(name);
          if (menuGroup === "addons") item.id = "addon_" + normalizedName.replace(/\s+/g, "_");
          else if (menuGroup === "veggies" && normalizedName === "greens") item.id = "top_greens";
          else if (menuGroup === "veggies" && normalizedName === "roasted") item.id = "roast";
          else if (menuGroup === "dressing" && normalizedName === "paprika") item.id = "dressing_paprika";
          else if (menuGroup === "dressing" && normalizedName === "hung curd garlic") item.id = "dressing_garlic";
          else if (menuGroup === "base" && normalizedName === "quinoa") item.id = "quinoa";
          else if (menuGroup === "base" && normalizedName === "hummus") item.id = "hummus";
          else if (menuGroup === "base" && normalizedName === "mashed potato") item.id = "mashed_potato";
          used.add(item.id);
          assignMissingAsset(item, category, menuGroup);
          if (menuGroup === "dressing" && /^(paprika|hung curd garlic)$/i.test(String(name))) {
            const sourceKey = /^paprika$/i.test(String(name)) ? "chipotle" : "hung";
            if (SAUCETEX && SAUCETEX[sourceKey]) SAUCETEX[item.id] = SAUCETEX[sourceKey];
            if (SAUCEIMG && SAUCEIMG[sourceKey]) SAUCEIMG[item.id] = SAUCEIMG[sourceKey];
          }
          return item;
        })
      : [];
    const aliasBowlBase = (alias, source) => {
      for (const key of Object.keys(BOWLIMG)) {
        if (key === source || key.startsWith(source + "_")) {
          const next = alias + key.slice(source.length);
          if (!BOWLIMG[next]) BOWLIMG[next] = BOWLIMG[key];
        }
      }
      for (const key of Object.keys(BOWLGEO)) {
        if (key === source || key.startsWith(source + "_")) {
          const next = alias + key.slice(source.length);
          if (!BOWLGEO[next]) BOWLGEO[next] = BOWLGEO[key];
        }
      }
    };
    aliasBowlBase("quinoa", "brown");
    aliasBowlBase("hummus", "white");
    aliasBowlBase("mashed_potato", "white");

    const groups = {
      base: make(base, "base", "base"),
      fill: make(protein, "protein", "fill"),
      sauce: make(dressing, "dressing", "sauce"),
      top: make(veggies, "veggies", "top"),
      beans: make(beans, "beans", "top"),
      addons: make(addons, "addons", "top")
    };

    for (const key of ["base", "fill", "sauce", "top"]) M[key].splice(0, M[key].length, ...groups[key]);
    M.beans = groups.beans;
    M.addons = groups.addons;
    Object.keys(ALL).forEach(id => delete ALL[id]);
    for (const key of ["base", "fill", "sauce", "top", "beans", "addons"]) {
      for (const item of M[key]) {
        item.cat = key === "beans" || key === "addons" ? "top" : key;
        item.src = item.src || IMG[(item.img || item.id) + ".webp"] || illustration(item.name);
        ALL[item.id] = item;
        if (item.apiCategoryId) PRICE[item.id] = item.apiPrice;
      }
    }
    Object.keys(PRICE).forEach(id => { if (!ALL[id]) delete PRICE[id]; });
    LIM.top = Math.max(8, Number(veggies && veggies.maxSelections || 3) +
      Number(beans && beans.maxSelections || 2) + Number(addons && addons.maxSelections || 3));
    S = { base: null, fill: [], sauce: [], top: [], scoops: {} };
    hist.length = 0;
    picks();
    fit();
    render();
    Object.values(ALL).forEach(item => {
      const image = new Image();
      image.onload = () => { ASP[item.id] = image.naturalHeight / image.naturalWidth; };
      image.src = item.src;
    });
    qoReportHeight();
  };

  /* Expand the authored bowl placements for the full approved menu selection range. */
  const makeDenseLayout = (count, front) => {
    const columns = Math.min(4, Math.ceil(Math.sqrt(count * 1.25)));
    const rows = Math.ceil(count / columns);
    const width = Math.max(78, 136 - (count - 4) * 7);
    return Array.from({ length: count }, (_, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const x = columns === 1 ? 230 : 230 + (column - (columns - 1) / 2) * Math.min(110, 340 / (columns - 1));
      const y = front
        ? 220 + (row - (rows - 1) / 2) * 30
        : 162 + (row - (rows - 1) / 2) * 74;
      return [x, y, width];
    });
  };
  for (let count = 5; count <= 12; count++) {
    SEC[count - 1] = makeDenseLayout(count, false);
    FRONT[count - 1] = makeDenseLayout(count, true);
  }

  /* Enforce the requested category rules without changing the authored animations. */
  LIM.sauce = 5;

  /* Base mix: allow two bases, splitting one base scoop into half portions. */
  const originalAdjustScoop = adjustScoop;
  adjustScoop = function (id, delta) {
    const item = ALL[id];
    if (item && item.cat === "base") {
      const primary = S.base === id;
      const secondary = S.baseSecondary === id;
      if (!primary && !secondary) return;

      const paired = Boolean(S.base && S.baseSecondary);
      const current = Number(S.scoops && S.scoops[id] != null ? S.scoops[id] : 1);

      // At the minimum half scoop, minus removes this base and restores the
      // shared half to the remaining base.
      if (paired && delta < 0 && current <= 0.5) {
        hist.push(JSON.stringify(S));
        const otherId = primary ? S.baseSecondary : S.base;
        const otherScoops = Number(S.scoops && S.scoops[otherId] != null ? S.scoops[otherId] : 0.5);
        if (primary) S.base = otherId;
        delete S.baseSecondary;
        delete S.scoops[id];
        S.scoops[otherId] = Math.min(20, otherScoops + 0.5);
        render();
        cap(nm(ALL[otherId]) + " · " + S.scoops[otherId] + " scoops.");
        return;
      }

      const minimum = paired ? 0.5 : 0;
      const next = Math.max(minimum, Math.min(20, current + delta));
      if (next === current) return;
      hist.push(JSON.stringify(S));
      if (!paired && next === 0) {
        S.base = null;
        delete S.baseSecondary;
        delete S.scoops[id];
      } else {
        S.scoops[id] = next;
      }
      render();
      cap(next === 0 ? nm(item) + " removed." : nm(item) + " · " + next + " scoops.");
      return;
    }

    if (item && item.cat === "fill" && delta > 0) {
      const currentProteinScoops = S.fill.reduce((sum, selectedId) =>
        sum + Number(S.scoops && S.scoops[selectedId] || 1), 0);
      if (currentProteinScoops + delta > 2) {
        toast("Protein is limited to 2 scoops per bowl.");
        return;
      }
    }
    return originalAdjustScoop(id, delta);
  };

  const originalAct = act;
  act = async function (button, from, dropStart) {
    const item = ALL[button && button.dataset && button.dataset.id];

    if (item && item.cat === "base") {
      const alreadySelected = S.base === item.id || S.baseSecondary === item.id;
      if (alreadySelected) {
        adjustScoop(item.id, 1);
        return;
      }
      if (S.base && S.baseSecondary) {
        toast("Choose up to 2 bases.");
        return;
      }
      if (S.base) {
        const firstBaseId = S.base;
        const firstBaseScoops = Number(S.scoops && S.scoops[firstBaseId] || 1);
        const result = await originalAct(button, from, dropStart);
        if (S.base === item.id) {
          S.base = firstBaseId;
          S.baseSecondary = item.id;
          S.scoops[firstBaseId] = Math.max(0.5, firstBaseScoops - 0.5);
          S.scoops[item.id] = 0.5;
          render();
          cap(ALL[firstBaseId].name + " + " + item.name + " · ½ scoop each.");
        }
        return result;
      }
    }

    if (item && item.cat === "fill") {
      const currentProteinScoops = S.fill.reduce((sum, selectedId) =>
        sum + Number(S.scoops && S.scoops[selectedId] || 1), 0);
      if (currentProteinScoops + 1 > 2) {
        toast("Protein is limited to 2 scoops per bowl.");
        return;
      }
    }
    if (item && item.cat === "top" && !S.top.includes(item.id)) {
      const categoryCount = S.top.filter(id => ALL[id] && ALL[id].apiCategoryId === item.apiCategoryId).length;
      const categoryLimit = item.apiMaxSelections == null ? LIM.top : item.apiMaxSelections;
      if (S.top.length >= LIM.top || categoryCount >= categoryLimit) {
        const label = item.menuGroup === "beans" ? "beans" : "vegetables";
        toast("Choose up to " + categoryLimit + " " + label + ".");
        return;
      }
    }

    const result = await originalAct(button, from, dropStart);

    // Existing half-scoop vegetable and bean behavior remains unchanged.
    if (item && item.apiSelectionMode === "HALF_SCOOP_PAIR" && item.cat === "top") {
      const group = S.top.filter(id => ALL[id] && ALL[id].apiCategoryId === item.apiCategoryId);
      if (group.length === 2) {
        group.forEach(id => { S.scoops[id] = 0.5; });
      } else if (group.length === 1) {
        S.scoops[group[0]] = 1;
      }
      render();
    }
    return result;
  };

  /* Add the second base to the existing builder payload and restore it on edits. */
  const originalSelectedItems = qoSelectedItems;
  qoSelectedItems = function () {
    const result = originalSelectedItems();
    if (S.baseSecondary) {
      const item = ALL[S.baseSecondary];
      if (item && item.apiCategoryId) {
        result.splice(S.base ? 1 : 0, 0, {
          name: item.apiName,
          category: item.apiCategoryId,
          scoops: Number(S.scoops && S.scoops[S.baseSecondary] || 0.5)
        });
      }
    }
    return result;
  };

  const originalLoadSelections = qoLoadSelections;
  qoLoadSelections = function (items) {
    const baseEntries = (Array.isArray(items) ? items : [])
      .filter(entry => entry && entry.category === "base").slice(0, 2);
    const nonBaseEntries = (Array.isArray(items) ? items : [])
      .filter(entry => !entry || entry.category !== "base");
    originalLoadSelections(nonBaseEntries);
    baseEntries.forEach((entry, index) => {
      const item = Object.values(ALL).find(candidate =>
        candidate.apiCategoryId === entry.category && candidate.apiName === entry.name);
      if (!item) return;
      if (index === 0 || !S.base) {
        S.base = item.id;
      } else {
        S.baseSecondary = item.id;
      }
      S.scoops[item.id] = Number(entry.scoops || (index === 1 ? 0.5 : 1));
    });
    render();
    qoReportHeight();
  };

  /* Ticket: show both base portions and the total base scoops on one line. */
  const originalRender = render;
  render = function (hide) {
    originalRender(hide);
    const money = value => Number.isInteger(value) ? String(value) : value.toFixed(1);
    const baseScoops = value => {
      if (value === 0.5) return "½";
      if (Number.isInteger(value)) return String(value);
      if (Number.isInteger(value - 0.5)) return "½ + " + String(value - 0.5);
      return money(value);
    };
    const ticketLine = (id, label) => {
      const item = ALL[id];
      const scoops = Number(S.scoops && S.scoops[id] || 1);
      const unit = Number(item && (item.apiPrice != null ? item.apiPrice : PRICE[id]) || 0);
      return label + " × " + money(scoops) + " — ₹" + money(unit * scoops);
    };
    const rows = [];
    const baseIds = [S.base, S.baseSecondary].filter(Boolean);
    if (baseIds.length === 2) {
      const totalScoops = baseIds.reduce((sum, id) => sum + Number(S.scoops && S.scoops[id] || 0.5), 0);
      const totalPrice = baseIds.reduce((sum, id) =>
        sum + Number(ALL[id].apiPrice || 0) * Number(S.scoops && S.scoops[id] || 0.5), 0);
      const parts = baseIds.map(id =>
        ALL[id].name + " × " + baseScoops(Number(S.scoops && S.scoops[id] || 0.5)) + " scoop");
      rows.push("Base: " + parts.join(", ") + " (" + money(totalScoops) +
        " scoops total) — ₹" + money(totalPrice));
    } else if (S.base) {
      rows.push(ticketLine(S.base, ALL[S.base].name));
    }
    S.fill.forEach(id => rows.push(ticketLine(id, nm(ALL[id]))));
    S.sauce.forEach(id => rows.push(ticketLine(id, ALL[id].name + " dressing")));

    const paired = new Map();
    S.top.forEach(id => {
      const item = ALL[id];
      if (item && item.apiSelectionMode === "HALF_SCOOP_PAIR") {
        if (!paired.has(item.apiCategoryId)) paired.set(item.apiCategoryId, []);
        paired.get(item.apiCategoryId).push(id);
      } else {
        rows.push(ticketLine(id, item ? item.name : id));
      }
    });
    for (const ids of paired.values()) {
      const names = ids.map(id => ALL[id].name);
      const totalScoops = ids.reduce((sum, id) => sum + Number(S.scoops && S.scoops[id] || 1), 0);
      const totalPrice = ids.reduce((sum, id) =>
        sum + Number(ALL[id].apiPrice || 0) * Number(S.scoops && S.scoops[id] || 1), 0);
      const label = ids.length === 2 && ids.every(id => Number(S.scoops && S.scoops[id] || 1) === 0.5)
        ? names.join(", ") + " (½ scoop each · 1 scoop total)"
        : names.join(", ") + " × " + money(totalScoops) + " scoop";
      rows.push(label + " — ₹" + money(totalPrice));
    }
    const list = document.querySelector("#clist");
    if (list) list.innerHTML = rows.length
      ? rows.map(row => "<li>" + esc(row) + "</li>").join("")
      : '<li style="opacity:.6">Fresh ingredients.<br>Built by you.</li>';

    $$('.pick').forEach(button => {
      const id = button.dataset.id;
      const selected = S.base === id || S.baseSecondary === id ||
        S.fill.includes(id) || S.sauce.includes(id) || S.top.includes(id);
      button.classList.toggle("sel", selected);
      button.setAttribute("aria-pressed", String(selected));
    });

    // Keep scoop controls in sync for the selected base(s) only.
    // Other ingredient controls remain handled by the original builder render.
    document.querySelectorAll("#bases .pick").forEach(button => {
      const id = button.dataset.id;
      const selected = id === S.base || id === S.baseSecondary;
      button.classList.toggle("sel", selected);
      button.setAttribute("aria-pressed", String(selected));
      const controls = button.parentElement && button.parentElement.querySelector(".scoop-controls");
      if (controls) {
        controls.classList.toggle("visible", selected);
        const value = controls.querySelector(".scoop-value");
        const quantity = selected ? Number(S.scoops && S.scoops[id] != null ? S.scoops[id] : 1) : 0;
        if (value) value.textContent = quantity === 0.5 ? "½" :
          (Number.isInteger(quantity) ? String(quantity) : quantity.toFixed(1));
      }
    });

    const selectedIds = [...baseIds, ...S.fill, ...S.sauce, ...S.top];
    const totalScoops = selectedIds.reduce((sum, id) =>
      sum + Number(S.scoops && S.scoops[id] || 1), 0);
    const count = document.querySelector("#count");
    if (count) count.textContent = rows.length + " picks · " + money(totalScoops) +
      " scoop" + (totalScoops === 1 ? "" : "s");
  };

  const responsiveStyle = document.createElement("style");
  responsiveStyle.id = "quick-order-six-category-responsive";
  responsiveStyle.textContent = [
    ".land #bases .row,.land #fills .row{max-height:590px;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin;padding:8px 5px 12px}",
    ".land #tops,.land #beans,.land #addons{position:absolute;left:1240px;width:330px;display:flex;flex-direction:column;align-items:center;gap:8px}",
    ".land #tops{top:84px}.land #beans{top:330px}.land #addons{top:575px}",
    ".land #tops .row,.land #beans .row,.land #addons .row{display:flex;flex-direction:row;justify-content:flex-start;align-items:flex-start;width:100%;max-height:172px;overflow-x:auto;overflow-y:hidden;gap:10px;padding:10px 4px 12px;overscroll-behavior-x:contain;scrollbar-width:thin}",
    ".land #tops .pick-option,.land #beans .pick-option,.land #addons .pick-option{flex:0 0 132px;width:132px;max-width:132px}",
    ".land #tops .pan,.land #beans .pan,.land #addons .pan{width:124px;height:82px}",
    ".land #tops .tub,.land #beans .tub,.land #addons .tub{width:120px;height:124px}",
    ".land #tops .pill,.land #beans .pill,.land #addons .pill{max-width:132px;white-space:normal;justify-content:center;text-align:center}",
    ".land #beans .sec-h,.land #addons .sec-h{margin-top:0}",
    ".land #bar{max-width:calc(1600px - 650px)}",
    "#addons{display:none!important}",
    ".qo-generic-bottle{width:62px;height:168px;position:relative;filter:drop-shadow(0 12px 8px #0005)}",
    ".qo-bottle-cap{position:absolute;left:39%;top:0;width:22%;height:15%;border-radius:5px 5px 2px 2px;background:#178b5e}",
    ".qo-bottle-neck{position:absolute;left:33%;top:12%;width:34%;height:19%;border-radius:5px 5px 2px 2px;background:linear-gradient(90deg,var(--qo-bottle),var(--qo-bottle-light),var(--qo-bottle))}",
    ".qo-bottle-body{position:absolute;left:8%;right:8%;top:27%;bottom:3%;border-radius:12px 12px 15px 15px;background:linear-gradient(90deg,var(--qo-bottle),var(--qo-bottle-light) 45%,var(--qo-bottle))}",
    ".qo-bottle-label{position:absolute;left:4%;right:4%;top:25%;height:45%;background:#fff5e7;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:5px;color:#183c2d}",
    ".qo-bottle-label b{font-size:5px;letter-spacing:.2px}.qo-bottle-label span{font-family:Arial,sans-serif;font-size:7px;line-height:1.1;font-weight:900}",
    ".port #beans,.port #addons{position:relative;left:auto;top:auto;width:100%;order:7;display:flex;flex-direction:column;align-items:flex-start}",
    ".port #addons{order:8}",
    ".port #beans .row,.port #addons .row{display:flex;gap:24px;width:100%;box-sizing:border-box;overflow-x:auto;scroll-snap-type:x mandatory;padding:12px 2px 14px;align-items:flex-end}",
    ".port #beans .pick-option,.port #addons .pick-option,.port #tops .pick-option{flex:0 0 132px;width:132px;max-width:132px;scroll-snap-align:start}",
    ".port #tops .pan,.port #beans .pan,.port #addons .pan{width:132px;height:88px}",
    ".port #tops .tub,.port #beans .tub,.port #addons .tub{width:118px;height:122px}",
    "@media(max-width:520px){.port #beans .pick-option,.port #addons .pick-option,.port #tops .pick-option{flex-basis:124px;width:124px;max-width:124px}}",
    ".port .grp .row{gap:24px}",
    ".port #beans .row,.port #addons .row{gap:24px}",
    ".port #beans .sec-h,.port #addons .sec-h{align-self:flex-start}",
    ".port #bases .row>.pick-option,.port #fills .row>.pick-option{flex:0 0 132px;width:132px;max-width:132px;min-width:132px;scroll-snap-align:start}"
  ].join("\n");
  document.head.appendChild(responsiveStyle);

  const originalFit = fit;
  fit = function () { originalFit(); qoReportHeight(); };
  // The parent owns the browser viewport; an expanded portrait iframe does not
  // receive a resize when the outer browser changes size or orientation.
  window.addEventListener("message", event => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    if (event.data && event.data.type === "USB_QUICK_ORDER_VIEWPORT") fit();
  });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", () => fit(), { passive:true });
  const observer = new ResizeObserver(() => {
    if (window.__qoHeightFrame) cancelAnimationFrame(window.__qoHeightFrame);
    window.__qoHeightFrame = requestAnimationFrame(() => qoReportHeight());
  });
  observer.observe(document.documentElement);
  observer.observe(document.body);
})();