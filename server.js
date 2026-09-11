const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const menuPath = path.join(__dirname, "data", "menu.json");
const ordersPath = path.join(__dirname, "data", "orders.json");

function readJSON(file) {
  if (!fs.existsSync(file)) return [];
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

app.get("/api/menu", (req, res) => res.json(readJSON(menuPath)));
app.get("/api/orders", (req, res) => res.json(readJSON(ordersPath)));

app.post("/api/orders", (req, res) => {
  try {
    const {
      items, orderType, tableNumber, discountType, discountValue,
      taxRate, serviceChargeRate, paymentMethod, amountReceived
    } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ message: "Cart is empty." });
    }

    const menu = readJSON(menuPath);
    let subtotal = 0;

    const processedItems = items.map(item => {
      const menuItem = menu.find(m => m.id === Number(item.id));
      if (!menuItem) throw new Error(`Item ${item.id} not found.`);
      if (!menuItem.available) throw new Error(`${menuItem.name} is currently unavailable.`);

      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error(`Invalid quantity for ${menuItem.name}.`);
      }
      if (quantity > 50) throw new Error(`Maximum quantity for ${menuItem.name} is 50.`);

      const total = menuItem.price * quantity;
      subtotal += total;

      return {
        id: menuItem.id,
        name: menuItem.name,
        price: menuItem.price,
        quantity,
        total
      };
    });

    let discount = 0;
    if (discountType === "percentage") {
      const percentage = Number(discountValue) || 0;
      if (percentage < 0 || percentage > 100) throw new Error("Invalid discount percentage.");
      discount = subtotal * percentage / 100;
    }

    if (discountType === "fixed") {
      discount = Number(discountValue) || 0;
      if (discount < 0 || discount > subtotal) throw new Error("Invalid fixed discount.");
    }

    const taxableAmount = subtotal - discount;
    const gst = taxableAmount * (Number(taxRate) || 0) / 100;
    const serviceCharge = taxableAmount * (Number(serviceChargeRate) || 0) / 100;
    const grandTotal = taxableAmount + gst + serviceCharge;

    let received = 0;
    let change = 0;

    if (paymentMethod === "Cash") {
      received = Number(amountReceived) || 0;
      if (received < grandTotal) throw new Error("Cash received is insufficient.");
      change = received - grandTotal;
    }

    const orders = readJSON(ordersPath);
    const order = {
      id: Date.now(),
      invoiceNumber: `INV-${new Date().getFullYear()}-${Date.now()}`,
      date: new Date().toISOString(),
      orderType: orderType || "Dine-in",
      tableNumber: tableNumber || "N/A",
      items: processedItems,
      subtotal: Number(subtotal.toFixed(2)),
      discount: Number(discount.toFixed(2)),
      taxableAmount: Number(taxableAmount.toFixed(2)),
      gst: Number(gst.toFixed(2)),
      serviceCharge: Number(serviceCharge.toFixed(2)),
      grandTotal: Number(grandTotal.toFixed(2)),
      paymentMethod: paymentMethod || "Cash",
      amountReceived: Number(received.toFixed(2)),
      change: Number(change.toFixed(2)),
      status: "COMPLETED"
    };

    orders.push(order);
    writeJSON(ordersPath, orders);
    res.status(201).json(order);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Restaurant Billing System running at http://localhost:${PORT}`);
});