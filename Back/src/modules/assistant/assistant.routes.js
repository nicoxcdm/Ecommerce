const express = require("express");
const { optionalAuth } = require("../../middlewares/auth");
const { askAssistant } = require("./assistant.service");

const router = express.Router();

router.post("/ask", optionalAuth, async (req, res, next) => {
  try {
    const { message, history } = req.body || {};
    const result = await askAssistant({ message, history, user: req.user });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
