'use strict';

const express = require('express');
const storageController = require('../controllers/storage.controller');

const router = express.Router();

router.get('/info', storageController.getStorageInfo);

module.exports = router;
