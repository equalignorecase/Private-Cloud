'use strict';

const express = require('express');
const noteController = require('../controllers/note.controller');
const { csrfProtection } = require('../middleware/csrf');

const router = express.Router();

router.get('/', noteController.listNotes);
router.post('/', csrfProtection, noteController.createNote);

// Share endpoints for notes (register /shares/:shareId before /:id)
router.patch('/shares/:shareId', csrfProtection, noteController.updateNoteShare);
router.delete('/shares/:shareId', csrfProtection, noteController.deleteNoteShare);

router.get('/:id', noteController.getNote);
router.patch('/:id', csrfProtection, noteController.updateNote);
router.delete('/:id', csrfProtection, noteController.deleteNote);
router.get('/:id/shares', noteController.listNoteShares);
router.post('/:id/shares', csrfProtection, noteController.createNoteShare);

module.exports = router;
