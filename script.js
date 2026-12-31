"use strict";
const $ = id => document.getElementById(id);
let products = [];
const cart = new Map();
const money = n => new Intl.NumberFormat("en-IN", { style:"currency", currency:"INR" }).format(n);
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
async function api(path, options) {
  const response = await fetch("/api/" + path, options);
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(data.message || "Request failed.");
  return data;
}
function render() {
  const root = $("catalog");
  root.replaceChildren();
  const q = $("search").value.toLowerCase().trim(), category = $("category").value;
  const list = products.filter(p => (p.name + " " + p.description).toLowerCase().includes(q) && (!category || p.category === category));
  $("message").textContent = list.length ? "" : "No products to show.";
  for (const p of list) {
    const card = el("article", undefined, "card"), pic = el("div", p.name.slice(0,1), "picture");
    if (/^(https?:\/\/|data:image\/jpeg;base64,)/i.test(p.image || "")) {
      const img = el("img"); img.alt = p.name; img.src = p.image;
      img.onerror = () => pic.replaceChildren(document.createTextNode(p.name.slice(0,1)));
      pic.replaceChildren(img);
    }
    const add = el("button", p.stock > 0 ? "Add to cart" : "Out of stock");
    add.disabled = !(p.stock > 0);
    add.onclick = () => {
      const qty = cart.get(p._id) || 0;
      if (qty < p.stock) cart.set(p._id, qty + 1);
      $("message").textContent = qty < p.stock ? "Added to cart." : "Stock limit reached.";
      updateCart();
    };
    card.append(pic, el("h3", p.name), el("p", p.description), el("p", money(p.price), "price"), add);
    root.append(card);
  }
}
function updateCart() {
  const box = $("cart-items"); box.replaceChildren();
  let total = 0, count = 0;
  for (const [id, qty] of cart) {
    const p = products.find(x => x._id === id);
    if (!p) continue;
    total += p.price * qty; count += qty;
    const line = el("div", undefined, "cart-line"), input = el("input");
    input.type = "number"; input.min = "0"; input.max = String(p.stock); input.step = "1"; input.value = qty;
    input.setAttribute("aria-label", "Quantity for " + p.name);
    input.onchange = () => {
      const n = Number(input.value);
      if (!Number.isInteger(n) || n < 0 || n > p.stock) { input.value = qty; return; }
      if (n === 0) cart.delete(id); else cart.set(id, n);
      updateCart();
    };
    line.append(el("span", p.name + " · " + money(p.price)), input); box.append(line);
  }
  $("cart-count").textContent = count;
  $("total").textContent = "Total " + money(total);
  $("place").disabled = !count;
}
async function load() {
  try {
    products = (await api("products")).products;
    const select = $("category");
    select.replaceChildren(new Option("All categories", ""));
    [...new Set(products.map(p => p.category))].sort().forEach(c => select.add(new Option(c,c)));
    render(); updateCart();
  } catch (e) { $("message").textContent = e.message; }
}
$("search").oninput = render; $("category").onchange = render;
$("cart-open").onclick = () => { updateCart(); $("cart-dialog").showModal(); };
$("cart-close").onclick = () => $("cart-dialog").close();
$("checkout").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = new FormData(form);
  const customer = Object.fromEntries(fields);
  delete customer.paymentMethod;
  const items = [...cart].map(([productId, quantity]) => ({ productId, quantity }));
  if (!items.length) return;
  $("place").disabled = true; $("checkout-error").textContent = "";
  try {
    const result = await api("orders", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ customer, items, paymentMethod:"COD" }) });
    cart.clear(); form.reset(); $("cart-dialog").close();
    await load(); $("message").textContent = "Order placed. Reference: " + result.orderId;
  } catch (e) { $("checkout-error").textContent = e.message; }
  finally { $("place").disabled = !cart.size; }
};
load();
