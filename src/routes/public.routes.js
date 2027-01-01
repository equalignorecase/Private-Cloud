'use strict';

const express = require('express');
const shareController = require('../controllers/share.controller');
const { csrfProtection } = require('../middleware/csrf');
const { shareVerifyRateLimiter } = require('../middleware/rate-limit');

const router = express.Router();

router.get('/:token', shareController.getPublicShareInfo);
router.post('/:token/verify', shareVerifyRateLimiter, csrfProtection, shareController.verifyPublicSharePassword);
router.get('/:token/download', shareController.downloadPublicShare);

module.exports = router;
