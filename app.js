const DB_NAME = "KiranaStoreDB";
const DB_VERSION = 1;

let db;

const stores = [
  "products",
  "sales",
  "purchases",
  "khata",
  "expenses"
];

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = event => {
      const database = event.target.result;

      stores.forEach(name => {
        if (!database.objectStoreNames.contains(name)) {
          database.createObjectStore(name, {
            keyPath: "id",
            autoIncrement: true
          });
        }
      });
    };

    request.onsuccess = () => {
      db = request.result;
      resolve();
    };

    request.onerror = () => reject(request.error);
  });
}

function getAll(store) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function addRecord(store, data) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store, "readwrite")
      .objectStore(store).add(data);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function updateRecord(store, data) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store, "readwrite")
      .objectStore(store).put(data);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function deleteRecord(store, id) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store, "readwrite")
      .objectStore(store).delete(Number(id));

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function number(value) {
  const result = Number(String(value || "0").replace(/,/g, ""));
  return Number.isFinite(result) ? result : 0;
}

function money(value) {
  return "₹" + number(value).toFixed(2);
}

function today() {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function showPage(page) {
  document.querySelectorAll(".page").forEach(el => {
    el.classList.toggle("active", el.id === page);
  });

  document.querySelectorAll("nav button").forEach(el => {
    el.classList.toggle("active", el.dataset.page === page);
  });

  refresh();
}

document.querySelectorAll("nav button").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

function resetProductForm() {
  document.getElementById("productForm").reset();
  document.getElementById("productId").value = "";
  document.getElementById("productQty").value = "0";
  document.getElementById("productCost").value = "0";
  document.getElementById("productPrice").value = "0";
}

async function saveProduct(keepAdding = false) {
  const id = document.getElementById("productId").value;

  const name = document.getElementById("productName").value.trim();

  if (!name) {
    alert("सामान का नाम लिखें।");
    return;
  }

  const products = await getAll("products");

  const duplicate = products.find(p =>
    p.name.toLowerCase() === name.toLowerCase() &&
    String(p.id) !== String(id)
  );

  if (duplicate) {
    alert("यह सामान पहले से स्टॉक में मौजूद है।");
    return;
  }

  const old = id
    ? products.find(p => p.id === Number(id))
    : null;

  const data = {
    ...(old || {}),
    name,
    unit: document.getElementById("productUnit").value,
    qty: number(document.getElementById("productQty").value),
    cost: number(document.getElementById("productCost").value),
    price: number(document.getElementById("productPrice").value)
  };

  if (id) {
    data.id = Number(id);
    await updateRecord("products", data);
  } else {
    await addRecord("products", data);
  }

  resetProductForm();
  await refresh();

  if (!keepAdding) {
    alert("सामान सेव हो गया।");
  } else {
    document.getElementById("productName").focus();
  }
}

document.getElementById("productForm").addEventListener("submit", async e => {
  e.preventDefault();
  await saveProduct(false);
});

document.getElementById("saveNext").addEventListener("click", async () => {
  await saveProduct(true);
});

document.getElementById("cancelEdit").addEventListener("click", resetProductForm);

async function editProduct(id) {
  const products = await getAll("products");
  const p = products.find(x => x.id === Number(id));

  if (!p) return;

  document.getElementById("productId").value = p.id;
  document.getElementById("productName").value = p.name;
  document.getElementById("productUnit").value = p.unit;
  document.getElementById("productQty").value = p.qty;
  document.getElementById("productCost").value = p.cost;
  document.getElementById("productPrice").value = p.price;

  showPage("stock");
  window.scrollTo(0, 0);
}

async function removeProduct(id) {
  const sales = await getAll("sales");
  const purchases = await getAll("purchases");

  const used = sales.some(x => x.productId === Number(id)) ||
               purchases.some(x => x.productId === Number(id));

  if (used) {
    alert("इस सामान की बिक्री या खरीद का रिकॉर्ड मौजूद है। इसे हटाने के बजाय स्टॉक एडिट करें।");
    return;
  }

  if (confirm("क्या आप यह सामान हटाना चाहते हैं?")) {
    await deleteRecord("products", id);
    refresh();
  }
}

async function renderStock() {
  const products = await getAll("products");
  const search = document.getElementById("stockSearch").value.toLowerCase();

  const filtered = products.filter(p =>
    p.name.toLowerCase().includes(search)
  );

  document.getElementById("stockList").innerHTML =
    filtered.length ? filtered.map(p => `
      <div class="data-item">
        <p><b>${escapeHTML(p.name)}</b></p>
        <p>मात्रा: ${p.qty} ${escapeHTML(p.unit)}</p>
        <p>खरीद रेट: ${money(p.cost)} | बिक्री रेट: ${money(p.price)}</p>
        <button class="small" onclick="editProduct(${p.id})">एडिट</button>
        <button class="small danger" onclick="removeProduct(${p.id})">डिलीट</button>
      </div>
    `).join("") : '<div class="empty">अभी कोई सामान नहीं है।</div>';

  const saleSearch = document.getElementById("saleProductSearch").value.trim().toLowerCase();
const purchaseSearch = document.getElementById("purchaseProductSearch").value.trim().toLowerCase();

const saleOptions = products.filter(p =>
  p.name.toLowerCase().includes(saleSearch)
).map(p =>
  `<option value="${p.id}">${escapeHTML(p.name)} (${escapeHTML(p.unit)})</option>`
).join("");

const purchaseOptions = products.filter(p =>
  p.name.toLowerCase().includes(purchaseSearch)
).map(p =>
  `<option value="${p.id}">${escapeHTML(p.name)} (${escapeHTML(p.unit)})</option>`
).join("");

document.getElementById("saleProduct").innerHTML =
  '<option value="">सामान चुनें</option>' + saleOptions;

document.getElementById("purchaseProduct").innerHTML =
  '<option value="">सामान चुनें</option>' + purchaseOptions;
}

document.getElementById("stockSearch").addEventListener("input", renderStock);
document.getElementById("saleProductSearch").addEventListener("input", renderStock);
document.getElementById("purchaseProductSearch").addEventListener("input", renderStock);

async function setSaleRate() {
  const id = Number(document.getElementById("saleProduct").value);
  const products = await getAll("products");
  const p = products.find(x => x.id === id);

  if (p) {
    document.getElementById("saleRate").value = p.price;
    updateSaleTotal();
  }
}

async function setPurchaseRate() {
  const id = Number(document.getElementById("purchaseProduct").value);
  const products = await getAll("products");
  const p = products.find(x => x.id === id);

  if (p) {
    document.getElementById("purchaseRate").value = p.cost;
    updatePurchaseTotal();
  }
}

document.getElementById("saleProduct").addEventListener("change", setSaleRate);
document.getElementById("purchaseProduct").addEventListener("change", setPurchaseRate);

function updateSaleTotal() {
  const total = number(document.getElementById("saleQty").value) *
                number(document.getElementById("saleRate").value);

  document.getElementById("saleTotal").textContent = money(total);
}

function updatePurchaseTotal() {
  const total = number(document.getElementById("purchaseQty").value) *
                number(document.getElementById("purchaseRate").value);

  document.getElementById("purchaseTotal").textContent = money(total);
}

["saleQty", "saleRate"].forEach(id => {
  document.getElementById(id).addEventListener("input", updateSaleTotal);
});

["purchaseQty", "purchaseRate"].forEach(id => {
  document.getElementById(id).addEventListener("input", updatePurchaseTotal);
});

async function addKhataEntry(name, type, amount, note) {
  if (!name || amount === 0) return;

  await addRecord("khata", {
    name,
    type,
    amount,
    note,
    date: today()
  });
}

document.getElementById("saleForm").addEventListener("submit", async e => {
  e.preventDefault();

  const productId = Number(document.getElementById("saleProduct").value);
  const qty = number(document.getElementById("saleQty").value);
  const rate = number(document.getElementById("saleRate").value);
  const customer = document.getElementById("saleCustomer").value.trim();
  const payment = document.getElementById("salePayment").value;
  const paid = number(document.getElementById("salePaid").value);

  const products = await getAll("products");
  const p = products.find(x => x.id === productId);

  if (!p || qty <= 0 || rate < 0) {
    alert("सही सामान, मात्रा और रेट भरें।");
    return;
  }

  if (qty > p.qty) {
    alert("स्टॉक में इतनी मात्रा उपलब्ध नहीं है।");
    return;
  }

  const total = qty * rate;

  if (paid < 0 || paid > total) {
    alert("जमा रकम कुल रकम से अधिक या शून्य से कम नहीं हो सकती।");
    return;
  }

  if (payment === "cash" && Math.abs(paid - total) > 0.001) {
    alert("नकद बिक्री में जमा रकम कुल रकम के बराबर होनी चाहिए।");
    return;
  }

  const actualPaid = payment === "credit" ? 0 : paid;
  const due = total - actualPaid;

  p.qty = Number((p.qty - qty).toFixed(6));
  await updateRecord("products", p);

  await addRecord("sales", {
    productId,
    productName: p.name,
    qty,
    unit: p.unit,
    rate,
    total,
    paid: actualPaid,
    due,
    customer,
    date: today()
  });

  if (due > 0 && customer) {
    await addKhataEntry(customer, "customer", due, "बिक्री का उधार");
  }

  e.target.reset();
  document.getElementById("saleTotal").textContent = money(0);

  await refresh();
  alert("बिक्री सेव हो गई और स्टॉक कम हो गया।");
});

document.getElementById("purchaseForm").addEventListener("submit", async e => {
  e.preventDefault();

  const productId = Number(document.getElementById("purchaseProduct").value);
  const qty = number(document.getElementById("purchaseQty").value);
  const rate = number(document.getElementById("purchaseRate").value);
  const supplier = document.getElementById("purchaseSupplier").value.trim();
  const payment = document.getElementById("purchasePayment").value;
  const paid = number(document.getElementById("purchasePaid").value);

  const products = await getAll("products");
  const p = products.find(x => x.id === productId);

  if (!p || qty <= 0 || rate < 0) {
    alert("सही सामान, मात्रा और रेट भरें।");
    return;
  }

  const total = qty * rate;

  if (paid < 0 || paid > total) {
    alert("जमा रकम सही भरें।");
    return;
  }

  if (payment === "cash" && Math.abs(paid - total) > 0.001) {
    alert("नकद खरीद में जमा रकम कुल रकम के बराबर होनी चाहिए।");
    return;
  }

  const actualPaid = payment === "credit" ? 0 : paid;
  const due = total - actualPaid;

  p.qty = Number((p.qty + qty).toFixed(6));
  p.cost = rate;

  await updateRecord("products", p);

  await addRecord("purchases", {
    productId,
    productName: p.name,
    qty,
    unit: p.unit,
    rate,
    total,
    paid: actualPaid,
    due,
    supplier,
    date: today()
  });

  if (due > 0 && supplier) {
    await addKhataEntry(supplier, "supplier", due, "खरीद का उधार");
  }

  e.target.reset();
  document.getElementById("purchaseTotal").textContent = money(0);

  await refresh();
  alert("खरीद सेव हो गई और स्टॉक बढ़ गया।");
});

async function renderSales() {
  const records = (await getAll("sales")).reverse();
  const search = (document.getElementById("salesSearch")?.value || "").trim().toLowerCase();

  const filtered = records.filter(s =>
  (s.productName || "").toLowerCase().includes(search) ||
  (s.customer || "").toLowerCase().includes(search)
);

  document.getElementById("salesList").innerHTML =
    filtered.length ? filtered.map(s => `
      <div class="data-item">
        <p><b>${escapeHTML(s.productName)}</b></p>
        <p>${s.qty} ${escapeHTML(s.unit)} × ${money(s.rate)}</p>
        <p>कुल: ${money(s.total)} | जमा: ${money(s.paid)} | बाकी: ${money(s.due)}</p>
        <p>ग्राहक: ${escapeHTML(s.customer || "-")} | ${s.date}</p>
      </div>
    `).join("") : '<div class="empty">कोई बिक्री नहीं मिली।</div>';
}

async function renderPurchases() {
  const records = (await getAll("purchases")).reverse();
  const search = (document.getElementById("purchasesSearch")?.value || "").trim().toLowerCase();

  const filtered = records.filter(p =>
    (p.productName || "").toLowerCase().includes(search) ||
    (p.supplier || "").toLowerCase().includes(search)
  );

  document.getElementById("purchasesList").innerHTML =
    filtered.length ? filtered.map(p => `
      <div class="data-item">
        <p><b>${escapeHTML(p.productName)}</b></p>
        <p>${p.qty} ${escapeHTML(p.unit)} × ${money(p.rate)}</p>
        <p>कुल: ${money(p.total)} | जमा: ${money(p.paid)} | बाकी: ${money(p.due)}</p>
        <p>सप्लायर: ${escapeHTML(p.supplier || "-")} | ${p.date}</p>
      </div>
    `).join("") : '<div class="empty">कोई खरीद नहीं मिली।</div>';
}

document.getElementById("salesSearch").addEventListener("input", renderSales);
document.getElementById("purchasesSearch").addEventListener("input", renderPurchases);
document.getElementById("khataForm").addEventListener("submit", async e => {
  e.preventDefault();

  const name = document.getElementById("khataName").value.trim();
  const type = document.getElementById("khataType").value;
  const amount = number(document.getElementById("khataAmount").value);
  const note = document.getElementById("khataNote").value.trim();
const entryType = document.getElementById("khataEntryType").value;
  if (!name || amount <= 0) {
    alert("नाम और सही रकम भरें।");
    return;
  }

  const finalAmount = entryType === "payment" ? -amount : amount;

await addKhataEntry(name, type, finalAmount, note);
e.target.reset();
await refresh();
alert(entryType === "payment" ? "भुगतान जमा हो गया।" : "उधार सेव हो गया।");
});
async function renderKhata() {
  const records = await getAll("khata");

  const names = [...new Set(
    records.map(k => k.name).filter(Boolean)
  )];

  document.getElementById("khataNames").innerHTML =
    names.map(name =>
      `<option value="${escapeHTML(name)}"></option>`
    ).join("");

  const groups = {};

  records.forEach(k => {
    const key = k.type + "::" + k.name;

    if (!groups[key]) {
      groups[key] = {
        name: k.name,
        type: k.type,
        amount: 0,
        date: k.date
      };
    }

    groups[key].amount += Number(k.amount) || 0;
    groups[key].date = k.date;
  });

  const list = Object.values(groups);

  document.getElementById("khataList").innerHTML =
    list.length ? list.map(k => `
      <div class="data-item">
        <p><b>${escapeHTML(k.name)}</b></p>
        <p>${k.type === "customer" ? "ग्राहक से लेना है" : "सप्लायर को देना है"}</p>
        <p>बाकी रकम: ${money(k.amount)}</p>
        <p>स्थिति: ${k.amount <= 0 ? "पूरा हिसाब चुकता" : "बाकी है"}</p>
        <p>आखिरी तारीख: ${k.date}</p>
      </div>
    `).join("") : '<div class="empty">खाते में अभी कोई एंट्री नहीं है।</div>';
}

document.getElementById("expenseDate").value = today();

document.getElementById("expenseForm").addEventListener("submit", async e => {
  e.preventDefault();

  const name = document.getElementById("expenseName").value.trim();
  const amount = number(document.getElementById("expenseAmount").value);
  const date = document.getElementById("expenseDate").value;

  if (!name || amount <= 0 || !date) {
    alert("खर्च का नाम, सही रकम और तारीख भरें।");
    return;
  }

  await addRecord("expenses", { name, amount, date });
  e.target.reset();
  document.getElementById("expenseDate").value = today();

  await refresh();
  alert("खर्च सेव हो गया।");
});

async function renderExpenses() {
  const records = (await getAll("expenses")).reverse();

  document.getElementById("expensesList").innerHTML =
    records.length ? records.map(x => `
      <div class="data-item">
        <p><b>${escapeHTML(x.name)}</b></p>
        <p>रकम: ${money(x.amount)}</p>
        <p>तारीख: ${x.date}</p>
        <button class="small danger" onclick="removeExpense(${x.id})">डिलीट</button>
      </div>
    `).join("") : '<div class="empty">अभी कोई खर्च नहीं है।</div>';
}

async function removeExpense(id) {
  if (confirm("क्या यह खर्च हटाना चाहते हैं?")) {
    await deleteRecord("expenses", id);
    refresh();
  }
}

async function renderDashboard() {
  const [sales, purchases, expenses, products] = await Promise.all([
    getAll("sales"),
    getAll("purchases"),
    getAll("expenses"),
    getAll("products")
  ]);

  const date = today();

  const todaySales = sales
    .filter(x => x.date === date)
    .reduce((sum, x) => sum + x.total, 0);

  const todayPurchases = purchases
    .filter(x => x.date === date)
    .reduce((sum, x) => sum + x.total, 0);

  const todayExpenses = expenses
    .filter(x => x.date === date)
    .reduce((sum, x) => sum + x.amount, 0);

  document.getElementById("todaySales").textContent = money(todaySales);
  document.getElementById("todayPurchases").textContent = money(todayPurchases);
  document.getElementById("todayExpenses").textContent = money(todayExpenses);
  document.getElementById("totalProducts").textContent = products.length;

  const low = products.filter(p => p.qty <= 5);

  document.getElementById("lowStock").innerHTML =
    low.length ? low.map(p => `
      <div class="data-item">
        ${escapeHTML(p.name)}: ${p.qty} ${escapeHTML(p.unit)}
      </div>
    `).join("") : '<div class="empty">कम स्टॉक वाला कोई सामान नहीं।</div>';

  document.getElementById("recentSales").innerHTML =
    sales.length ? sales.slice(-5).reverse().map(s => `
      <div class="data-item">
        ${escapeHTML(s.productName)} — ${money(s.total)} (${s.date})
      </div>
    `).join("") : '<div class="empty">अभी बिक्री नहीं हुई।</div>';
}

document.getElementById("reportMonth").value = today().slice(0, 7);
document.getElementById("reportMonth").addEventListener("change", renderReport);

async function renderReport() {
  const month = document.getElementById("reportMonth").value;
  if (!month) return;

  const [sales, purchases, expenses] = await Promise.all([
    getAll("sales"),
    getAll("purchases"),
    getAll("expenses")
  ]);

  const monthSales = sales.filter(x => x.date.startsWith(month));
  const monthPurchases = purchases.filter(x => x.date.startsWith(month));
  const monthExpenses = expenses.filter(x => x.date.startsWith(month));

  const s = monthSales.reduce((a, x) => a + x.total, 0);
  const p = monthPurchases.reduce((a, x) => a + x.total, 0);
  const ex = monthExpenses.reduce((a, x) => a + x.amount, 0);

  document.getElementById("reportSales").textContent = money(s);
  document.getElementById("reportPurchases").textContent = money(p);
  document.getElementById("reportExpenses").textContent = money(ex);
  document.getElementById("reportBalance").textContent = money(s - p - ex);

  document.getElementById("reportDetails").innerHTML = `
    <div class="data-item">
      <p>बिक्री की एंट्री: ${monthSales.length}</p>
      <p>खरीद की एंट्री: ${monthPurchases.length}</p>
      <p>खर्च की एंट्री: ${monthExpenses.length}</p>
      <p>नोट: यह बिक्री - खरीद - खर्च का साधारण अंतर है, शुद्ध लाभ नहीं।</p>
    </div>
  `;
}

async function refresh() {
  await renderDashboard();
  await renderStock();
  await renderSales();
  await renderPurchases();
  await renderKhata();
  await renderExpenses();
  await renderReport();
}

document.getElementById("exportBackup").addEventListener("click", async () => {
  const backup = {
    app: "KiranaStore",
    version: 1,
    createdAt: new Date().toISOString(),
    data: {}
  };

  for (const store of stores) {
    backup.data[store] = await getAll(store);
  }

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download = "kirana-backup-" + today() + ".json";
  a.click();

  URL.revokeObjectURL(url);
});

document.getElementById("importBackup").addEventListener("click", async () => {
  const file = document.getElementById("importFile").files[0];

  if (!file) {
    alert("पहले बैकअप फाइल चुनें।");
    return;
  }

  if (!confirm("रिस्टोर करने पर मौजूदा डेटा बदल जाएगा। क्या जारी रखें?")) {
    return;
  }

  try {
    const backup = JSON.parse(await file.text());

    if (!backup.data || !stores.every(s => Array.isArray(backup.data[s]))) {
      throw new Error("गलत बैकअप फाइल");
    }

    const tx = db.transaction(stores, "readwrite");

    for (const store of stores) {
      const objectStore = tx.objectStore(store);
      objectStore.clear();

      backup.data[store].forEach(record => {
        objectStore.put(record);
      });
    }

    tx.oncomplete = async () => {
      await refresh();
      alert("बैकअप सफलतापूर्वक रिस्टोर हो गया।");
    };

    tx.onerror = () => alert("रिस्टोर नहीं हो पाया।");
  } catch (error) {
    alert("बैकअप फाइल सही नहीं है।");
  }
});

async function startApp() {
  try {
    await openDatabase();
    await refresh();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(console.error);
    }
  } catch (error) {
    alert("डेटाबेस शुरू नहीं हो पाया। कृपया ऐप को HTTPS पर खोलें।");
    console.error(error);
  }
}

startApp();
