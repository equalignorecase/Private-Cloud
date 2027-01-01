'use strict';

const express = require('express');
const shareController = require('../controllers/share.controller');
const { csrfProtection } = require('../middleware/csrf');

const router = express.Router();

router.get('/', shareController.listShares);
router.post('/', csrfProtection, shareController.createShare);
router.patch('/:id', csrfProtection, shareController.updateShare);
router.delete('/:id', csrfProtection, shareController.deleteShare);

module.exports = router;
