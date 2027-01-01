'use strict';

const express = require('express');
const folderController = require('../controllers/folder.controller');
const { csrfProtection } = require('../middleware/csrf');

const router = express.Router();

router.get('/', folderController.listFolders);
router.post('/', csrfProtection, folderController.createFolder);
router.get('/resolve', folderController.resolveFolderByPath);
router.get('/:id', folderController.getFolder);
router.patch('/:id', csrfProtection, folderController.updateFolder);
router.delete('/:id', csrfProtection, folderController.deleteFolder);

module.exports = router;
