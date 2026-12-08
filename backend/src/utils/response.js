const success = (res, data = null, message = "OK", status = 200) =>
  res.status(status).json({ status: "success", message, data });

module.exports = { success };
