import express from "express";
import app from "./app.js";
app.use(express.static("dist"));
app.listen(process.env.PORT || 3000, "0.0.0.0");
