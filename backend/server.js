const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, ".env")
});

const app = express();
app.enable("strict routing");

const root = path.resolve(__dirname, "..");

app.use(cors());
app.use(express.json());

app.use("/api/products", require("./routes/ProductRoutes"));
app.use("/api/orders", require("./routes/OrderRoutes"));

app.get("/api", (req, res) => {
    res.json({
        success: true,
        message: "SHOPMODE API is running"
    });
});

for (const [url, folder] of [
    ["/", root],
    ["/admin/", path.join(root, "admin")],
    ["/delivery/", path.join(root, "delivery")]
]) {
    const prefix = url === "/" ? "" : url.slice(0, -1);

    app.get(url, (req, res) =>
        res.sendFile(path.join(folder, "index.html"))
    );

    app.get(prefix + "/style.css", (req, res) =>
        res.sendFile(path.join(folder, "style.css"))
    );

    app.get(prefix + "/script.js", (req, res) =>
        res.sendFile(path.join(folder, "script.js"))
    );
}

app.get("/admin", (req, res) => res.redirect("/admin/"));
app.get("/delivery", (req, res) => res.redirect("/delivery/"));

async function start() {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing from backend/.env");
        }

        await mongoose.connect(process.env.MONGO_URI);

        const port = process.env.PORT || 5000;

        app.listen(port, "127.0.0.1", () => {
            console.log("SHOPMODE local: http://localhost:" + port);
        });
    } catch (error) {
        console.error("Server error:", error.message);
        process.exit(1);
    }
}

start();