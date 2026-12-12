// Объявления, переписка и личный кабинет. Работает вместе с index.html.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = n => Number(n || 0).toLocaleString("ru-RU") + " ₸";
  const view = () => $("marketView");
  const fail = e => `<p class="msg">Ошибка: ${esc(e.message)}</p>`;
  const S = 'style="width:100%;padding:12px;margin:6px 0;border:1px solid var(--line);border-radius:8px;font-size:16px;font-family:Arial,sans-serif"';
  let timer = null;

  async function uid() { const { data } = await db.auth.getSession(); return data.session ? data.session.user.id : null; }
  function show(on) { $("home").classList.toggle("hidden", on); view().classList.toggle("hidden", !on); }

  function go(tab) {
    clearInterval(timer);
    document.querySelectorAll("#nav button").forEach(b => b.className = b.dataset.tab === tab ? "" : "alt");
    show(tab !== "home");
    if (tab === "market") market(); else if (tab === "mine") mine(); else if (tab === "chats") chats();
    window.scrollTo(0, 0);
  }

  function row(l, me, mine) {
    const img = l.photo ? `<img src="${esc(l.photo)}" alt="" style="width:90px;height:90px;object-fit:cover;border-radius:8px">` : "";
    const b = 'class="alt" style="padding:6px 10px;font-size:13px"';
    let act;
    if (mine) act = (l.status === "active" ? `<button data-sold="${l.id}" ${b}>Продано</button> ` : "<i>Продано</i> ") + `<button data-del="${l.id}" ${b}>Удалить</button>`;
    else if (l.seller_id === me) act = "<i>Ваше объявление</i>";
    else act = `<button data-chat="${l.id}" style="padding:8px 12px;font-size:14px">Написать продавцу</button>`;
    return `<div class="hist" style="align-items:flex-start;cursor:default">${img}<div><b>${esc(l.title)}</b><br>${money(l.price)} · ${esc(l.city)}<br>${esc(l.description)}<br><span style="display:inline-block;margin-top:6px">${act}</span></div></div>`;
  }

  async function market() {
    view().innerHTML = '<div class="card"><h2>Объявления</h2><div id="list">Загрузка…</div></div>';
    const me = await uid();
    const { data, error } = await db.from("listings").select("*").eq("status", "active").order("created_at", { ascending: false }).limit(30);
    $("list").innerHTML = error ? fail(error) : data.length ? data.map(l => row(l, me)).join("") : "<p>Пока нет объявлений. Нажмите «Продажа» после анализа вещи.</p>";
  }
  async function mine() {
    view().innerHTML = '<div class="card"><h2>Мои объявления</h2><div id="list">Загрузка…</div></div>';
    const me = await uid();
    const { data, error } = await db.from("listings").select("*").eq("seller_id", me).order("created_at", { ascending: false });
    $("list").innerHTML = error ? fail(error) : data.length ? data.map(l => row(l, me, true)).join("") : "<p>У вас пока нет объявлений.</p>";
  }
  async function chats() {
    view().innerHTML = '<div class="card"><h2>Сообщения</h2><div id="list">Загрузка…</div></div>';
    const me = await uid();
    const { data, error } = await db.from("conversations").select("id, buyer_id, listings(title)").order("created_at", { ascending: false });
    $("list").innerHTML = error ? fail(error) : data.length ? data.map(c => { const t = c.listings ? c.listings.title : "Объявление удалено"; return `<div class="hist" data-conv="${c.id}" data-title="${esc(t)}"><div><b>${esc(t)}</b><br>${c.buyer_id === me ? "Вы покупатель" : "Вы продавец"}</div></div>`; }).join("") : "<p>Переписок пока нет. Откройте «Объявления» и напишите продавцу.</p>";
  }

  async function openChat(cid, title) {
    clearInterval(timer); show(true);
    view().innerHTML = `<div class="card"><button data-tab="chats" class="alt" style="padding:6px 12px;font-size:14px">← Назад</button><h2 style="margin-top:10px">${esc(title)}</h2><div id="msgs" style="max-height:340px;overflow:auto;font-family:Arial,sans-serif;font-size:15px"></div><div style="display:flex;gap:8px;margin-top:10px"><input id="txt" type="text" maxlength="2000" placeholder="Сообщение" style="flex:1;padding:12px;border:1px solid var(--line);border-radius:8px;font-size:16px"><button id="send">Отправить</button></div><p class="msg" id="chatErr"></p></div>`;
    const me = await uid(); let last = -1;
    async function load() {
      const { data, error } = await db.from("messages").select("*").eq("conversation_id", cid).order("created_at", { ascending: true });
      if (!$("msgs")) return clearInterval(timer);
      if (error) { $("chatErr").textContent = error.message; return; }
      if (data.length === last) return; last = data.length;
      $("msgs").innerHTML = data.length ? data.map(m => { const mm = m.sender_id === me; return `<div style="text-align:${mm ? "right" : "left"};margin:6px 0"><span style="display:inline-block;padding:8px 12px;border-radius:12px;background:${mm ? "#2f6b4f;color:#fff" : "#e6dcc8"};max-width:80%;text-align:left">${esc(m.body)}</span></div>`; }).join("") : "<p>Напишите первое сообщение.</p>";
      $("msgs").scrollTop = 1e9;
    }
    $("send").onclick = async () => {
      const t = $("txt").value.trim(); if (!t) return;
      $("txt").value = "";
      const { error } = await db.from("messages").insert({ conversation_id: cid, body: t });
      $("chatErr").textContent = error ? "Не отправлено: " + error.message : "";
      load();
    };
    $("txt").onkeydown = e => { if (e.key === "Enter") $("send").click(); };
    await load(); timer = setInterval(load, 4000); // новые сообщения подтягиваются каждые 4 секунды
  }

  async function startChat(lid) {
    const me = await uid();
    const { data: l, error } = await db.from("listings").select("seller_id,title").eq("id", lid).single();
    if (error) return alert("Объявление не найдено: " + error.message);
    let { data: c } = await db.from("conversations").select("id").eq("listing_id", lid).eq("buyer_id", me).maybeSingle();
    if (!c) {
      const r = await db.from("conversations").insert({ listing_id: lid, seller_id: l.seller_id }).select("id").single();
      if (r.error) return alert("Не удалось начать переписку: " + r.error.message);
      c = r.data;
    }
    openChat(c.id, l.title);
  }

  window.openSell = function () {
    clearInterval(timer); show(true);
    let r = {}; try { r = current || {}; } catch (e) {}
    view().innerHTML = `<div class="card"><h2>Новое объявление</h2>
      <input id="sTitle" type="text" placeholder="Название" value="${esc(r.item_type)}" ${S}>
      <input id="sPrice" type="number" min="0" placeholder="Цена в тенге (0, если отдаёте даром)" ${S}>
      <input id="sCity" type="text" placeholder="Город" value="Алматы" ${S}>
      <textarea id="sDesc" rows="4" placeholder="Описание" ${S}>${esc(r.condition ? "Состояние: " + r.condition + ". Дефекты: " + (r.defects || "не видно") + "." : "")}</textarea>
      <p class="msg" style="color:#5b6b60">Фото: ${window.lastFile ? "возьмём снимок, который вы только что загрузили, или выберите другой." : "выберите фото вещи."}</p>
      <input id="sFile" type="file" accept="image/*">
      <p class="msg" style="color:#5b6b60">Не пишите телефон и адрес в описании: договаривайтесь в чате.</p>
      <button id="sSave" class="big">Опубликовать</button><p id="sErr" class="msg"></p></div>`;
    $("sSave").onclick = async () => {
      const title = $("sTitle").value.trim(), price = Number($("sPrice").value);
      if (!title || $("sPrice").value === "" || price < 0) { $("sErr").textContent = "Укажите название и цену."; return; }
      $("sSave").disabled = true; $("sErr").textContent = "Сохраняем…";
      try {
        const f = $("sFile").files[0] || window.lastFile;
        const photo = f ? await resize(f, 600, 0.7) : null;
        const { error } = await db.from("listings").insert({ title, price, city: $("sCity").value.trim() || "Алматы", description: $("sDesc").value.trim(), item_type: r.item_type || null, photo });
        if (error) throw error;
        go("mine");
      } catch (e) { $("sErr").textContent = "Ошибка: " + e.message; $("sSave").disabled = false; }
    };
  };

  document.addEventListener("click", async e => {
    const t = e.target.closest("[data-chat],[data-del],[data-sold],[data-conv],[data-tab]");
    if (!t) return;
    const d = t.dataset;
    if (d.tab) go(d.tab);
    else if (d.chat) startChat(d.chat);
    else if (d.conv) openChat(d.conv, d.title);
    else if (d.sold) { await db.from("listings").update({ status: "sold" }).eq("id", d.sold); mine(); }
    else if (d.del && confirm("Удалить объявление?")) { await db.from("listings").delete().eq("id", d.del); mine(); }
  });
})();
