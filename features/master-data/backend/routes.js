const express = require('express');
const router = express.Router();

router.get('/', (_req, res) => {
  res.json({
    ok: true,
    data: {
      material: [],
      product: [],
      whitelabel: [],
      barangDatang: [],
      bomHpp: [],
      hpp: [],
      pdff: [],
      productionFulfillment: [],
      kartuHpp: [],
      hppSnapshots: [],
      ddlBelumJalan: false,
    },
  });
});

module.exports = router;
