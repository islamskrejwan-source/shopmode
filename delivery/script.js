"use strict";
const $ = id => document.getElementById(id);
let orders = [];
const statuses = ["Pending", "Out for delivery", "Delivered"];
const money = n => new Intl.NumberFormat("en-IN", { style:"currency", currency:"INR" }).format(n);
function el(tag, text) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  return n;
}
async function api(path, options) {
  const res = await fetch("/api/orders" + path, options);
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || "Request failed.");
  return data;
}
function render() {
  const root = $("orders"); root.replaceChildren();
  const list = orders.filter(o => !$("filter").value || o.status === $("filter").value);
  if (!list.length) $("message").textContent = "No matching orders.";
  for (const o of list) {
    const card = el("article");
    card.append(el("h2", o.customer.name), el("p", "Order " + o._id),
      el("p", new Date(o.createdAt).toLocaleString()), el("p", "Phone: " + o.customer.phone),
      el("p", "Address: " + o.customer.address));
    const c = o.customer;
    if (c.alternatePhone) card.append(el("p", "Alternate phone: " + c.alternatePhone));
    if (c.landmark) card.append(el("p", "Landmark: " + c.landmark));
    if (c.city || c.state || c.pincode) card.append(el("p", [c.city, c.state, c.pincode].filter(Boolean).join(", ")));
    card.append(el("p", "Payment: " + (o.paymentMethod === "COD" ? "Cash on Delivery" : "Not recorded")));
    const items = el("ul");
    for (const i of o.items) items.append(el("li", i.name + " × " + i.quantity + " · " + money(i.price * i.quantity)));
    card.append(items, el("p", "Total: " + money(o.total)));
    const label = el("label", "Delivery status"), select = el("select");
    statuses.forEach(s => select.add(new Option(s, s)));
    select.value = o.status;
    label.append(select); card.append(label);
    const save = el("button", "Update status");
    save.onclick = async () => {
      save.disabled = true;
      try {
        const result = await api("/" + encodeURIComponent(o._id), {
          method:"PATCH", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ status:select.value })
        });
        Object.assign(o, result.order); render(); $("message").textContent = "Status updated.";
      } catch (e) { $("message").textContent = e.message; }
      finally { save.disabled = false; }
    };
    card.append(save); root.append(card);
  }
}
async function load() {
  $("refresh").disabled = true; $("message").textContent = "Loading orders…";
  try {
    orders = (await api("")).orders;
    $("message").textContent = ""; render();
  } catch (e) { $("message").textContent = e.message; }
  finally { $("refresh").disabled = false; }
}
$("filter").onchange = () => { $("message").textContent = ""; render(); };
$("refresh").onclick = load;
load();
