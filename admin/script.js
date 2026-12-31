"use strict";

const API = "/api/products";
const $ = id => document.getElementById(id);
const form = $("product-form");
const editor = $("editor");
const deleteDialog = $("delete-dialog");
let products = [];
let editingId = null;
let deletingId = null;
let selectedImage = "";
let photoRevision = 0;
let photoLoading = false;

function showPhoto(src) {
  $("photo-preview").hidden = !src;
  if (src) $("preview-image").src = src;
  else $("preview-image").removeAttribute("src");
}

async function preparePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    let size = Math.min(1, 1000 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    for (let attempt = 0; attempt < 12; attempt++) {
      canvas.width = Math.max(1, Math.round(image.width * size));
      canvas.height = Math.max(1, Math.round(image.height * size));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL("image/jpeg", Math.max(.4, .85 - attempt * .04));
      if (result.length <= 80000) return result;
      size *= .82;
    }
    throw new Error("Photo could not be resized. Try a smaller image.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

$("photo-file").addEventListener("change", async event => {
  const revision = ++photoRevision;
  const file = event.target.files[0];
  if (!file) return;
  photoLoading = true;
  $("save").disabled = true;
  $("form-error").textContent = "";
  try {
    const photo = await preparePhoto(file);
    if (revision !== photoRevision) return;
    selectedImage = photo;
    form.elements.image.value = "";
    showPhoto(photo);
  } catch {
    if (revision === photoRevision) {
      $("form-error").textContent = "Could not open this photo. Try a JPG or PNG.";
      $("photo-file").value = "";
    }
  } finally {
    if (revision === photoRevision) {
      photoLoading = false;
      $("save").disabled = false;
    }
  }
});

form.elements.image.addEventListener("input", () => {
  ++photoRevision;
  photoLoading = false;
  $("save").disabled = false;
  $("photo-file").value = "";
  selectedImage = form.elements.image.value.trim();
  showPhoto(/^https?:\/\//i.test(selectedImage) ? selectedImage : "");
});

$("remove-photo").addEventListener("click", () => {
  ++photoRevision;
  photoLoading = false;
  $("save").disabled = false;
  selectedImage = "";
  $("photo-file").value = "";
  form.elements.image.value = "";
  showPhoto("");
});

async function request(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers }
    });
  } catch {
    throw new Error("Cannot reach the local API. Start the backend on port 5000 and try again.");
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The API returned an unreadable response.");
  }
  if (!response.ok || data.success === false) {
    throw new Error(data.message || "The request failed.");
  }
  return data;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function updateCategories() {
  const filter = $("category-filter");
  const selected = filter.value;
  const categories = [...new Set(products.map(p => p.category).filter(Boolean))].sort();
  filter.replaceChildren(new Option("All categories", ""));
  categories.forEach(category => filter.add(new Option(category, category)));
  if (categories.includes(selected)) filter.value = selected;
}

