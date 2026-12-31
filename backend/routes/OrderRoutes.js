const express = require("express");
const mongoose = require("mongoose");
const Product = require("../models/Product");
const Order = require("../models/Order");
const router = express.Router();
const statuses = ["Pending", "Out for delivery", "Delivered"];

router.get("/", async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    res.json({ success: true, orders });
  } catch {
    res.status(500).json({ success: false, message: "Could not load orders." });
  }
});

router.post("/", async (req, res) => {
  const body = req.body || {};
  const customer = Object.fromEntries(["name", "phone", "alternatePhone", "address", "landmark", "city", "state", "pincode"].map(key =>
    [key, typeof body.customer?.[key] === "string" ? body.customer[key].trim() : ""]));
  const items = body.items;
  if (["name", "phone", "address", "city", "state", "pincode"].some(key => !customer[key]) ||
      !/^[0-9]{10}$/.test(customer.phone) ||
      (customer.alternatePhone && !/^[0-9]{10}$/.test(customer.alternatePhone)) ||
      !/^[0-9]{6}$/.test(customer.pincode) || body.paymentMethod !== "COD" ||
      !Array.isArray(items) || !items.length ||
      items.some(i => !i || !mongoose.isValidObjectId(i.productId) || !Number.isSafeInteger(i.quantity) || i.quantity < 1)) {
    return res.status(400).json({ success: false, message: "Enter customer details and valid products." });
  }
  const quantities = new Map();
  for (const item of items) {
    quantities.set(String(item.productId), (quantities.get(String(item.productId)) || 0) + item.quantity);
  }
  const reserved = [];
  try {
    const lines = [];
    for (const [id, quantity] of quantities) {
      const product = await Product.findOneAndUpdate(
        { _id: id, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } }, { new: true }
      );
      if (!product) throw new Error("A product is unavailable or has insufficient stock.");
      reserved.push({ id, quantity });
      lines.push({ productId: product._id, name: product.name, price: product.price, quantity });
    }
    const total = Math.round(lines.reduce((sum, i) => sum + i.price * i.quantity, 0) * 100) / 100;
    const order = await Order.create({ customer, items: lines, total, paymentMethod: "COD" });
    res.status(201).json({ success: true, orderId: order._id, total });
  } catch (error) {
    await Promise.all(reserved.map(i => Product.updateOne({ _id: i.id }, { $inc: { stock: i.quantity } })));
    res.status(400).json({ success: false, message: error.message });
  }
});

router.patch("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id) || !statuses.includes(req.body.status)) {
    return res.status(400).json({ success: false, message: "Invalid order or status." });
  }
  try {
    const order = await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true });
    if (!order) return res.status(404).json({ success: false, message: "Order not found." });
    res.json({ success: true, order });
  } catch {
    res.status(500).json({ success: false, message: "Could not update order." });
  }
});

module.exports = router;
