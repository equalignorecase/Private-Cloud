'use strict';

const express = require('express');
const fileController = require('../controllers/file.controller');
const { csrfProtection } = require('../middleware/csrf');
const { handleFileUploadMiddleware } = require('../middleware/upload');

const router = express.Router();

router.get('/', fileController.listFiles);
router.post('/upload', csrfProtection, handleFileUploadMiddleware, fileController.uploadFiles);
router.get('/:id', fileController.getFile);
router.get('/:id/preview', fileController.previewFile);
router.get('/:id/download', fileController.downloadFile);
router.patch('/:id', csrfProtection, fileController.updateFile);
router.delete('/:id', csrfProtection, fileController.deleteFile);

module.exports = router;