function render() {
  const query = $("search").value.trim().toLowerCase();
  const category = $("category-filter").value;
  const visible = products.filter(p =>
    (!category || p.category === category) &&
    [p.name, p.description].some(value => String(value || "").toLowerCase().includes(query))
  );
  $("count").textContent = visible.length + " of " + products.length + " products";
  const rows = $("rows");
  rows.replaceChildren();
  for (const p of visible) {
    const row = element("tr");
    const nameCell = element("td");
    const product = element("div", "product");
    const thumb = element("span", "thumb", String(p.name || "?").slice(0, 1).toUpperCase());
    if (p.image && /^(https?:\/\/|data:image\/jpeg;base64,)/i.test(p.image)) {
      const img = element("img");
      img.alt = "";
      img.loading = "lazy";
      img.addEventListener("error", () => thumb.replaceChildren(document.createTextNode(String(p.name || "?").slice(0, 1).toUpperCase())), { once: true });
      img.src = p.image;
      thumb.replaceChildren(img);
    }
    product.append(thumb, element("strong", "", p.name));
    nameCell.append(product);
    const stockCell = element("td");
    stockCell.append(element("span", Number(p.stock) > 0 ? "stock" : "stock empty", Number(p.stock) > 0 ? p.stock + " available" : "Out of stock"));
    const actionCell = element("td");
    const actions = element("div", "actions");
    const edit = element("button", "", "Edit");
    edit.type = "button";
    edit.addEventListener("click", () => openEditor(p));
    const remove = element("button", "delete", "Delete");
    remove.type = "button";
    remove.addEventListener("click", () => {
      deletingId = p._id;
      $("delete-text").textContent = "Delete “" + p.name + "”? This cannot be undone.";
      $("delete-error").textContent = "";
      deleteDialog.showModal();
    });
    actions.append(edit, remove);
    actionCell.append(actions);
    const price = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(p.price));
    row.append(nameCell, element("td", "", p.category), element("td", "", price), stockCell, actionCell);
    rows.append(row);
  }
  if (!visible.length) {
    const row = element("tr");
    const cell = element("td", "", products.length ? "No products match your filters." : "No products yet. Add your first product.");
    cell.colSpan = 5;
    row.append(cell);
    rows.append(row);
  }
}

async function loadProducts() {
  $("refresh").disabled = true;
  $("status").textContent = "Loading products…";
  try {
    const data = await request(API);
    if (!Array.isArray(data.products)) throw new Error("The API did not return a product list.");
    products = data.products;
    updateCategories();
    render();
    $("status").textContent = "";
  } catch (error) {
    $("status").textContent = error.message;
    if (!$("rows").children.length) $("count").textContent = "Catalog unavailable";
  } finally {
    $("refresh").disabled = false;
  }
}

function openEditor(product = null) {
  editingId = product ? product._id : null;
  ++photoRevision;
  photoLoading = false;
  $("save").disabled = false;
  form.reset();
  if (product) {
    for (const field of ["name", "description", "category", "price", "stock"]) {
      form.elements[field].value = product[field] ?? "";
    }
  }
  selectedImage = product?.image || "";
  if (/^https?:\/\//i.test(selectedImage)) form.elements.image.value = selectedImage;
  showPhoto(/^(https?:\/\/|data:image\/jpeg;base64,)/i.test(selectedImage) ? selectedImage : "");
  $("editor-title").textContent = product ? "Edit product" : "Add product";
  $("form-error").textContent = "";
  editor.showModal();
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (photoLoading) return;
  const fields = new FormData(form);
  const payload = {
    name: String(fields.get("name")).trim(),
    description: String(fields.get("description")).trim(),
    category: String(fields.get("category")).trim(),
    price: Number(fields.get("price")),
    stock: Number(fields.get("stock")),
    image: selectedImage
  };
  if (!payload.name || !payload.description || !payload.category) {
    $("form-error").textContent = "Enter a name, description, and category.";
    return;
  }
  $("save").disabled = true;
  $("form-error").textContent = "";
  try {
    await request(editingId ? API + "/" + encodeURIComponent(editingId) : API, {
      method: editingId ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });
    editor.close();
    await loadProducts();
  } catch (error) {
    $("form-error").textContent = error.message;
  } finally {
    $("save").disabled = false;
  }
});

$("confirm-delete").addEventListener("click", async () => {
  if (!deletingId) return;
  $("confirm-delete").disabled = true;
  $("delete-error").textContent = "";
  try {
    await request(API + "/" + encodeURIComponent(deletingId), { method: "DELETE" });
    deleteDialog.close();
    deletingId = null;
    await loadProducts();
  } catch (error) {
    $("delete-error").textContent = error.message;
  } finally {
    $("confirm-delete").disabled = false;
  }
});

$("add").addEventListener("click", () => openEditor());
$("close").addEventListener("click", () => editor.close());
$("cancel").addEventListener("click", () => editor.close());
$("delete-cancel").addEventListener("click", () => deleteDialog.close());
$("refresh").addEventListener("click", loadProducts);
$("search").addEventListener("input", render);
$("category-filter").addEventListener("change", render);
loadProducts();

