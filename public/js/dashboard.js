'use strict';

(function initDashboard() {
  const {
    fetchCsrfToken,
    apiRequest,
    formatBytes,
    formatDateTime,
    toLocalDateTimeInputValue,
    createSvgIcon,
    createFileTypeIcon,
    createFolderIcon,
    showToast
  } = window.PrivateCloudApi;

  const VIEW_MODE_STORAGE_KEY = 'private_cloud_view_mode';
  const VALID_VIEW_MODES = ['details', 'list', 'medium', 'large'];
  const DRAG_MIME = 'application/x-private-cloud-item';

  function loadSavedViewMode() {
    try {
      const saved = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (VALID_VIEW_MODES.includes(saved)) return saved;
    } catch {
      // Ignore storage restrictions
    }
    return 'details';
  }

  const state = {
    view: 'folder', // folder | recent | shared | storage | search
    viewMode: loadSavedViewMode(), // details | list | medium | large
    currentFolderId: null,
    breadcrumb: [],
    folders: [],
    files: [],
    searchQuery: '',
    sortBy: 'created_at',
    sortOrder: 'desc',
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 1,
    storageInfo: null,
    selectedKeys: new Set(),
    selectMode: false,
    notes: [],
    notesPage: 1,
    notesTotal: 0,
    notesTotalPages: 1,
    notesQuery: ''
  };

  let activeDragPayload = null;
  let windowDragDepth = 0;

  // DOM References
  const sidebarEl = document.getElementById('sidebar');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const openSidebarBtn = document.getElementById('open-sidebar-btn');
  const closeSidebarBtn = document.getElementById('close-sidebar-btn');
  const navItems = Array.from(document.querySelectorAll('.nav-item[data-view]'));

  const backParentBtn = document.getElementById('back-parent-btn');
  const breadcrumbEl = document.getElementById('breadcrumb');
  const searchInput = document.getElementById('search-input');
  const searchClearBtn = document.getElementById('search-clear-btn');
  const createFolderBtn = document.getElementById('create-folder-btn');
  const uploadTriggerBtn = document.getElementById('upload-trigger-btn');
  const filePickerInput = document.getElementById('file-picker-input');

  const storageWarningBanner = document.getElementById('storage-warning-banner');
  const browserViewEl = document.getElementById('browser-view');
  const browserPanelEl = document.getElementById('browser-panel');
  const notesViewEl = document.getElementById('notes-view');
  const storageViewEl = document.getElementById('storage-view');
  const refreshStorageBtn = document.getElementById('refresh-storage-btn');

  // Notes DOM References
  const notesCountHintEl = document.getElementById('notes-count-hint');
  const newNoteModalBtn = document.getElementById('new-note-modal-btn');
  const noteQuickForm = document.getElementById('note-quick-form');
  const noteQuickTitleInput = document.getElementById('note-quick-title');
  const noteQuickContentInput = document.getElementById('note-quick-content');
  const noteQuickCounterEl = document.getElementById('note-quick-counter');
  const noteQuickExpirySelect = document.getElementById('note-quick-expiry');
  const noteQuickSubmitBtn = document.getElementById('note-quick-submit');
  const notesLoadingEl = document.getElementById('notes-loading');
  const notesErrorEl = document.getElementById('notes-error');
  const notesErrorTextEl = document.getElementById('notes-error-text');
  const notesRetryBtn = document.getElementById('notes-retry-btn');
  const notesEmptyEl = document.getElementById('notes-empty');
  const notesEmptyTitleEl = document.getElementById('notes-empty-title');
  const notesEmptyDescEl = document.getElementById('notes-empty-desc');
  const notesGridEl = document.getElementById('notes-grid');
  const notesPaginationBarEl = document.getElementById('notes-pagination-bar');
  const notesPaginationInfoEl = document.getElementById('notes-pagination-info');
  const notesPagePrevBtn = document.getElementById('notes-page-prev-btn');
  const notesPageNextBtn = document.getElementById('notes-page-next-btn');

  const filesSectionTitleEl = document.getElementById('files-section-title');
  const itemsCountHintEl = document.getElementById('items-count-hint');
  const selectModeBtn = document.getElementById('select-mode-btn');
  const selectAllCheckbox = document.getElementById('select-all-checkbox');
  const sortSelect = document.getElementById('sort-select');
  const viewSwitchButtons = Array.from(document.querySelectorAll('.view-switch-btn[data-view-mode]'));

  const filesLoadingEl = document.getElementById('files-loading');
  const filesErrorEl = document.getElementById('files-error');
  const filesErrorTextEl = document.getElementById('files-error-text');
  const filesRetryBtn = document.getElementById('files-retry-btn');
  const filesEmptyEl = document.getElementById('files-empty');
  const filesEmptyTitleEl = document.getElementById('files-empty-title');
  const filesEmptyDescEl = document.getElementById('files-empty-desc');
  const filesEmptyActionsEl = document.getElementById('files-empty-actions');
  const emptyUploadBtn = document.getElementById('empty-upload-btn');
  const emptyFolderBtn = document.getElementById('empty-folder-btn');
  const filesTableWrapperEl = document.getElementById('files-table-wrapper');
  const filesTbodyEl = document.getElementById('files-tbody');
  const itemsGridWrapperEl = document.getElementById('items-grid-wrapper');

  const globalDropOverlayEl = document.getElementById('global-drop-overlay');
  const globalDropTitleEl = document.getElementById('global-drop-title');
  const compactDropzoneEl = document.getElementById('compact-dropzone');
  const compactDropzoneLabelEl = document.getElementById('compact-dropzone-label');

  const bulkActionBarEl = document.getElementById('bulk-action-bar');
  const bulkSelectedCountEl = document.getElementById('bulk-selected-count');
  const bulkSelectAllBtn = document.getElementById('bulk-select-all-btn');
  const bulkMoveBtn = document.getElementById('bulk-move-btn');
  const bulkDeleteBtn = document.getElementById('bulk-delete-btn');
  const bulkClearBtn = document.getElementById('bulk-clear-btn');

  const paginationBarEl = document.getElementById('pagination-bar');
  const paginationInfoEl = document.getElementById('pagination-info');
  const pagePrevBtn = document.getElementById('page-prev-btn');
  const pageNextBtn = document.getElementById('page-next-btn');

  const actionDropdownEl = document.getElementById('action-dropdown');
  const modalBackdropEl = document.getElementById('modal-backdrop');
  const modalDialogEl = document.getElementById('modal-dialog');
  const modalTitleEl = document.getElementById('modal-title');
  const modalBodyEl = document.getElementById('modal-body');
  const modalFooterEl = document.getElementById('modal-footer');
  const modalCloseBtn = document.getElementById('modal-close-btn');

  let searchDebounceTimer = null;
  let refreshAfterUploadTimer = null;

  const uploadManager = new window.UploadManager({
    maxConcurrent: 3,
    maxFileSize: 1073741824,
    getTargetFolderId: () => (state.view === 'folder' ? state.currentFolderId : null),
    onFileUploaded: () => {
      clearTimeout(refreshAfterUploadTimer);
      refreshAfterUploadTimer = setTimeout(() => {
        loadCurrentView();
        loadStorageInfo();
      }, 250);
    }
  });

  // Sidebar mobile toggle
  function openSidebar() {
    sidebarEl.classList.add('open');
    sidebarBackdrop.classList.add('open');
  }

  function closeSidebar() {
    sidebarEl.classList.remove('open');
    sidebarBackdrop.classList.remove('open');
  }

  openSidebarBtn.addEventListener('click', openSidebar);
  closeSidebarBtn.addEventListener('click', closeSidebar);
  sidebarBackdrop.addEventListener('click', closeSidebar);

  // Action Dropdown & Context Menu Helpers
  function closeDropdown() {
    actionDropdownEl.classList.add('hidden');
    actionDropdownEl.replaceChildren();
  }

  function renderDropdownItems(items) {
    closeDropdown();
    const fragment = document.createDocumentFragment();
    for (const item of items) {
      if (item.divider) {
        const div = document.createElement('div');
        div.className = 'dropdown-divider';
        fragment.appendChild(div);
        continue;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = item.danger ? 'dropdown-item danger' : 'dropdown-item';
      btn.setAttribute('role', 'menuitem');
      if (item.icon) btn.appendChild(createSvgIcon(item.icon, 'icon-sm'));
      const label = document.createElement('span');
      label.textContent = item.label;
      btn.appendChild(label);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeDropdown();
        item.onClick();
      });
      fragment.appendChild(btn);
    }

    actionDropdownEl.appendChild(fragment);
    actionDropdownEl.classList.remove('hidden');
  }

  function openDropdown(anchorEl, items) {
    renderDropdownItems(items);
    const rect = anchorEl.getBoundingClientRect();
    const menuRect = actionDropdownEl.getBoundingClientRect();
    let left = rect.right - menuRect.width;
    let top = rect.bottom + 4;
    if (left < 8) left = 8;
    if (top + menuRect.height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - menuRect.height - 4);
    }
    actionDropdownEl.style.left = `${left}px`;
    actionDropdownEl.style.top = `${top}px`;
  }

  function openDropdownAtPoint(clientX, clientY, items) {
    renderDropdownItems(items);
    const menuRect = actionDropdownEl.getBoundingClientRect();
    let left = clientX;
    let top = clientY;
    if (left + menuRect.width > window.innerWidth - 8) {
      left = Math.max(8, window.innerWidth - menuRect.width - 8);
    }
    if (top + menuRect.height > window.innerHeight - 8) {
      top = Math.max(8, window.innerHeight - menuRect.height - 8);
    }
    actionDropdownEl.style.left = `${left}px`;
    actionDropdownEl.style.top = `${top}px`;
  }

  document.addEventListener('click', () => closeDropdown());
  window.addEventListener('scroll', () => closeDropdown(), true);
  window.addEventListener('resize', () => closeDropdown());

  // Quick Copy Share Link Helper
  async function copyActiveShareLink(file) {
    if (!file || !file.activeShare || !file.activeShare.token) {
      openShareModal(file);
      return;
    }
    const shareUrl = `${window.location.origin}/s/${file.activeShare.token}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('คัดลอกลิงก์แชร์แล้ว', 'success');
    } catch {
      openShareModal(file);
    }
  }

  // Modal Helpers
  function closeModal() {
    modalBackdropEl.classList.add('hidden');
    modalDialogEl.classList.remove('modal-lg');
    modalBodyEl.replaceChildren();
    modalFooterEl.replaceChildren();
  }

  function openModal({ title, bodyEl, footerButtons = [], large = false }) {
    modalTitleEl.textContent = title;
    modalDialogEl.classList.toggle('modal-lg', Boolean(large));
    modalBodyEl.replaceChildren(bodyEl);

    const footerFrag = document.createDocumentFragment();
    for (const btnSpec of footerButtons) {
      const btn = document.createElement('button');
      btn.type = btnSpec.type || 'button';
      btn.className = btnSpec.className || 'btn';
      btn.textContent = btnSpec.label;
      if (btnSpec.onClick) {
        btn.addEventListener('click', () => btnSpec.onClick(btn));
      }
      footerFrag.appendChild(btn);
    }
    modalFooterEl.replaceChildren(footerFrag);
    modalBackdropEl.classList.remove('hidden');

    const focusTarget = modalBodyEl.querySelector('input, select, button');
    if (focusTarget) focusTarget.focus();
  }

  modalCloseBtn.addEventListener('click', closeModal);
  modalBackdropEl.addEventListener('click', (e) => {
    if (e.target === modalBackdropEl) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDropdown();
      if (!modalBackdropEl.classList.contains('hidden')) {
        closeModal();
      } else if (state.selectedKeys.size > 0 || state.selectMode) {
        clearSelection();
      }
    }
  });

  // View Mode Switcher (Windows-style)
  function syncViewModeButtons() {
    for (const btn of viewSwitchButtons) {
      const isActive = btn.dataset.viewMode === state.viewMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
  }

  function setViewMode(mode) {
    if (!VALID_VIEW_MODES.includes(mode)) return;
    state.viewMode = mode;
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
    syncViewModeButtons();
    if (state.view !== 'storage') {
      renderItems();
    }
  }

  viewSwitchButtons.forEach((btn) => {
    btn.addEventListener('click', () => setViewMode(btn.dataset.viewMode));
  });
  syncViewModeButtons();

  // Selection & Multi-select Helpers
  function itemKey(kind, id) {
    return `${kind}:${id}`;
  }

  function getVisibleItemEntries() {
    const entries = [];
    for (const folder of state.folders || []) {
      entries.push({
        key: itemKey('folder', folder.id),
        kind: 'folder',
        id: folder.id,
        name: folder.name,
        parentId: folder.parent_id
      });
    }
    for (const file of state.files || []) {
      entries.push({
        key: itemKey('file', file.id),
        kind: 'file',
        id: file.id,
        name: file.displayName,
        folderId: file.folderId
      });
    }
    return entries;
  }

  function getSelectedEntries() {
    return getVisibleItemEntries().filter((entry) => state.selectedKeys.has(entry.key));
  }

  function syncSelectionUi() {
    const allEntries = getVisibleItemEntries();
    const validKeys = new Set(allEntries.map((e) => e.key));
    for (const k of Array.from(state.selectedKeys)) {
      if (!validKeys.has(k)) state.selectedKeys.delete(k);
    }

    const selectedCount = state.selectedKeys.size;
    const isActive = state.selectMode || selectedCount > 0;
    browserViewEl.classList.toggle('selection-active', isActive);

    if (selectModeBtn) {
      selectModeBtn.setAttribute('aria-pressed', state.selectMode ? 'true' : 'false');
    }

    if (selectAllCheckbox) {
      selectAllCheckbox.checked = allEntries.length > 0 && selectedCount === allEntries.length;
      selectAllCheckbox.indeterminate = selectedCount > 0 && selectedCount < allEntries.length;
      selectAllCheckbox.disabled = allEntries.length === 0;
    }

    if (selectedCount > 0) {
      bulkSelectedCountEl.textContent = `เลือกแล้ว ${selectedCount.toLocaleString('th-TH')} รายการ`;
      bulkSelectAllBtn.textContent =
        selectedCount === allEntries.length ? 'ยกเลิกทั้งหมด' : 'เลือกทั้งหมด';
      bulkActionBarEl.classList.remove('hidden');
    } else {
      bulkActionBarEl.classList.add('hidden');
    }

    document.querySelectorAll('[data-item-key]').forEach((el) => {
      const selected = state.selectedKeys.has(el.dataset.itemKey);
      el.classList.toggle('is-selected', selected);
      const cb = el.querySelector('.item-checkbox');
      if (cb) cb.checked = selected;
    });
  }

  function toggleItemSelection(key, forceValue = undefined) {
    const next = forceValue !== undefined ? Boolean(forceValue) : !state.selectedKeys.has(key);
    if (next) state.selectedKeys.add(key);
    else state.selectedKeys.delete(key);
    syncSelectionUi();
  }

  function clearSelection() {
    state.selectedKeys.clear();
    state.selectMode = false;
    syncSelectionUi();
  }

  function toggleSelectAll() {
    const allEntries = getVisibleItemEntries();
    if (allEntries.length === 0) return;
    if (state.selectedKeys.size === allEntries.length) {
      state.selectedKeys.clear();
    } else {
      for (const entry of allEntries) state.selectedKeys.add(entry.key);
    }
    syncSelectionUi();
  }

  if (selectModeBtn) {
    selectModeBtn.addEventListener('click', () => {
      state.selectMode = !state.selectMode;
      if (!state.selectMode) state.selectedKeys.clear();
      syncSelectionUi();
    });
  }

  if (selectAllCheckbox) {
    selectAllCheckbox.addEventListener('change', () => {
      const allEntries = getVisibleItemEntries();
      if (selectAllCheckbox.checked) {
        for (const entry of allEntries) state.selectedKeys.add(entry.key);
      } else {
        state.selectedKeys.clear();
      }
      syncSelectionUi();
    });
  }

  bulkSelectAllBtn.addEventListener('click', toggleSelectAll);
  bulkClearBtn.addEventListener('click', clearSelection);
  bulkMoveBtn.addEventListener('click', () => openBulkMoveModal());
  bulkDeleteBtn.addEventListener('click', () => openBulkDeleteModal());

  // Drag & Drop Helpers (supports single item, multi-selected items, and OS files)
  function clearAllDropHighlights() {
    document.querySelectorAll('.drop-target-active').forEach((el) => {
      el.classList.remove('drop-target-active');
    });
  }

  function hideGlobalDropOverlay() {
    windowDragDepth = 0;
    globalDropOverlayEl.classList.add('hidden');
  }

  function getCurrentDropFolderLabel() {
    if (state.view === 'folder' && state.breadcrumb.length > 0) {
      return state.breadcrumb[state.breadcrumb.length - 1].name;
    }
    return 'ไฟล์ของฉัน';
  }

  function isExternalFileDrag(dataTransfer) {
    if (!dataTransfer || !dataTransfer.types) return false;
    return Array.from(dataTransfer.types).includes('Files');
  }

  function canItemMoveTo(item, targetFolderId) {
    if (!item) return false;
    if (item.kind === 'folder') {
      if (item.id === targetFolderId) return false;
      if ((item.parentId ?? null) === targetFolderId) return false;
      return true;
    }
    if (item.kind === 'file') {
      if ((item.folderId ?? null) === targetFolderId) return false;
      return true;
    }
    return false;
  }

  function canAcceptInternalDrop(payload, targetFolderId) {
    if (!payload) return false;
    if (payload.kind === 'multi') {
      return (payload.items || []).some((it) => canItemMoveTo(it, targetFolderId));
    }
    return canItemMoveTo(payload, targetFolderId);
  }

  async function moveItemsToFolder(items, targetFolderId, targetLabel) {
    const movable = items.filter((it) => canItemMoveTo(it, targetFolderId));
    if (movable.length === 0) return;

    let movedCount = 0;
    let lastError = null;
    for (const item of movable) {
      try {
        if (item.kind === 'file') {
          await apiRequest(`/api/files/${item.id}`, {
            method: 'PATCH',
            body: { folderId: targetFolderId }
          });
        } else if (item.kind === 'folder') {
          await apiRequest(`/api/folders/${item.id}`, {
            method: 'PATCH',
            body: { parentId: targetFolderId }
          });
        }
        movedCount += 1;
      } catch (err) {
        lastError = err;
      }
    }

    clearSelection();
    if (movedCount > 0) {
      const msg =
        movedCount === 1 && movable.length === 1
          ? `ย้าย "${movable[0].name}" ไปยัง "${targetLabel}" แล้ว`
          : `ย้าย ${movedCount} รายการ ไปยัง "${targetLabel}" แล้ว`;
      showToast(msg, 'success');
    }
    if (lastError) {
      showToast(lastError.message || 'บางรายการไม่สามารถย้ายได้', 'error');
    }
    await loadCurrentView();
  }

  async function handleDropMove(payload, targetFolderId, targetLabel) {
    if (!canAcceptInternalDrop(payload, targetFolderId)) return;
    if (payload.kind === 'multi') {
      await moveItemsToFolder(payload.items || [], targetFolderId, targetLabel);
    } else {
      await moveItemsToFolder([payload], targetFolderId, targetLabel);
    }
  }

  function attachDraggable(el, singlePayload) {
    el.setAttribute('draggable', 'true');
    el.addEventListener('dragstart', (e) => {
      if (e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
        return;
      }

      const key = itemKey(singlePayload.kind, singlePayload.id);
      let payload = singlePayload;
      if (state.selectedKeys.has(key) && state.selectedKeys.size > 1) {
        payload = { kind: 'multi', items: getSelectedEntries() };
      }

      activeDragPayload = payload;
      el.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        try {
          e.dataTransfer.setData(DRAG_MIME, JSON.stringify(payload));
          e.dataTransfer.setData(
            'text/plain',
            payload.kind === 'multi' ? `${payload.items.length} รายการ` : singlePayload.name
          );
        } catch {
          // Ignore browser restrictions
        }
      }
    });

    el.addEventListener('dragend', () => {
      activeDragPayload = null;
      el.classList.remove('is-dragging');
      clearAllDropHighlights();
    });
  }

  function attachDropTarget(el, { targetFolderId, targetLabel }) {
    el.addEventListener('dragover', (e) => {
      const internal = activeDragPayload;
      if (internal) {
        if (!canAcceptInternalDrop(internal, targetFolderId)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        el.classList.add('drop-target-active');
        return;
      }

      if (isExternalFileDrag(e.dataTransfer)) {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        globalDropOverlayEl.classList.add('hidden');
        el.classList.add('drop-target-active');
      }
    });

    el.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && el.contains(e.relatedTarget)) return;
      el.classList.remove('drop-target-active');
    });

    el.addEventListener('drop', (e) => {
      el.classList.remove('drop-target-active');
      hideGlobalDropOverlay();

      let internal = activeDragPayload;
      if (!internal && e.dataTransfer) {
        const raw = e.dataTransfer.getData(DRAG_MIME);
        if (raw) {
          try {
            internal = JSON.parse(raw);
          } catch {
            internal = null;
          }
        }
      }

      if (internal) {
        e.preventDefault();
        e.stopPropagation();
        activeDragPayload = null;
        clearAllDropHighlights();
        handleDropMove(internal, targetFolderId, targetLabel);
        return;
      }

      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        const count = e.dataTransfer.files.length;
        uploadManager.enqueueFiles(e.dataTransfer.files, targetFolderId);
        showToast(`กำลังอัปโหลด ${count} ไฟล์ ไปยัง "${targetLabel}"`, 'default');
      }
    });
  }

  // Inline Rename (Windows-style)
  function startInlineRename(kind, item, nameHostEl) {
    if (!nameHostEl) {
      if (kind === 'folder') openRenameFolderModal(item);
      else openRenameFileModal(item);
      return;
    }
    if (nameHostEl.querySelector('.inline-rename-input')) return;

    const currentName = kind === 'folder' ? item.name : item.displayName;
    const originalChildren = Array.from(nameHostEl.childNodes);

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'inline-rename-input';
    input.value = currentName;
    input.setAttribute('aria-label', kind === 'folder' ? 'เปลี่ยนชื่อโฟลเดอร์' : 'เปลี่ยนชื่อไฟล์');

    let finished = false;
    const restore = () => {
      nameHostEl.replaceChildren(...originalChildren);
    };

    const commit = async () => {
      if (finished) return;
      finished = true;
      const nextName = input.value.trim();
      if (!nextName || nextName === currentName) {
        restore();
        return;
      }
      input.disabled = true;
      try {
        if (kind === 'folder') {
          await apiRequest(`/api/folders/${item.id}`, {
            method: 'PATCH',
            body: { name: nextName }
          });
          showToast('เปลี่ยนชื่อโฟลเดอร์สำเร็จ', 'success');
        } else {
          await apiRequest(`/api/files/${item.id}`, {
            method: 'PATCH',
            body: { displayName: nextName }
          });
          showToast('เปลี่ยนชื่อไฟล์สำเร็จ', 'success');
        }
        await loadCurrentView();
      } catch (err) {
        showToast(err.message || 'ไม่สามารถเปลี่ยนชื่อได้', 'error');
        restore();
      }
    };

    const cancel = () => {
      if (finished) return;
      finished = true;
      restore();
    };

    input.addEventListener('click', (e) => e.stopPropagation());
    input.addEventListener('mousedown', (e) => e.stopPropagation());
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        commit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    });
    input.addEventListener('blur', () => commit());

    nameHostEl.replaceChildren(input);
    input.focus();

    // Select stem before extension for files, full name for folders
    if (kind === 'file') {
      const dotIdx = currentName.lastIndexOf('.');
      if (dotIdx > 0) {
        input.setSelectionRange(0, dotIdx);
      } else {
        input.select();
      }
    } else {
      input.select();
    }
  }

  // Allow dropping onto Sidebar "ไฟล์ของฉัน" (moves/uploads to root folder)
  const rootNavBtn = navItems.find((btn) => btn.dataset.view === 'folder');
  if (rootNavBtn) {
    attachDropTarget(rootNavBtn, { targetFolderId: null, targetLabel: 'ไฟล์ของฉัน' });
  }

  // Navigation & Breadcrumb
  function setActiveNav(viewName) {
    for (const btn of navItems) {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    }
  }

  function renderBreadcrumb() {
    breadcrumbEl.replaceChildren();
    backParentBtn.classList.add('hidden');

    const addSegment = (label, onClick, isCurrent = false, dropFolderId = undefined) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = isCurrent ? 'breadcrumb-item current' : 'breadcrumb-item';
      btn.textContent = label;
      if (onClick && !isCurrent) {
        btn.addEventListener('click', onClick);
      }
      if (dropFolderId !== undefined) {
        attachDropTarget(btn, { targetFolderId: dropFolderId, targetLabel: label });
      }
      breadcrumbEl.appendChild(btn);
    };

    const addSep = () => {
      const sep = document.createElement('span');
      sep.className = 'breadcrumb-sep';
      sep.textContent = '/';
      breadcrumbEl.appendChild(sep);
    };

    if (state.view === 'search') {
      addSegment('ไฟล์ของฉัน', () => switchView('folder', null), false, null);
      addSep();
      addSegment(`ผลการค้นหา: "${state.searchQuery}"`, null, true);
      return;
    }

    if (state.view === 'notes') {
      addSegment('ข้อความ', null, true);
      return;
    }

    if (state.view === 'recent') {
      addSegment('ไฟล์ล่าสุด', null, true);
      return;
    }

    if (state.view === 'shared') {
      addSegment('ไฟล์ที่แชร์', null, true);
      return;
    }

    if (state.view === 'storage') {
      addSegment('ข้อมูลพื้นที่จัดเก็บ', null, true);
      return;
    }

    // Folder view
    const hasTrail = state.breadcrumb.length > 0;
    addSegment('ไฟล์ของฉัน', () => switchView('folder', null), !hasTrail, null);

    state.breadcrumb.forEach((crumb, idx) => {
      addSep();
      const isLast = idx === state.breadcrumb.length - 1;
      const crumbTrail = state.breadcrumb.slice(0, idx + 1);
      addSegment(
        crumb.name,
        () => switchView('folder', crumb.id, { trail: crumbTrail }),
        isLast,
        crumb.id
      );
    });

    if (hasTrail) {
      backParentBtn.classList.remove('hidden');
      const currentCrumb = state.breadcrumb[state.breadcrumb.length - 1];
      const parentTrail = state.breadcrumb.slice(0, -1);
      backParentBtn.onclick = () =>
        switchView('folder', currentCrumb.parentId || null, { trail: parentTrail });
    }
  }

  // URL Routing (History API: /, /folder/<path>, /recent, /shared, /storage, /search?q=...)
  function buildFolderUrlFromTrail(trail) {
    if (!trail || trail.length === 0) return '/';
    return `/folder/${trail.map((c) => encodeURIComponent(c.name)).join('/')}`;
  }

  function buildCurrentRouteUrl() {
    if (state.view === 'notes') return '/notes';
    if (state.view === 'recent') return '/recent';
    if (state.view === 'shared') return '/shared';
    if (state.view === 'storage') return '/storage';
    if (state.view === 'search') {
      return state.searchQuery ? `/search?q=${encodeURIComponent(state.searchQuery)}` : '/search';
    }
    return buildFolderUrlFromTrail(state.breadcrumb);
  }

  function updateDocumentTitle() {
    if (state.view === 'notes') {
      document.title = 'ข้อความ — Private Cloud';
    } else if (state.view === 'recent') {
      document.title = 'ไฟล์ล่าสุด — Private Cloud';
    } else if (state.view === 'shared') {
      document.title = 'ไฟล์ที่แชร์ — Private Cloud';
    } else if (state.view === 'storage') {
      document.title = 'ข้อมูลพื้นที่จัดเก็บ — Private Cloud';
    } else if (state.view === 'search') {
      document.title = state.searchQuery
        ? `ค้นหา "${state.searchQuery}" — Private Cloud`
        : 'ค้นหา — Private Cloud';
    } else if (state.breadcrumb.length > 0) {
      document.title = `${state.breadcrumb[state.breadcrumb.length - 1].name} — Private Cloud`;
    } else {
      document.title = 'Private Cloud';
    }
  }

  function syncBrowserUrl(url, replace = false) {
    const current = `${window.location.pathname}${window.location.search}`;
    if (current === url) return;
    try {
      if (replace) {
        window.history.replaceState(null, '', url);
      } else {
        window.history.pushState(null, '', url);
      }
    } catch {
      // Ignore history API restrictions
    }
  }

  function showFolderNotFoundState(missingPathLabel) {
    browserViewEl.classList.remove('hidden');
    if (notesViewEl) notesViewEl.classList.add('hidden');
    storageViewEl.classList.add('hidden');
    if (compactDropzoneEl) compactDropzoneEl.classList.add('hidden');
    state.folders = [];
    state.files = [];
    state.breadcrumb = [];
    state.currentFolderId = null;
    updateItemsCountHint([], []);
    renderBreadcrumb();
    filesSectionTitleEl.textContent = 'ไม่พบโฟลเดอร์';
    document.title = 'ไม่พบโฟลเดอร์ — Private Cloud';
    filesRetryBtn.textContent = 'กลับหน้าไฟล์ของฉัน';
    filesRetryBtn.onclick = () => switchView('folder', null);
    setFilesUiState(
      'error',
      `ไม่พบโฟลเดอร์ "${missingPathLabel}" — โฟลเดอร์อาจถูกเปลี่ยนชื่อหรือลบไปแล้ว`
    );
  }

  async function applyLocationRoute() {
    const pathname = window.location.pathname || '/';
    const searchParams = new URLSearchParams(window.location.search);

    if (pathname === '/notes') {
      state.view = 'notes';
      state.notesPage = 1;
      state.notesQuery = '';
      state.searchQuery = '';
      searchInput.value = '';
      searchClearBtn.classList.add('hidden');
      setActiveNav('notes');
      updateDocumentTitle();
      await loadCurrentView({ skipUrlSync: true });
      return;
    }

    if (pathname === '/recent') {
      state.view = 'recent';
      state.page = 1;
      state.searchQuery = '';
      searchInput.value = '';
      searchClearBtn.classList.add('hidden');
      setActiveNav('recent');
      updateDocumentTitle();
      await loadCurrentView({ skipUrlSync: true });
      return;
    }

    if (pathname === '/shared') {
      state.view = 'shared';
      state.page = 1;
      state.searchQuery = '';
      searchInput.value = '';
      searchClearBtn.classList.add('hidden');
      setActiveNav('shared');
      updateDocumentTitle();
      await loadCurrentView({ skipUrlSync: true });
      return;
    }

    if (pathname === '/storage') {
      state.view = 'storage';
      state.page = 1;
      state.searchQuery = '';
      searchInput.value = '';
      searchClearBtn.classList.add('hidden');
      setActiveNav('storage');
      updateDocumentTitle();
      await loadCurrentView({ skipUrlSync: true });
      return;
    }

    if (pathname === '/search') {
      const q = (searchParams.get('q') || '').trim();
      state.searchQuery = q;
      searchInput.value = q;
      searchClearBtn.classList.toggle('hidden', q.length === 0);
      if (!q) {
        state.view = 'folder';
        state.currentFolderId = null;
        state.breadcrumb = [];
        setActiveNav('folder');
        syncBrowserUrl('/', true);
        updateDocumentTitle();
        await loadCurrentView({ skipUrlSync: true });
        return;
      }
      state.view = 'search';
      state.page = 1;
      setActiveNav('folder');
      updateDocumentTitle();
      await loadCurrentView({ skipUrlSync: true });
      return;
    }

    if (pathname === '/folder' || pathname === '/folder/') {
      state.view = 'folder';
      state.currentFolderId = null;
      state.breadcrumb = [];
      state.page = 1;
      state.searchQuery = '';
      searchInput.value = '';
      searchClearBtn.classList.add('hidden');
      setActiveNav('folder');
      syncBrowserUrl('/', true);
      updateDocumentTitle();
      await loadCurrentView({ skipUrlSync: true });
      return;
    }

    if (pathname.startsWith('/folder/')) {
      const rawTail = pathname.slice('/folder/'.length);
      let decodedSegments;
      try {
        decodedSegments = rawTail
          .split('/')
          .filter(Boolean)
          .map((seg) => decodeURIComponent(seg));
      } catch {
        setActiveNav('folder');
        showFolderNotFoundState(rawTail);
        return;
      }

      if (decodedSegments.length === 0) {
        state.view = 'folder';
        state.currentFolderId = null;
        state.breadcrumb = [];
        setActiveNav('folder');
        syncBrowserUrl('/', true);
        updateDocumentTitle();
        await loadCurrentView({ skipUrlSync: true });
        return;
      }

      state.view = 'folder';
      state.page = 1;
      state.searchQuery = '';
      searchInput.value = '';
      searchClearBtn.classList.add('hidden');
      setActiveNav('folder');
      setFilesUiState('loading');

      try {
        const joinedPath = decodedSegments.join('/');
        const res = await apiRequest(`/api/folders/resolve?path=${encodeURIComponent(joinedPath)}`);
        state.currentFolderId = res.data.folder ? res.data.folder.id : null;
        state.breadcrumb = res.data.breadcrumb || [];
        syncBrowserUrl(buildFolderUrlFromTrail(state.breadcrumb), true);
        updateDocumentTitle();
        await loadCurrentView({ skipUrlSync: true });
      } catch {
        showFolderNotFoundState(decodedSegments.join('/'));
      }
      return;
    }

    // Default: Root folder "/"
    state.view = 'folder';
    state.currentFolderId = null;
    state.breadcrumb = [];
    state.page = 1;
    state.searchQuery = '';
    searchInput.value = '';
    searchClearBtn.classList.add('hidden');
    setActiveNav('folder');
    updateDocumentTitle();
    await loadCurrentView({ skipUrlSync: true });
  }

  window.addEventListener('popstate', () => {
    closeDropdown();
    if (!modalBackdropEl.classList.contains('hidden')) {
      closeModal();
    }
    applyLocationRoute();
  });

  function switchView(viewName, folderId = null, options = {}) {
    state.view = viewName;
    state.page = 1;
    if (viewName === 'folder') {
      state.currentFolderId = folderId;
      if (folderId === null) {
        state.breadcrumb = [];
      } else if (options.trail) {
        state.breadcrumb = options.trail;
      }
      if (state.searchQuery) {
        state.searchQuery = '';
        searchInput.value = '';
        searchClearBtn.classList.add('hidden');
      }
    } else if (viewName !== 'search') {
      state.searchQuery = '';
      searchInput.value = '';
      searchClearBtn.classList.add('hidden');
    }

    setActiveNav(viewName === 'search' ? 'folder' : viewName);
    closeSidebar();

    if (!options.skipPush) {
      if (viewName === 'folder' && folderId !== null && !options.trail) {
        // Trail will be resolved from /api/folders and pushed right after load
        loadCurrentView({ pushUrlAfterLoad: true });
        return;
      }
      syncBrowserUrl(buildCurrentRouteUrl(), Boolean(options.replace));
    }

    updateDocumentTitle();
    loadCurrentView({ skipUrlSync: true });
  }

  navItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetView = btn.dataset.view;
      switchView(targetView, targetView === 'folder' ? null : state.currentFolderId);
    });
  });

  // Storage Info Rendering
  async function loadStorageInfo() {
    try {
      const res = await apiRequest('/api/storage/info');
      const info = res.data;
      state.storageInfo = info;

      const pct = Math.min(100, Math.round(info.diskUsedPercent || 0));
      const miniPct = document.getElementById('sidebar-storage-percent');
      const miniBar = document.getElementById('sidebar-storage-bar');
      const miniDetail = document.getElementById('sidebar-storage-detail');

      miniPct.textContent = `${pct}%`;
      miniBar.style.width = `${pct}%`;
      miniBar.className = 'progress-fill';
      if (info.isCriticalSpace) miniBar.classList.add('error');
      else if (info.isLowSpace) miniBar.classList.add('warning');

      miniDetail.textContent = `ว่าง ${formatBytes(info.diskFreeBytes)} จาก ${formatBytes(info.diskTotalBytes)}`;

      if (info.isCriticalSpace) {
        storageWarningBanner.className = 'alert alert-error';
        storageWarningBanner.textContent = `คำเตือน: พื้นที่ดิสก์ใกล้เต็มมาก (เหลือพื้นที่ว่าง ${formatBytes(info.diskFreeBytes)}) กรุณาลบไฟล์ที่ไม่จำเป็น`;
      } else if (info.isLowSpace) {
        storageWarningBanner.className = 'alert alert-warning';
        storageWarningBanner.textContent = `แจ้งเตือน: พื้นที่จัดเก็บใกล้เต็ม (เหลือพื้นที่ว่าง ${formatBytes(info.diskFreeBytes)})`;
      } else {
        storageWarningBanner.className = 'alert alert-warning hidden';
      }

      if (state.view === 'storage') {
        renderStorageView(info);
      }
    } catch {
      // Non-fatal on background refresh
    }
  }

  function renderStorageView(info) {
    if (!info) return;
    document.getElementById('stat-total-files').textContent = `${info.totalFiles.toLocaleString('th-TH')} ไฟล์`;
    document.getElementById('stat-stored-bytes').textContent = formatBytes(info.totalStoredBytes);
    document.getElementById('stat-disk-used').textContent = formatBytes(info.diskUsedBytes);
    document.getElementById('stat-disk-free').textContent = formatBytes(info.diskFreeBytes);
    document.getElementById('stat-disk-total').textContent = formatBytes(info.diskTotalBytes);
    document.getElementById('stat-max-file-size').textContent = formatBytes(info.maxFileSize);

    const pct = Math.min(100, Number(info.diskUsedPercent || 0));
    document.getElementById('stat-disk-percent').textContent = `${pct}%`;
    const bar = document.getElementById('stat-disk-bar');
    bar.style.width = `${pct}%`;
    bar.className = 'progress-fill';
    if (info.isCriticalSpace) bar.classList.add('error');
    else if (info.isLowSpace) bar.classList.add('warning');

    const alertEl = document.getElementById('storage-view-alert');
    if (info.isCriticalSpace) {
      alertEl.className = 'alert alert-error';
      alertEl.textContent = 'พื้นที่ว่างเหลือน้อยมาก ระบบอาจปฏิเสธการอัปโหลดไฟล์ใหม่';
    } else if (info.isLowSpace) {
      alertEl.className = 'alert alert-warning';
      alertEl.textContent = 'พื้นที่จัดเก็บใช้งานไปมากกว่า 85% ควรตรวจสอบและจัดการไฟล์';
    } else {
      alertEl.className = 'alert hidden';
    }
  }

  refreshStorageBtn.addEventListener('click', () => loadStorageInfo());

  // Main View Loader
  function setFilesUiState(mode, errorText = '') {
    const showContent = mode === 'content';
    const isDetails = state.viewMode === 'details';

    filesLoadingEl.classList.toggle('hidden', mode !== 'loading');
    filesErrorEl.classList.toggle('hidden', mode !== 'error');
    filesEmptyEl.classList.toggle('hidden', mode !== 'empty');
    filesTableWrapperEl.classList.toggle('hidden', !(showContent && isDetails));
    itemsGridWrapperEl.classList.toggle('hidden', !(showContent && !isDetails));
    paginationBarEl.classList.toggle('hidden', !showContent || state.totalPages <= 1);
    if (mode === 'error') {
      filesErrorTextEl.textContent = errorText;
    }
  }

  async function loadCurrentView(options = {}) {
    renderBreadcrumb();
    searchInput.placeholder =
      state.view === 'notes'
        ? 'ค้นหาหัวข้อหรือเนื้อหาข้อความ...'
        : 'ค้นหาไฟล์หรือโฟลเดอร์...';

    if (state.view === 'notes') {
      browserViewEl.classList.add('hidden');
      storageViewEl.classList.add('hidden');
      notesViewEl.classList.remove('hidden');
      updateDocumentTitle();
      await loadNotes();
      return;
    }

    if (notesViewEl) notesViewEl.classList.add('hidden');

    if (state.view === 'storage') {
      browserViewEl.classList.add('hidden');
      storageViewEl.classList.remove('hidden');
      updateDocumentTitle();
      await loadStorageInfo();
      return;
    }

    storageViewEl.classList.add('hidden');
    browserViewEl.classList.remove('hidden');
    if (compactDropzoneEl && state.view !== 'folder') {
      compactDropzoneEl.classList.add('hidden');
    }
    state.selectedKeys.clear();
    syncSelectionUi();
    filesRetryBtn.textContent = 'ลองใหม่';
    filesRetryBtn.onclick = () => loadCurrentView();
    setFilesUiState('loading');

    try {
      if (state.view === 'search') {
        filesSectionTitleEl.textContent = `ผลการค้นหา "${state.searchQuery}"`;
        const params = new URLSearchParams({
          q: state.searchQuery,
          page: String(state.page),
          limit: String(state.limit)
        });
        const res = await apiRequest(`/api/search?${params.toString()}`);
        state.folders = res.data.folders || [];
        state.files = res.data.files || [];
        state.total = res.meta ? res.meta.total : state.files.length;
        state.totalPages = res.meta ? res.meta.totalPages : 1;
        updateDocumentTitle();
        renderItems();
        return;
      }

      if (state.view === 'folder') {
        filesSectionTitleEl.textContent = 'ไฟล์และโฟลเดอร์';
        const folderParams = new URLSearchParams({
          sortBy: state.sortBy === 'created_at' ? 'created_at' : 'name',
          sortOrder: state.sortOrder
        });
        if (state.currentFolderId !== null) {
          folderParams.set('parentId', String(state.currentFolderId));
        }

        const fileParams = new URLSearchParams({
          view: 'folder',
          sortBy: state.sortBy,
          sortOrder: state.sortOrder,
          page: String(state.page),
          limit: String(state.limit)
        });
        if (state.currentFolderId !== null) {
          fileParams.set('folderId', String(state.currentFolderId));
        }

        const [foldersRes, filesRes] = await Promise.all([
          apiRequest(`/api/folders?${folderParams.toString()}`),
          apiRequest(`/api/files?${fileParams.toString()}`)
        ]);

        state.folders = foldersRes.data.folders || [];
        state.breadcrumb = foldersRes.data.breadcrumb || [];
        state.files = filesRes.data.files || [];
        state.total = filesRes.meta ? filesRes.meta.total : state.files.length;
        state.totalPages = filesRes.meta ? filesRes.meta.totalPages : 1;

        if (options.pushUrlAfterLoad) {
          syncBrowserUrl(buildFolderUrlFromTrail(state.breadcrumb), false);
        } else if (!options.skipUrlSync) {
          syncBrowserUrl(buildFolderUrlFromTrail(state.breadcrumb), true);
        }
        updateDocumentTitle();
        renderBreadcrumb();
        renderItems();
        return;
      }

      // recent or shared
      filesSectionTitleEl.textContent = state.view === 'shared' ? 'ไฟล์ที่กำลังแชร์' : 'ไฟล์ล่าสุด';
      state.folders = [];

      const fileParams = new URLSearchParams({
        view: state.view,
        sortBy: state.sortBy,
        sortOrder: state.sortOrder,
        page: String(state.page),
        limit: String(state.limit)
      });
      const filesRes = await apiRequest(`/api/files?${fileParams.toString()}`);
      state.files = filesRes.data.files || [];
      state.total = filesRes.meta ? filesRes.meta.total : state.files.length;
      state.totalPages = filesRes.meta ? filesRes.meta.totalPages : 1;
      updateDocumentTitle();
      renderItems();
    } catch (err) {
      setFilesUiState('error', err.message || 'ไม่สามารถโหลดข้อมูลได้');
    }
  }

  function getFolderMenuItems(folder, nameHostEl = null) {
    const openFolder = () => switchView('folder', folder.id);
    return [
      { label: 'เปิดโฟลเดอร์', icon: 'folder', onClick: openFolder },
      { label: 'เปลี่ยนชื่อ', icon: 'edit', onClick: () => startInlineRename('folder', folder, nameHostEl) },
      { label: 'ย้ายโฟลเดอร์', icon: 'move', onClick: () => openMoveFolderModal(folder) },
      { divider: true },
      { label: 'ลบโฟลเดอร์', icon: 'trash', danger: true, onClick: () => openDeleteFolderModal(folder) }
    ];
  }

  function getFileMenuItems(file, nameHostEl = null) {
    const items = [
      { label: 'ดูตัวอย่าง', icon: 'eye', onClick: () => openPreviewModal(file) },
      {
        label: 'ดาวน์โหลด',
        icon: 'download',
        onClick: () => {
          window.location.href = `/api/files/${file.id}/download`;
        }
      }
    ];

    if (file.isShared && file.activeShare) {
      items.push({ label: 'คัดลอกลิงก์แชร์', icon: 'copy', onClick: () => copyActiveShareLink(file) });
      items.push({ label: 'ตั้งค่าการแชร์', icon: 'share', onClick: () => openShareModal(file) });
    } else {
      items.push({ label: 'แชร์ไฟล์', icon: 'share', onClick: () => openShareModal(file) });
    }

    items.push(
      { divider: true },
      { label: 'เปลี่ยนชื่อ', icon: 'edit', onClick: () => startInlineRename('file', file, nameHostEl) },
      { label: 'ย้ายไฟล์', icon: 'move', onClick: () => openMoveFileModal(file) },
      { label: 'ตั้งวันหมดอายุ', icon: 'clock', onClick: () => openExpirationModal(file) },
      { divider: true },
      { label: 'ลบไฟล์', icon: 'trash', danger: true, onClick: () => openDeleteFileModal(file) }
    );
    return items;
  }

  function createFileStatusBadges(file) {
    const badges = [];
    if (file.isShared) {
      const b = document.createElement('span');
      b.className = 'badge badge-success';
      b.textContent = file.activeShare && file.activeShare.hasPassword ? 'แชร์ (มีรหัส)' : 'แชร์อยู่';
      badges.push(b);
    } else {
      const b = document.createElement('span');
      b.className = 'badge';
      b.textContent = 'ส่วนตัว';
      badges.push(b);
    }

    if (file.expiresAt) {
      const expBadge = document.createElement('span');
      expBadge.className = 'badge badge-warning';
      expBadge.textContent = `หมดอายุ ${formatDateTime(file.expiresAt)}`;
      badges.push(expBadge);
    }
    return badges;
  }

  function createSelectionCheckbox(key, labelText) {
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'item-checkbox';
    cb.checked = state.selectedKeys.has(key);
    cb.setAttribute('aria-label', `เลือก ${labelText}`);
    cb.addEventListener('click', (e) => e.stopPropagation());
    cb.addEventListener('change', (e) => {
      e.stopPropagation();
      toggleItemSelection(key, cb.checked);
    });
    return cb;
  }

  function updateItemsCountHint(folders, files) {
    if (!itemsCountHintEl) return;
    const parts = [];
    if (folders.length > 0) parts.push(`${folders.length.toLocaleString('th-TH')} โฟลเดอร์`);
    if (state.total > 0) parts.push(`${state.total.toLocaleString('th-TH')} ไฟล์`);
    else if (files.length > 0) parts.push(`${files.length.toLocaleString('th-TH')} ไฟล์`);
    itemsCountHintEl.textContent = parts.length > 0 ? `(${parts.join(', ')})` : '';
  }

  function syncCompactDropzone() {
    if (!compactDropzoneEl) return;
    const hasItems = (state.folders && state.folders.length > 0) || (state.files && state.files.length > 0);
    const shouldShow = state.view === 'folder' && hasItems;
    compactDropzoneEl.classList.toggle('hidden', !shouldShow);
    if (shouldShow && compactDropzoneLabelEl) {
      const folderName =
        state.breadcrumb.length > 0 ? state.breadcrumb[state.breadcrumb.length - 1].name : '';
      compactDropzoneLabelEl.textContent = folderName
        ? `ลากไฟล์มาวางที่นี่เพื่ออัปโหลดเข้า "${folderName}"`
        : 'ลากไฟล์มาวางที่นี่เพื่ออัปโหลด';
    }
  }

  // Unified Windows-style Renderer (Folders first, then Files)
  function renderItems() {
    const folders = state.folders || [];
    const files = state.files || [];
    updateItemsCountHint(folders, files);
    syncCompactDropzone();

    if (folders.length === 0 && files.length === 0) {
      const showCreateCtas = state.view === 'folder';
      if (filesEmptyActionsEl) {
        filesEmptyActionsEl.classList.toggle('hidden', !showCreateCtas);
      }
      if (state.view === 'search') {
        filesEmptyTitleEl.textContent = 'ไม่พบไฟล์หรือโฟลเดอร์ที่ตรงกับคำค้นหา';
        filesEmptyDescEl.textContent = 'ลองค้นหาด้วยคำอื่นหรือนามสกุลไฟล์ เช่น pdf, jpg';
      } else if (state.view === 'shared') {
        filesEmptyTitleEl.textContent = 'ยังไม่มีไฟล์ที่เปิดแชร์';
        filesEmptyDescEl.textContent = 'คลิกขวาหรือกดปุ่มแชร์ที่ไฟล์ใดก็ได้เพื่อสร้างลิงก์สาธารณะ';
      } else {
        filesEmptyTitleEl.textContent = 'ยังไม่มีไฟล์หรือโฟลเดอร์ในตำแหน่งนี้';
        filesEmptyDescEl.textContent = 'ลากไฟล์จากเครื่องมาปล่อยตรงไหนของหน้าจอก็ได้ หรือกดปุ่มด้านล่างเพื่อเริ่มต้น';
      }
      setFilesUiState('empty');
      syncSelectionUi();
      return;
    }

    if (state.viewMode === 'details') {
      renderDetailsTable(folders, files);
    } else if (state.viewMode === 'list') {
      renderCompactList(folders, files);
    } else {
      renderIconGrid(folders, files, state.viewMode);
    }

    paginationInfoEl.textContent = `หน้า ${state.page} จาก ${state.totalPages} (ทั้งหมด ${state.total.toLocaleString('th-TH')} ไฟล์)`;
    pagePrevBtn.disabled = state.page <= 1;
    pageNextBtn.disabled = state.page >= state.totalPages;
    setFilesUiState('content');
    syncSelectionUi();
  }

  function renderDetailsTable(folders, files) {
    const frag = document.createDocumentFragment();

    // Folders first
    for (const folder of folders) {
      const key = itemKey('folder', folder.id);
      const tr = document.createElement('tr');
      tr.dataset.clickable = 'true';
      tr.dataset.itemKey = key;

      const openFolder = () => switchView('folder', folder.id);
      tr.addEventListener('click', (e) => {
        if (state.selectMode && !e.target.closest('button')) {
          toggleItemSelection(key);
          return;
        }
        openFolder();
      });

      const tdCheck = document.createElement('td');
      tdCheck.className = 'col-select';
      tdCheck.appendChild(createSelectionCheckbox(key, folder.name));
      tr.appendChild(tdCheck);

      const tdName = document.createElement('td');
      const nameWrap = document.createElement('div');
      nameWrap.className = 'file-name-cell';
      nameWrap.appendChild(createFolderIcon('md'));

      const nameCol = document.createElement('div');
      nameCol.className = 'flex-1-min';
      const nameBtn = document.createElement('button');
      nameBtn.type = 'button';
      nameBtn.className = 'file-name-btn';
      nameBtn.textContent = folder.name;
      nameBtn.title = folder.name;
      nameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openFolder();
      });
      nameCol.appendChild(nameBtn);
      nameWrap.appendChild(nameCol);
      tdName.appendChild(nameWrap);
      tr.appendChild(tdName);

      tr.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openDropdownAtPoint(e.clientX, e.clientY, getFolderMenuItems(folder, nameCol));
      });

      attachDraggable(tr, {
        kind: 'folder',
        id: folder.id,
        name: folder.name,
        parentId: folder.parent_id
      });
      attachDropTarget(tr, { targetFolderId: folder.id, targetLabel: folder.name });

      const tdType = document.createElement('td');
      tdType.className = 'hide-mobile';
      tdType.textContent = 'โฟลเดอร์';
      tr.appendChild(tdType);

      const tdSize = document.createElement('td');
      tdSize.className = 'tabular-nums';
      tdSize.textContent = '-';
      tr.appendChild(tdSize);

      const tdDate = document.createElement('td');
      tdDate.className = 'hide-mobile tabular-nums';
      tdDate.textContent = formatDateTime(folder.created_at);
      tr.appendChild(tdDate);

      const tdStatus = document.createElement('td');
      tdStatus.className = 'hide-mobile';
      tdStatus.textContent = '-';
      tr.appendChild(tdStatus);

      const tdActions = document.createElement('td');
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'file-row-actions';

      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.className = 'btn btn-ghost btn-icon';
      menuBtn.title = 'เมนูจัดการโฟลเดอร์';
      menuBtn.setAttribute('aria-label', `จัดการโฟลเดอร์ ${folder.name}`);
      menuBtn.appendChild(createSvgIcon('more', 'icon-sm'));
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDropdown(menuBtn, getFolderMenuItems(folder, nameCol));
      });
      actionsWrap.appendChild(menuBtn);
      tdActions.appendChild(actionsWrap);
      tr.appendChild(tdActions);

      frag.appendChild(tr);
    }

    // Files after folders
    for (const file of files) {
      const key = itemKey('file', file.id);
      const tr = document.createElement('tr');
      tr.dataset.clickable = 'true';
      tr.dataset.itemKey = key;
      tr.addEventListener('click', (e) => {
        if (state.selectMode && !e.target.closest('button')) {
          toggleItemSelection(key);
          return;
        }
        openPreviewModal(file);
      });

      const tdCheck = document.createElement('td');
      tdCheck.className = 'col-select';
      tdCheck.appendChild(createSelectionCheckbox(key, file.displayName));
      tr.appendChild(tdCheck);

      const tdName = document.createElement('td');
      const nameWrap = document.createElement('div');
      nameWrap.className = 'file-name-cell';
      nameWrap.appendChild(createFileTypeIcon(file.extension, 'md'));

      const nameCol = document.createElement('div');
      nameCol.className = 'flex-1-min';

      const nameBtn = document.createElement('button');
      nameBtn.type = 'button';
      nameBtn.className = 'file-name-btn';
      nameBtn.textContent = file.displayName;
      nameBtn.title = file.displayName;
      nameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openPreviewModal(file);
      });
      nameCol.appendChild(nameBtn);

      if (file.folderName && state.view !== 'folder') {
        const sub = document.createElement('div');
        sub.className = 'file-submeta';
        sub.textContent = `โฟลเดอร์: ${file.folderName}`;
        nameCol.appendChild(sub);
      }

      nameWrap.appendChild(nameCol);
      tdName.appendChild(nameWrap);
      tr.appendChild(tdName);

      tr.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openDropdownAtPoint(e.clientX, e.clientY, getFileMenuItems(file, nameCol));
      });

      attachDraggable(tr, {
        kind: 'file',
        id: file.id,
        name: file.displayName,
        folderId: file.folderId
      });

      const tdType = document.createElement('td');
      tdType.className = 'hide-mobile';
      tdType.textContent = file.extension ? file.extension.toUpperCase() : 'ไฟล์';
      tr.appendChild(tdType);

      const tdSize = document.createElement('td');
      tdSize.className = 'tabular-nums';
      tdSize.textContent = formatBytes(file.size);
      tr.appendChild(tdSize);

      const tdDate = document.createElement('td');
      tdDate.className = 'hide-mobile tabular-nums';
      tdDate.textContent = formatDateTime(file.createdAt);
      tr.appendChild(tdDate);

      const tdStatus = document.createElement('td');
      tdStatus.className = 'hide-mobile';
      const badgesWrap = document.createElement('div');
      badgesWrap.style.display = 'flex';
      badgesWrap.style.flexWrap = 'wrap';
      badgesWrap.style.gap = '4px';
      for (const b of createFileStatusBadges(file)) {
        badgesWrap.appendChild(b);
      }
      tdStatus.appendChild(badgesWrap);
      tr.appendChild(tdStatus);

      const tdActions = document.createElement('td');
      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'file-row-actions';

      // 1-click quick hover actions: Download + Copy Link (if shared) / Share
      const quickWrap = document.createElement('div');
      quickWrap.className = 'row-quick-actions hide-mobile';

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'btn btn-ghost btn-icon';
      dlBtn.title = 'ดาวน์โหลดทันที';
      dlBtn.setAttribute('aria-label', `ดาวน์โหลด ${file.displayName}`);
      dlBtn.appendChild(createSvgIcon('download', 'icon-sm'));
      dlBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.location.href = `/api/files/${file.id}/download`;
      });

      const shareOrCopyBtn = document.createElement('button');
      shareOrCopyBtn.type = 'button';
      shareOrCopyBtn.className = 'btn btn-ghost btn-icon';
      if (file.isShared && file.activeShare) {
        shareOrCopyBtn.title = 'คัดลอกลิงก์แชร์ทันที';
        shareOrCopyBtn.setAttribute('aria-label', `คัดลอกลิงก์แชร์ ${file.displayName}`);
        shareOrCopyBtn.appendChild(createSvgIcon('copy', 'icon-sm'));
        shareOrCopyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          copyActiveShareLink(file);
        });
      } else {
        shareOrCopyBtn.title = 'แชร์ไฟล์';
        shareOrCopyBtn.setAttribute('aria-label', `แชร์ไฟล์ ${file.displayName}`);
        shareOrCopyBtn.appendChild(createSvgIcon('share', 'icon-sm'));
        shareOrCopyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openShareModal(file);
        });
      }

      quickWrap.appendChild(dlBtn);
      quickWrap.appendChild(shareOrCopyBtn);

      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.className = 'btn btn-ghost btn-icon';
      menuBtn.title = 'เมนูจัดการ';
      menuBtn.setAttribute('aria-label', `เมนูจัดการ ${file.displayName}`);
      menuBtn.appendChild(createSvgIcon('more', 'icon-sm'));
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDropdown(menuBtn, getFileMenuItems(file, nameCol));
      });

      actionsWrap.appendChild(quickWrap);
      actionsWrap.appendChild(menuBtn);
      tdActions.appendChild(actionsWrap);
      tr.appendChild(tdActions);

      frag.appendChild(tr);
    }

    filesTbodyEl.replaceChildren(frag);
  }

  function renderCompactList(folders, files) {
    itemsGridWrapperEl.className = 'items-list-view';
    const frag = document.createDocumentFragment();

    const createListRow = ({ key, iconEl, name, ariaLabel, onOpen, getMenuItems, dragPayload, dropConfig }) => {
      const row = document.createElement('div');
      row.className = 'item-list-row';
      row.dataset.itemKey = key;
      row.setAttribute('tabindex', '0');

      const main = document.createElement('div');
      main.className = 'item-list-main';
      main.appendChild(createSelectionCheckbox(key, name));
      main.appendChild(iconEl);

      const nameHost = document.createElement('div');
      nameHost.className = 'flex-1-min';
      const nameEl = document.createElement('span');
      nameEl.className = 'item-list-name';
      nameEl.textContent = name;
      nameEl.title = name;
      nameHost.appendChild(nameEl);
      main.appendChild(nameHost);

      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'btn btn-ghost btn-icon';
      moreBtn.setAttribute('aria-label', ariaLabel);
      moreBtn.appendChild(createSvgIcon('more', 'icon-sm'));
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDropdown(moreBtn, getMenuItems(nameHost));
      });

      row.addEventListener('click', (e) => {
        if (state.selectMode && !e.target.closest('button')) {
          toggleItemSelection(key);
          return;
        }
        onOpen();
      });
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openDropdownAtPoint(e.clientX, e.clientY, getMenuItems(nameHost));
      });
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      });

      attachDraggable(row, dragPayload);
      if (dropConfig) attachDropTarget(row, dropConfig);

      row.appendChild(main);
      row.appendChild(moreBtn);
      return row;
    };

    for (const folder of folders) {
      frag.appendChild(
        createListRow({
          key: itemKey('folder', folder.id),
          iconEl: createFolderIcon('xs'),
          name: folder.name,
          ariaLabel: `จัดการโฟลเดอร์ ${folder.name}`,
          onOpen: () => switchView('folder', folder.id),
          getMenuItems: (host) => getFolderMenuItems(folder, host),
          dragPayload: { kind: 'folder', id: folder.id, name: folder.name, parentId: folder.parent_id },
          dropConfig: { targetFolderId: folder.id, targetLabel: folder.name }
        })
      );
    }

    for (const file of files) {
      frag.appendChild(
        createListRow({
          key: itemKey('file', file.id),
          iconEl: createFileTypeIcon(file.extension, 'xs'),
          name: file.displayName,
          ariaLabel: `เมนูจัดการ ${file.displayName}`,
          onOpen: () => openPreviewModal(file),
          getMenuItems: (host) => getFileMenuItems(file, host),
          dragPayload: { kind: 'file', id: file.id, name: file.displayName, folderId: file.folderId }
        })
      );
    }

    itemsGridWrapperEl.replaceChildren(frag);
  }

  function renderIconGrid(folders, files, mode) {
    const isLarge = mode === 'large';
    const iconSize = isLarge ? 'large' : 'medium';
    itemsGridWrapperEl.className = isLarge ? 'items-grid-large' : 'items-grid-medium';

    const frag = document.createDocumentFragment();

    const createCard = ({ key, iconEl, name, metaText, badges = [], fileObj = null, ariaLabel, onOpen, getMenuItems, dragPayload, dropConfig }) => {
      const card = document.createElement('div');
      card.className = 'item-card';
      card.dataset.itemKey = key;
      card.setAttribute('tabindex', '0');

      const selectWrap = document.createElement('div');
      selectWrap.className = 'item-card-select';
      selectWrap.appendChild(createSelectionCheckbox(key, name));
      card.appendChild(selectWrap);

      const iconWrap = document.createElement('div');
      iconWrap.className = 'item-card-icon';
      iconWrap.appendChild(iconEl);

      const nameHost = document.createElement('div');
      nameHost.style.width = '100%';
      const nameEl = document.createElement('div');
      nameEl.className = 'item-card-name';
      nameEl.textContent = name;
      nameEl.title = name;
      nameHost.appendChild(nameEl);

      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'btn btn-ghost btn-icon item-card-more';
      moreBtn.setAttribute('aria-label', ariaLabel);
      moreBtn.appendChild(createSvgIcon('more', 'icon-sm'));
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDropdown(moreBtn, getMenuItems(nameHost));
      });
      card.appendChild(moreBtn);
      card.appendChild(iconWrap);
      card.appendChild(nameHost);

      if (metaText) {
        const metaEl = document.createElement('div');
        metaEl.className = 'item-card-meta tabular-nums';
        metaEl.textContent = metaText;
        card.appendChild(metaEl);
      }

      if (isLarge && badges.length > 0) {
        const badgeWrap = document.createElement('div');
        badgeWrap.className = 'item-card-badges';
        for (const b of badges) {
          badgeWrap.appendChild(b);
        }
        card.appendChild(badgeWrap);
      }

      // 1-click hover quick actions on file cards
      if (fileObj) {
        const quick = document.createElement('div');
        quick.className = 'item-card-quick';

        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'btn btn-ghost btn-icon';
        dlBtn.title = 'ดาวน์โหลดทันที';
        dlBtn.setAttribute('aria-label', `ดาวน์โหลด ${name}`);
        dlBtn.appendChild(createSvgIcon('download', 'icon-sm'));
        dlBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          window.location.href = `/api/files/${fileObj.id}/download`;
        });
        quick.appendChild(dlBtn);

        const shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.className = 'btn btn-ghost btn-icon';
        if (fileObj.isShared && fileObj.activeShare) {
          shareBtn.title = 'คัดลอกลิงก์แชร์ทันที';
          shareBtn.setAttribute('aria-label', `คัดลอกลิงก์แชร์ ${name}`);
          shareBtn.appendChild(createSvgIcon('copy', 'icon-sm'));
          shareBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            copyActiveShareLink(fileObj);
          });
        } else {
          shareBtn.title = 'แชร์ไฟล์';
          shareBtn.setAttribute('aria-label', `แชร์ไฟล์ ${name}`);
          shareBtn.appendChild(createSvgIcon('share', 'icon-sm'));
          shareBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openShareModal(fileObj);
          });
        }
        quick.appendChild(shareBtn);
        card.appendChild(quick);
      }

      card.addEventListener('click', (e) => {
        if (state.selectMode && !e.target.closest('button')) {
          toggleItemSelection(key);
          return;
        }
        onOpen();
      });
      card.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openDropdownAtPoint(e.clientX, e.clientY, getMenuItems(nameHost));
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      });

      attachDraggable(card, dragPayload);
      if (dropConfig) attachDropTarget(card, dropConfig);

      return card;
    };

    for (const folder of folders) {
      frag.appendChild(
        createCard({
          key: itemKey('folder', folder.id),
          iconEl: createFolderIcon(iconSize),
          name: folder.name,
          metaText: 'โฟลเดอร์',
          ariaLabel: `จัดการโฟลเดอร์ ${folder.name}`,
          onOpen: () => switchView('folder', folder.id),
          getMenuItems: (host) => getFolderMenuItems(folder, host),
          dragPayload: { kind: 'folder', id: folder.id, name: folder.name, parentId: folder.parent_id },
          dropConfig: { targetFolderId: folder.id, targetLabel: folder.name }
        })
      );
    }

    for (const file of files) {
      const badges = [];
      if (file.isShared) {
        const b = document.createElement('span');
        b.className = 'badge badge-success';
        b.textContent = file.activeShare && file.activeShare.hasPassword ? 'แชร์ (มีรหัส)' : 'แชร์อยู่';
        badges.push(b);
      }
      if (file.expiresAt) {
        const expBadge = document.createElement('span');
        expBadge.className = 'badge badge-warning';
        expBadge.textContent = 'มีวันหมดอายุ';
        badges.push(expBadge);
      }

      frag.appendChild(
        createCard({
          key: itemKey('file', file.id),
          iconEl: createFileTypeIcon(file.extension, iconSize),
          name: file.displayName,
          metaText: file.folderName && state.view !== 'folder'
            ? `${formatBytes(file.size)} • ${file.folderName}`
            : formatBytes(file.size),
          badges,
          fileObj: file,
          ariaLabel: `เมนูจัดการ ${file.displayName}`,
          onOpen: () => openPreviewModal(file),
          getMenuItems: (host) => getFileMenuItems(file, host),
          dragPayload: { kind: 'file', id: file.id, name: file.displayName, folderId: file.folderId }
        })
      );
    }

    itemsGridWrapperEl.replaceChildren(frag);
  }

  // Sort & Pagination
  sortSelect.addEventListener('change', () => {
    const [col, ord] = sortSelect.value.split(':');
    state.sortBy = col;
    state.sortOrder = ord;
    state.page = 1;
    loadCurrentView();
  });

  pagePrevBtn.addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      loadCurrentView();
    }
  });

  pageNextBtn.addEventListener('click', () => {
    if (state.page < state.totalPages) {
      state.page += 1;
      loadCurrentView();
    }
  });

  // Search with Debounce (300ms) — searches Notes when on /notes, otherwise Files/Folders
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim();
    searchClearBtn.classList.toggle('hidden', q.length === 0);
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      if (state.view === 'notes') {
        state.notesQuery = q;
        state.notesPage = 1;
        loadNotes();
        return;
      }
      if (!q) {
        if (state.view === 'search') {
          switchView('folder', state.currentFolderId, { trail: state.breadcrumb });
        }
        return;
      }
      const alreadySearching = state.view === 'search';
      state.searchQuery = q;
      state.view = 'search';
      state.page = 1;
      syncBrowserUrl(buildCurrentRouteUrl(), alreadySearching);
      updateDocumentTitle();
      loadCurrentView({ skipUrlSync: true });
    }, 300);
  });

  searchClearBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchClearBtn.classList.add('hidden');
    if (state.view === 'notes') {
      state.notesQuery = '';
      state.notesPage = 1;
      loadNotes();
      searchInput.focus();
      return;
    }
    state.searchQuery = '';
    if (state.view === 'search') {
      switchView('folder', state.currentFolderId, { trail: state.breadcrumb });
    }
    searchInput.focus();
  });

  // Upload Triggers & Full-page Drag-and-Drop
  const openFilePicker = () => filePickerInput.click();
  uploadTriggerBtn.addEventListener('click', openFilePicker);
  if (emptyUploadBtn) emptyUploadBtn.addEventListener('click', openFilePicker);
  if (emptyFolderBtn) emptyFolderBtn.addEventListener('click', () => createFolderBtn.click());

  if (compactDropzoneEl) {
    compactDropzoneEl.addEventListener('click', openFilePicker);

    ['dragenter', 'dragover'].forEach((evt) => {
      compactDropzoneEl.addEventListener(evt, (e) => {
        if (activeDragPayload || !isExternalFileDrag(e.dataTransfer)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        globalDropOverlayEl.classList.add('hidden');
        compactDropzoneEl.classList.add('drag-over');
      });
    });

    compactDropzoneEl.addEventListener('dragleave', (e) => {
      if (e.relatedTarget && compactDropzoneEl.contains(e.relatedTarget)) return;
      compactDropzoneEl.classList.remove('drag-over');
    });

    compactDropzoneEl.addEventListener('drop', (e) => {
      compactDropzoneEl.classList.remove('drag-over');
      if (activeDragPayload) return;
      hideGlobalDropOverlay();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        uploadManager.enqueueFiles(e.dataTransfer.files);
      }
    });
  }

  filePickerInput.addEventListener('change', () => {
    if (filePickerInput.files && filePickerInput.files.length > 0) {
      uploadManager.enqueueFiles(filePickerInput.files);
      filePickerInput.value = '';
    }
  });

  // Right-click empty area inside browser panel
  if (browserPanelEl) {
    browserPanelEl.addEventListener('contextmenu', (e) => {
      if (e.target.closest('[data-item-key]')) return;
      e.preventDefault();
      openDropdownAtPoint(e.clientX, e.clientY, [
        { label: 'อัปโหลดไฟล์', icon: 'upload', onClick: openFilePicker },
        { label: 'สร้างโฟลเดอร์ใหม่', icon: 'folderPlus', onClick: () => createFolderBtn.click() },
        { divider: true },
        { label: 'รีเฟรชรายการ', icon: 'refresh', onClick: () => loadCurrentView() }
      ]);
    });
  }

  // Full-window OS File Drag & Drop Overlay
  window.addEventListener('dragenter', (e) => {
    if (activeDragPayload || state.view === 'storage' || state.view === 'notes' || !isExternalFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    windowDragDepth += 1;
    globalDropTitleEl.textContent = `ปล่อยไฟล์เพื่ออัปโหลดเข้า "${getCurrentDropFolderLabel()}"`;
    globalDropOverlayEl.classList.remove('hidden');
  });

  window.addEventListener('dragover', (e) => {
    if (activeDragPayload || state.view === 'storage' || state.view === 'notes' || !isExternalFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  });

  window.addEventListener('dragleave', (e) => {
    if (activeDragPayload) return;
    if (windowDragDepth > 0) windowDragDepth -= 1;
    if (windowDragDepth === 0 || (e.clientX <= 0 && e.clientY <= 0)) {
      hideGlobalDropOverlay();
    }
  });

  window.addEventListener('drop', (e) => {
    if (activeDragPayload) return;
    hideGlobalDropOverlay();
    if (state.view === 'storage' || state.view === 'notes') return;
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      uploadManager.enqueueFiles(e.dataTransfer.files);
    }
  });

  // Bulk Move & Bulk Delete Modals
  async function openBulkMoveModal() {
    const selected = getSelectedEntries();
    if (selected.length === 0) return;

    try {
      const res = await apiRequest('/api/folders?all=true');
      const allFolders = res.data.folders || [];

      const excluded = new Set();
      for (const item of selected) {
        if (item.kind === 'folder') excluded.add(item.id);
      }
      let added = true;
      while (added) {
        added = false;
        for (const f of allFolders) {
          if (f.parent_id !== null && excluded.has(f.parent_id) && !excluded.has(f.id)) {
            excluded.add(f.id);
            added = true;
          }
        }
      }

      const byParent = new Map();
      for (const f of allFolders) {
        if (excluded.has(f.id)) continue;
        const key = f.parent_id === null ? 'root' : f.parent_id;
        if (!byParent.has(key)) byParent.set(key, []);
        byParent.get(key).push(f);
      }

      const select = document.createElement('select');
      select.className = 'select';
      const rootOpt = document.createElement('option');
      rootOpt.value = '';
      rootOpt.textContent = 'ไฟล์ของฉัน (โฟลเดอร์หลัก)';
      select.appendChild(rootOpt);

      const appendBranch = (parentKey, depth) => {
        const list = byParent.get(parentKey) || [];
        for (const f of list) {
          const opt = document.createElement('option');
          opt.value = String(f.id);
          opt.textContent = `${'— '.repeat(depth + 1)}${f.name}`;
          select.appendChild(opt);
          appendBranch(f.id, depth + 1);
        }
      };
      appendBranch('root', 0);

      const wrap = document.createElement('div');
      const group = document.createElement('div');
      group.className = 'form-group';
      const label = document.createElement('label');
      label.className = 'form-label';
      label.textContent = `เลือกโฟลเดอร์ปลายทางสำหรับ ${selected.length} รายการที่เลือก`;
      group.appendChild(label);
      group.appendChild(select);
      wrap.appendChild(group);

      openModal({
        title: `ย้าย ${selected.length} รายการ`,
        bodyEl: wrap,
        footerButtons: [
          { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
          {
            label: 'ย้ายรายการที่เลือก',
            className: 'btn btn-primary',
            onClick: async () => {
              const targetId = select.value ? Number(select.value) : null;
              const targetText = select.options[select.selectedIndex]
                ? select.options[select.selectedIndex].textContent.replace(/^(— )+/, '')
                : 'ไฟล์ของฉัน';
              closeModal();
              await moveItemsToFolder(selected, targetId, targetText);
            }
          }
        ]
      });
    } catch (err) {
      showToast(err.message || 'ไม่สามารถโหลดรายการโฟลเดอร์ได้', 'error');
    }
  }

  function openBulkDeleteModal() {
    const selected = getSelectedEntries();
    if (selected.length === 0) return;

    const folderCount = selected.filter((i) => i.kind === 'folder').length;
    const fileCount = selected.filter((i) => i.kind === 'file').length;
    const parts = [];
    if (folderCount > 0) parts.push(`${folderCount} โฟลเดอร์`);
    if (fileCount > 0) parts.push(`${fileCount} ไฟล์`);

    const wrap = document.createElement('div');
    const p1 = document.createElement('p');
    p1.textContent = `ต้องการลบ ${parts.join(' และ ')} ถาวรใช่หรือไม่?`;
    wrap.appendChild(p1);

    const warn = document.createElement('div');
    warn.className = 'alert alert-error';
    warn.textContent =
      folderCount > 0
        ? 'ไฟล์ทั้งหมด โฟลเดอร์ย่อยภายใน และลิงก์แชร์ที่เกี่ยวข้องจะถูกลบถาวรและไม่สามารถกู้คืนได้'
        : 'ไฟล์และลิงก์แชร์ทั้งหมดของรายการที่เลือกจะถูกลบถาวรและไม่สามารถกู้คืนได้';
    wrap.appendChild(warn);

    openModal({
      title: `ยืนยันการลบ ${selected.length} รายการ`,
      bodyEl: wrap,
      footerButtons: [
        { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
        {
          label: 'ลบถาวรทั้งหมด',
          className: 'btn btn-danger',
          onClick: async (btn) => {
            btn.disabled = true;
            btn.textContent = 'กำลังลบ...';
            let deleted = 0;
            let lastErr = null;
            for (const item of selected) {
              try {
                const url = item.kind === 'folder' ? `/api/folders/${item.id}` : `/api/files/${item.id}`;
                await apiRequest(url, { method: 'DELETE' });
                deleted += 1;
              } catch (err) {
                lastErr = err;
              }
            }
            closeModal();
            clearSelection();
            if (deleted > 0) {
              showToast(`ลบเรียบร้อยแล้ว ${deleted} รายการ`, 'success');
            }
            if (lastErr) {
              showToast(lastErr.message || 'บางรายการลบไม่สำเร็จ', 'error');
            }
            await Promise.all([applyLocationRoute(), loadStorageInfo()]);
          }
        }
      ]
    });
  }

  // Modals: Create / Rename / Move / Delete Folder
  createFolderBtn.addEventListener('click', () => {
    const form = document.createElement('form');
    const group = document.createElement('div');
    group.className = 'form-group';
    const label = document.createElement('label');
    label.className = 'form-label';
    label.setAttribute('for', 'new-folder-name');
    label.textContent = 'ชื่อโฟลเดอร์ใหม่';
    const input = document.createElement('input');
    input.id = 'new-folder-name';
    input.type = 'text';
    input.className = 'input';
    input.placeholder = 'เช่น เอกสารส่วนตัว';
    input.required = true;
    group.appendChild(label);
    group.appendChild(input);
    form.appendChild(group);

    const submit = async () => {
      const name = input.value.trim();
      if (!name) {
        showToast('กรุณากรอกชื่อโฟลเดอร์', 'warning');
        return;
      }
      try {
        await apiRequest('/api/folders', {
          method: 'POST',
          body: {
            name,
            parentId: state.view === 'folder' ? state.currentFolderId : null
          }
        });
        closeModal();
        showToast('สร้างโฟลเดอร์สำเร็จ', 'success');
        if (state.view !== 'folder') {
          switchView('folder', null);
        } else {
          loadCurrentView();
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submit();
    });

    openModal({
      title: 'สร้างโฟลเดอร์ใหม่',
      bodyEl: form,
      footerButtons: [
        { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
        { label: 'สร้างโฟลเดอร์', className: 'btn btn-primary', onClick: submit }
      ]
    });
  });

  function openRenameFolderModal(folder) {
    const form = document.createElement('form');
    const group = document.createElement('div');
    group.className = 'form-group';
    const label = document.createElement('label');
    label.className = 'form-label';
    label.setAttribute('for', 'rename-folder-input');
    label.textContent = 'ชื่อโฟลเดอร์ใหม่';
    const input = document.createElement('input');
    input.id = 'rename-folder-input';
    input.type = 'text';
    input.className = 'input';
    input.value = folder.name;
    input.required = true;
    group.appendChild(label);
    group.appendChild(input);
    form.appendChild(group);

    const submit = async () => {
      const name = input.value.trim();
      if (!name) return;
      try {
        await apiRequest(`/api/folders/${folder.id}`, {
          method: 'PATCH',
          body: { name }
        });
        closeModal();
        showToast('เปลี่ยนชื่อโฟลเดอร์สำเร็จ', 'success');
        loadCurrentView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submit();
    });

    openModal({
      title: 'เปลี่ยนชื่อโฟลเดอร์',
      bodyEl: form,
      footerButtons: [
        { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
        { label: 'บันทึก', className: 'btn btn-primary', onClick: submit }
      ]
    });
  }

  async function buildFolderSelect(excludeFolderId = null, selectedId = null) {
    const res = await apiRequest('/api/folders?all=true');
    const allFolders = res.data.folders || [];

    // Compute excluded subtree when moving a folder
    const excluded = new Set();
    if (excludeFolderId !== null) {
      excluded.add(excludeFolderId);
      let added = true;
      while (added) {
        added = false;
        for (const f of allFolders) {
          if (f.parent_id !== null && excluded.has(f.parent_id) && !excluded.has(f.id)) {
            excluded.add(f.id);
            added = true;
          }
        }
      }
    }

    const byParent = new Map();
    for (const f of allFolders) {
      if (excluded.has(f.id)) continue;
      const key = f.parent_id === null ? 'root' : f.parent_id;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key).push(f);
    }

    const select = document.createElement('select');
    select.className = 'select';

    const rootOpt = document.createElement('option');
    rootOpt.value = '';
    rootOpt.textContent = 'ไฟล์ของฉัน (โฟลเดอร์หลัก)';
    if (selectedId === null) rootOpt.selected = true;
    select.appendChild(rootOpt);

    const appendBranch = (parentKey, depth) => {
      const list = byParent.get(parentKey) || [];
      for (const f of list) {
        const opt = document.createElement('option');
        opt.value = String(f.id);
        opt.textContent = `${'— '.repeat(depth + 1)}${f.name}`;
        if (selectedId === f.id) opt.selected = true;
        select.appendChild(opt);
        appendBranch(f.id, depth + 1);
      }
    };
    appendBranch('root', 0);

    return select;
  }

  async function openMoveFolderModal(folder) {
    try {
      const select = await buildFolderSelect(folder.id, folder.parent_id);
      const wrap = document.createElement('div');
      const group = document.createElement('div');
      group.className = 'form-group';
      const label = document.createElement('label');
      label.className = 'form-label';
      label.textContent = `เลือกโฟลเดอร์ปลายทางสำหรับ "${folder.name}"`;
      group.appendChild(label);
      group.appendChild(select);
      wrap.appendChild(group);

      openModal({
        title: 'ย้ายโฟลเดอร์',
        bodyEl: wrap,
        footerButtons: [
          { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
          {
            label: 'ย้ายโฟลเดอร์',
            className: 'btn btn-primary',
            onClick: async () => {
              try {
                await apiRequest(`/api/folders/${folder.id}`, {
                  method: 'PATCH',
                  body: { parentId: select.value ? Number(select.value) : null }
                });
                closeModal();
                showToast('ย้ายโฟลเดอร์สำเร็จ', 'success');
                loadCurrentView();
              } catch (err) {
                showToast(err.message, 'error');
              }
            }
          }
        ]
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function openDeleteFolderModal(folder) {
    try {
      const infoRes = await apiRequest(`/api/folders/${folder.id}`);
      const stats = infoRes.data.stats;

      const wrap = document.createElement('div');
      const p1 = document.createElement('p');
      p1.textContent = `ต้องการลบโฟลเดอร์ "${folder.name}" ใช่หรือไม่?`;
      wrap.appendChild(p1);

      if (stats.subfolderCount > 0 || stats.fileCount > 0) {
        const alert = document.createElement('div');
        alert.className = 'alert alert-error';
        alert.textContent = `โฟลเดอร์นี้มีโฟลเดอร์ย่อย ${stats.subfolderCount} รายการ และไฟล์ ${stats.fileCount} ไฟล์ (${formatBytes(stats.totalSize)}) ข้อมูลทั้งหมดและลิงก์แชร์ภายในจะถูกลบถาวร`;
        wrap.appendChild(alert);
      } else {
        const hint = document.createElement('p');
        hint.className = 'form-hint';
        hint.textContent = 'โฟลเดอร์นี้ว่างเปล่าและจะถูกลบถาวร';
        wrap.appendChild(hint);
      }

      openModal({
        title: 'ยืนยันการลบโฟลเดอร์',
        bodyEl: wrap,
        footerButtons: [
          { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
          {
            label: 'ลบโฟลเดอร์ถาวร',
            className: 'btn btn-danger',
            onClick: async () => {
              try {
                await apiRequest(`/api/folders/${folder.id}`, { method: 'DELETE' });
                closeModal();
                showToast('ลบโฟลเดอร์เรียบร้อยแล้ว', 'success');
                loadCurrentView();
                loadStorageInfo();
              } catch (err) {
                showToast(err.message, 'error');
              }
            }
          }
        ]
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // Modals: Rename / Move / Expire / Delete File
  function openRenameFileModal(file) {
    const form = document.createElement('form');
    const group = document.createElement('div');
    group.className = 'form-group';
    const label = document.createElement('label');
    label.className = 'form-label';
    label.setAttribute('for', 'rename-file-input');
    label.textContent = 'ชื่อไฟล์ใหม่';
    const input = document.createElement('input');
    input.id = 'rename-file-input';
    input.type = 'text';
    input.className = 'input';
    input.value = file.displayName;
    input.required = true;
    group.appendChild(label);
    group.appendChild(input);
    form.appendChild(group);

    const submit = async () => {
      const displayName = input.value.trim();
      if (!displayName) return;
      try {
        await apiRequest(`/api/files/${file.id}`, {
          method: 'PATCH',
          body: { displayName }
        });
        closeModal();
        showToast('เปลี่ยนชื่อไฟล์สำเร็จ', 'success');
        loadCurrentView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submit();
    });

    openModal({
      title: 'เปลี่ยนชื่อไฟล์',
      bodyEl: form,
      footerButtons: [
        { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
        { label: 'บันทึก', className: 'btn btn-primary', onClick: submit }
      ]
    });
  }

  async function openMoveFileModal(file) {
    try {
      const select = await buildFolderSelect(null, file.folderId);
      const wrap = document.createElement('div');
      const group = document.createElement('div');
      group.className = 'form-group';
      const label = document.createElement('label');
      label.className = 'form-label';
      label.textContent = `เลือกโฟลเดอร์ปลายทางสำหรับ "${file.displayName}"`;
      group.appendChild(label);
      group.appendChild(select);
      wrap.appendChild(group);

      openModal({
        title: 'ย้ายไฟล์',
        bodyEl: wrap,
        footerButtons: [
          { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
          {
            label: 'ย้ายไฟล์',
            className: 'btn btn-primary',
            onClick: async () => {
              try {
                await apiRequest(`/api/files/${file.id}`, {
                  method: 'PATCH',
                  body: { folderId: select.value ? Number(select.value) : null }
                });
                closeModal();
                showToast('ย้ายไฟล์สำเร็จ', 'success');
                loadCurrentView();
              } catch (err) {
                showToast(err.message, 'error');
              }
            }
          }
        ]
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openExpirationModal(file) {
    const wrap = document.createElement('div');
    const info = document.createElement('p');
    info.className = 'form-hint';
    info.textContent = file.expiresAt
      ? `วันหมดอายุปัจจุบัน: ${formatDateTime(file.expiresAt)}`
      : 'สถานะปัจจุบัน: ไม่หมดอายุ';
    wrap.appendChild(info);

    const group1 = document.createElement('div');
    group1.className = 'form-group';
    const label1 = document.createElement('label');
    label1.className = 'form-label';
    label1.textContent = 'กำหนดอายุของไฟล์';
    const presetSelect = document.createElement('select');
    presetSelect.className = 'select';
    const options = [
      { val: 'none', text: 'ไม่หมดอายุ' },
      { val: '1h', text: '1 ชั่วโมง' },
      { val: '24h', text: '24 ชั่วโมง' },
      { val: '7d', text: '7 วัน' },
      { val: '30d', text: '30 วัน' },
      { val: 'custom', text: 'กำหนดวันและเวลาเอง' }
    ];
    for (const opt of options) {
      const el = document.createElement('option');
      el.value = opt.val;
      el.textContent = opt.text;
      presetSelect.appendChild(el);
    }
    if (file.expiresAt) presetSelect.value = 'custom';
    group1.appendChild(label1);
    group1.appendChild(presetSelect);
    wrap.appendChild(group1);

    const customGroup = document.createElement('div');
    customGroup.className = file.expiresAt ? 'form-group' : 'form-group hidden';
    const label2 = document.createElement('label');
    label2.className = 'form-label';
    label2.textContent = 'วันและเวลาหมดอายุ';
    const dtInput = document.createElement('input');
    dtInput.type = 'datetime-local';
    dtInput.className = 'input';
    dtInput.value = toLocalDateTimeInputValue(file.expiresAt);
    customGroup.appendChild(label2);
    customGroup.appendChild(dtInput);
    wrap.appendChild(customGroup);

    const note = document.createElement('p');
    note.className = 'form-hint';
    note.textContent = 'เมื่อครบกำหนด ไฟล์ต้นฉบับและลิงก์แชร์ทั้งหมดจะถูกลบออกจากระบบโดยอัตโนมัติ';
    wrap.appendChild(note);

    presetSelect.addEventListener('change', () => {
      customGroup.classList.toggle('hidden', presetSelect.value !== 'custom');
    });

    openModal({
      title: `ตั้งวันหมดอายุ — ${file.displayName}`,
      bodyEl: wrap,
      footerButtons: [
        { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
        {
          label: 'บันทึก',
          className: 'btn btn-primary',
          onClick: async () => {
            let expiresAt = null;
            const now = Date.now();
            const val = presetSelect.value;
            if (val === '1h') expiresAt = new Date(now + 3600 * 1000).toISOString();
            else if (val === '24h') expiresAt = new Date(now + 24 * 3600 * 1000).toISOString();
            else if (val === '7d') expiresAt = new Date(now + 7 * 24 * 3600 * 1000).toISOString();
            else if (val === '30d') expiresAt = new Date(now + 30 * 24 * 3600 * 1000).toISOString();
            else if (val === 'custom') {
              if (!dtInput.value) {
                showToast('กรุณาเลือกวันและเวลาหมดอายุ', 'warning');
                return;
              }
              expiresAt = new Date(dtInput.value).toISOString();
            }

            try {
              await apiRequest(`/api/files/${file.id}`, {
                method: 'PATCH',
                body: { expiresAt }
              });
              closeModal();
              showToast('อัปเดตวันหมดอายุไฟล์เรียบร้อยแล้ว', 'success');
              loadCurrentView();
            } catch (err) {
              showToast(err.message, 'error');
            }
          }
        }
      ]
    });
  }

  function openDeleteFileModal(file) {
    const wrap = document.createElement('div');
    const p1 = document.createElement('p');
    p1.textContent = `ต้องการลบไฟล์ "${file.displayName}" (${formatBytes(file.size)}) ใช่หรือไม่?`;
    const p2 = document.createElement('p');
    p2.className = 'form-hint';
    p2.textContent = 'ไฟล์และลิงก์แชร์ทั้งหมดของไฟล์นี้จะถูกลบถาวรและไม่สามารถกู้คืนได้';
    wrap.appendChild(p1);
    wrap.appendChild(p2);

    openModal({
      title: 'ยืนยันการลบไฟล์',
      bodyEl: wrap,
      footerButtons: [
        { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
        {
          label: 'ลบไฟล์ถาวร',
          className: 'btn btn-danger',
          onClick: async () => {
            try {
              await apiRequest(`/api/files/${file.id}`, { method: 'DELETE' });
              closeModal();
              showToast('ลบไฟล์เรียบร้อยแล้ว', 'success');
              loadCurrentView();
              loadStorageInfo();
            } catch (err) {
              showToast(err.message, 'error');
            }
          }
        }
      ]
    });
  }

  // Modal: Preview File
  async function openPreviewModal(file) {
    const wrap = document.createElement('div');
    const stage = document.createElement('div');
    stage.className = 'preview-stage';
    const previewUrl = `/api/files/${file.id}/preview`;
    const downloadUrl = `/api/files/${file.id}/download`;

    if (file.previewKind === 'image') {
      const img = document.createElement('img');
      img.src = previewUrl;
      img.alt = file.displayName;
      stage.appendChild(img);
    } else if (file.previewKind === 'pdf') {
      const iframe = document.createElement('iframe');
      iframe.src = previewUrl;
      iframe.title = file.displayName;
      stage.appendChild(iframe);
    } else if (file.previewKind === 'video') {
      const video = document.createElement('video');
      video.src = previewUrl;
      video.controls = true;
      video.preload = 'metadata';
      stage.appendChild(video);
    } else if (file.previewKind === 'audio') {
      const audio = document.createElement('audio');
      audio.src = previewUrl;
      audio.controls = true;
      audio.preload = 'metadata';
      stage.appendChild(audio);
    } else if (file.previewKind === 'text') {
      const pre = document.createElement('pre');
      pre.className = 'preview-text';
      pre.textContent = 'กำลังโหลดข้อความ...';
      stage.appendChild(pre);

      fetch(previewUrl, { credentials: 'same-origin' })
        .then(async (res) => {
          if (!res.ok) throw new Error('ไม่สามารถโหลดตัวอย่างข้อความได้');
          const text = await res.text();
          const truncated = res.headers.get('X-Preview-Truncated') === 'true';
          pre.textContent = truncated
            ? `${text}\n\n--- แสดงข้อมูลบางส่วน (ไฟล์มีขนาดเกินขีดจำกัดตัวอย่าง) ---`
            : text;
        })
        .catch((err) => {
          pre.textContent = err.message;
        });
    } else {
      const fallback = document.createElement('div');
      fallback.className = 'state-box';
      fallback.appendChild(createFileTypeIcon(file.extension, 'lg'));
      const title = document.createElement('p');
      title.className = 'state-title';
      title.textContent = file.displayName;
      const desc = document.createElement('p');
      desc.className = 'state-desc';
      desc.textContent = `ไม่รองรับการแสดงตัวอย่างไฟล์ประเภทนี้ (${formatBytes(file.size)})`;
      fallback.appendChild(title);
      fallback.appendChild(desc);
      stage.appendChild(fallback);
    }

    wrap.appendChild(stage);

    const meta = document.createElement('div');
    meta.className = 'preview-meta';
    const items = [
      `ขนาด: ${formatBytes(file.size)}`,
      `ประเภท: ${file.extension ? file.extension.toUpperCase() : 'ไฟล์'}`,
      `อัปโหลดเมื่อ: ${formatDateTime(file.createdAt)}`
    ];
    if (file.expiresAt) {
      items.push(`หมดอายุ: ${formatDateTime(file.expiresAt)}`);
    }
    for (const text of items) {
      const span = document.createElement('span');
      span.textContent = text;
      meta.appendChild(span);
    }
    wrap.appendChild(meta);

    openModal({
      title: file.displayName,
      bodyEl: wrap,
      large: true,
      footerButtons: [
        {
          label: 'ดาวน์โหลด',
          className: 'btn btn-primary',
          onClick: () => {
            window.location.href = downloadUrl;
          }
        },
        { label: 'ปิด', className: 'btn', onClick: closeModal }
      ]
    });
  }

  // Modal: Share Management
  async function openShareModal(file) {
    const container = document.createElement('div');
    const loading = document.createElement('p');
    loading.className = 'form-hint';
    loading.textContent = 'กำลังโหลดข้อมูลการแชร์...';
    container.appendChild(loading);

    openModal({
      title: `แชร์ไฟล์ — ${file.displayName}`,
      bodyEl: container,
      footerButtons: [{ label: 'ปิด', className: 'btn', onClick: closeModal }]
    });

    const renderShareBody = async () => {
      try {
        const res = await apiRequest(`/api/shares?fileId=${file.id}`);
        const shares = res.data.shares || [];
        const currentShare = shares[0] || null;
        container.replaceChildren();

        if (currentShare) {
          const card = document.createElement('div');
          card.className = 'share-existing-card';

          const top = document.createElement('div');
          top.className = 'share-existing-top';
          const title = document.createElement('strong');
          title.textContent = 'ลิงก์แชร์ปัจจุบัน';

          const badge = document.createElement('span');
          if (currentShare.status === 'active') {
            badge.className = 'badge badge-success';
            badge.textContent = currentShare.hasPassword ? 'เปิดใช้งาน (มีรหัสผ่าน)' : 'เปิดใช้งาน';
          } else if (currentShare.status === 'expired') {
            badge.className = 'badge badge-error';
            badge.textContent = 'หมดอายุแล้ว';
          } else {
            badge.className = 'badge badge-warning';
            badge.textContent = 'ปิดใช้งานชั่วคราว';
          }
          top.appendChild(title);
          top.appendChild(badge);
          card.appendChild(top);

          const fullUrl = `${window.location.origin}${currentShare.sharePath}`;
          const copyRow = document.createElement('div');
          copyRow.className = 'copy-row';
          const urlInput = document.createElement('input');
          urlInput.type = 'text';
          urlInput.className = 'input';
          urlInput.readOnly = true;
          urlInput.value = fullUrl;
          const copyBtn = document.createElement('button');
          copyBtn.type = 'button';
          copyBtn.className = 'btn btn-primary btn-sm';
          copyBtn.textContent = 'คัดลอกลิงก์';
          copyBtn.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(fullUrl);
              showToast('คัดลอกลิงก์แชร์แล้ว', 'success');
            } catch {
              urlInput.select();
              showToast('กรุณาคัดลอกลิงก์จากช่องข้อความ', 'warning');
            }
          });
          copyRow.appendChild(urlInput);
          copyRow.appendChild(copyBtn);
          card.appendChild(copyRow);

          const meta = document.createElement('p');
          meta.className = 'form-hint mt-6';
          meta.textContent = currentShare.expiresAt
            ? `วันหมดอายุลิงก์: ${formatDateTime(currentShare.expiresAt)}`
            : 'วันหมดอายุลิงก์: ไม่หมดอายุ';
          card.appendChild(meta);

          const actionRow = document.createElement('div');
          actionRow.className = 'share-existing-actions';

          const toggleBtn = document.createElement('button');
          toggleBtn.type = 'button';
          toggleBtn.className = 'btn btn-sm';
          toggleBtn.textContent = currentShare.isActive ? 'ปิดการแชร์ชั่วคราว' : 'เปิดการแชร์';
          toggleBtn.addEventListener('click', async () => {
            try {
              await apiRequest(`/api/shares/${currentShare.id}`, {
                method: 'PATCH',
                body: { isActive: !currentShare.isActive }
              });
              showToast('อัปเดตสถานะการแชร์แล้ว', 'success');
              await renderShareBody();
              loadCurrentView();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });

          const regenBtn = document.createElement('button');
          regenBtn.type = 'button';
          regenBtn.className = 'btn btn-sm';
          regenBtn.textContent = 'สร้างลิงก์ใหม่';
          regenBtn.addEventListener('click', async () => {
            try {
              await apiRequest(`/api/shares/${currentShare.id}`, {
                method: 'PATCH',
                body: { regenerateToken: true }
              });
              showToast('สร้างลิงก์ใหม่แล้ว (ลิงก์เดิมใช้งานไม่ได้แล้ว)', 'success');
              await renderShareBody();
              loadCurrentView();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });

          const revokeBtn = document.createElement('button');
          revokeBtn.type = 'button';
          revokeBtn.className = 'btn btn-sm btn-danger';
          revokeBtn.textContent = 'ยกเลิกลิงก์';
          revokeBtn.addEventListener('click', async () => {
            try {
              await apiRequest(`/api/shares/${currentShare.id}`, { method: 'DELETE' });
              showToast('ยกเลิกลิงก์แชร์เรียบร้อยแล้ว', 'success');
              await renderShareBody();
              loadCurrentView();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });

          actionRow.appendChild(toggleBtn);
          actionRow.appendChild(regenBtn);
          actionRow.appendChild(revokeBtn);
          card.appendChild(actionRow);
          container.appendChild(card);
        }

        // Settings form (Create new or Update password/expiry)
        const form = document.createElement('form');

        const pwGroup = document.createElement('div');
        pwGroup.className = 'form-group';
        const pwLabel = document.createElement('label');
        pwLabel.className = 'form-label';
        pwLabel.textContent = currentShare
          ? 'ตั้ง/เปลี่ยนรหัสผ่านสำหรับลิงก์ (เว้นว่างหากไม่เปลี่ยน)'
          : 'รหัสผ่านสำหรับลิงก์ (ไม่บังคับ)';
        const pwInput = document.createElement('input');
        pwInput.type = 'password';
        pwInput.className = 'input';
        pwInput.placeholder = 'อย่างน้อย 4 ตัวอักษร';
        pwGroup.appendChild(pwLabel);
        pwGroup.appendChild(pwInput);
        form.appendChild(pwGroup);

        let removePwCheckbox = null;
        if (currentShare && currentShare.hasPassword) {
          const rmWrap = document.createElement('div');
          rmWrap.className = 'form-group';
          const rmLabel = document.createElement('label');
          rmLabel.className = 'checkbox-row';
          removePwCheckbox = document.createElement('input');
          removePwCheckbox.type = 'checkbox';
          const rmText = document.createElement('span');
          rmText.textContent = 'ลบรหัสผ่านออกจากลิงก์นี้';
          rmLabel.appendChild(removePwCheckbox);
          rmLabel.appendChild(rmText);
          rmWrap.appendChild(rmLabel);
          form.appendChild(rmWrap);
        }

        const expGroup = document.createElement('div');
        expGroup.className = 'form-group';
        const expLabel = document.createElement('label');
        expLabel.className = 'form-label';
        expLabel.textContent = 'วันหมดอายุของลิงก์แชร์';
        const expSelect = document.createElement('select');
        expSelect.className = 'select';
        const expOptions = [
          { val: 'none', text: 'ไม่มีวันหมดอายุ' },
          { val: '1h', text: '1 ชั่วโมง' },
          { val: '24h', text: '24 ชั่วโมง' },
          { val: '7d', text: '7 วัน' },
          { val: '30d', text: '30 วัน' },
          { val: 'custom', text: 'กำหนดวันและเวลาเอง' }
        ];
        for (const o of expOptions) {
          const opt = document.createElement('option');
          opt.value = o.val;
          opt.textContent = o.text;
          expSelect.appendChild(opt);
        }
        if (currentShare && currentShare.expiresAt) expSelect.value = 'custom';
        expGroup.appendChild(expLabel);
        expGroup.appendChild(expSelect);
        form.appendChild(expGroup);

        const customExpGroup = document.createElement('div');
        customExpGroup.className =
          currentShare && currentShare.expiresAt ? 'form-group' : 'form-group hidden';
        const customExpInput = document.createElement('input');
        customExpInput.type = 'datetime-local';
        customExpInput.className = 'input';
        customExpInput.value =
          currentShare && currentShare.expiresAt
            ? toLocalDateTimeInputValue(currentShare.expiresAt)
            : '';
        customExpGroup.appendChild(customExpInput);
        form.appendChild(customExpGroup);

        expSelect.addEventListener('change', () => {
          customExpGroup.classList.toggle('hidden', expSelect.value !== 'custom');
        });

        const note = document.createElement('p');
        note.className = 'form-hint';
        note.textContent = 'หมายเหตุ: ลิงก์แชร์หมดอายุจะไม่ทำให้ไฟล์ต้นฉบับถูกลบ';
        form.appendChild(note);

        const submitBtn = document.createElement('button');
        submitBtn.type = 'submit';
        submitBtn.className = 'btn btn-primary btn-block';
        submitBtn.textContent = currentShare ? 'บันทึกการตั้งค่าลิงก์' : 'สร้างลิงก์แชร์';
        form.appendChild(submitBtn);

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          let expiresAt = null;
          const now = Date.now();
          if (expSelect.value === '1h') expiresAt = new Date(now + 3600 * 1000).toISOString();
          else if (expSelect.value === '24h') expiresAt = new Date(now + 24 * 3600 * 1000).toISOString();
          else if (expSelect.value === '7d') expiresAt = new Date(now + 7 * 24 * 3600 * 1000).toISOString();
          else if (expSelect.value === '30d') expiresAt = new Date(now + 30 * 24 * 3600 * 1000).toISOString();
          else if (expSelect.value === 'custom') {
            if (!customExpInput.value) {
              showToast('กรุณาเลือกวันและเวลาหมดอายุของลิงก์', 'warning');
              return;
            }
            expiresAt = new Date(customExpInput.value).toISOString();
          }

          try {
            if (currentShare) {
              const body = { expiresAt };
              if (removePwCheckbox && removePwCheckbox.checked) {
                body.password = null;
              } else if (pwInput.value) {
                body.password = pwInput.value;
              }
              await apiRequest(`/api/shares/${currentShare.id}`, {
                method: 'PATCH',
                body
              });
              showToast('อัปเดตการตั้งค่าลิงก์แชร์แล้ว', 'success');
            } else {
              await apiRequest('/api/shares', {
                method: 'POST',
                body: {
                  fileId: file.id,
                  password: pwInput.value || null,
                  expiresAt
                }
              });
              showToast('สร้างลิงก์แชร์สำเร็จ', 'success');
            }
            await renderShareBody();
            loadCurrentView();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });

        container.appendChild(form);
      } catch (err) {
        container.replaceChildren();
        const errDiv = document.createElement('div');
        errDiv.className = 'alert alert-error';
        errDiv.textContent = err.message;
        container.appendChild(errDiv);
      }
    };

    renderShareBody();
  }

  // Notes / Text Clips Module
  function formatNoteStatsText(text) {
    const str = String(text || '');
    const chars = str.length;
    const lines = str ? str.split(/\r?\n/).length : 0;
    return `${chars.toLocaleString('th-TH')} ตัวอักษร • ${lines.toLocaleString('th-TH')} บรรทัด`;
  }

  function computeNotePresetExpiry(presetVal, customVal = '') {
    const now = Date.now();
    if (presetVal === '1h') return new Date(now + 3600 * 1000).toISOString();
    if (presetVal === '24h') return new Date(now + 24 * 3600 * 1000).toISOString();
    if (presetVal === '7d') return new Date(now + 7 * 24 * 3600 * 1000).toISOString();
    if (presetVal === '30d') return new Date(now + 30 * 24 * 3600 * 1000).toISOString();
    if (presetVal === 'custom' && customVal) return new Date(customVal).toISOString();
    return null;
  }

  async function copyPlainText(text, successMsg = 'คัดลอกข้อความแล้ว') {
    try {
      await navigator.clipboard.writeText(String(text || ''));
      showToast(successMsg, 'success');
    } catch {
      showToast('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาเปิดข้อความแล้วกด Ctrl+C', 'warning');
    }
  }

  function downloadNoteAsTxt(note) {
    const safeTitle = String(note.title || 'note').replace(/[/\\:*?"<>|]/g, '_').trim() || 'note';
    const fileName = safeTitle.toLowerCase().endsWith('.txt') ? safeTitle : `${safeTitle}.txt`;
    const blob = new Blob([String(note.content || '')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function setNotesUiState(mode, errorText = '') {
    notesLoadingEl.classList.toggle('hidden', mode !== 'loading');
    notesErrorEl.classList.toggle('hidden', mode !== 'error');
    notesEmptyEl.classList.toggle('hidden', mode !== 'empty');
    notesGridEl.classList.toggle('hidden', mode !== 'grid');
    notesPaginationBarEl.classList.toggle('hidden', mode !== 'grid' || state.notesTotalPages <= 1);
    if (mode === 'error') {
      notesErrorTextEl.textContent = errorText;
    }
  }

  async function loadNotes() {
    setNotesUiState('loading');
    try {
      const params = new URLSearchParams({
        page: String(state.notesPage),
        limit: '30'
      });
      if (state.notesQuery) {
        params.set('q', state.notesQuery);
      }
      const res = await apiRequest(`/api/notes?${params.toString()}`);
      state.notes = res.data.notes || [];
      state.notesTotal = res.meta ? res.meta.total : state.notes.length;
      state.notesTotalPages = res.meta ? res.meta.totalPages : 1;
      renderNotes();
    } catch (err) {
      setNotesUiState('error', err.message || 'ไม่สามารถโหลดรายการข้อความได้');
    }
  }

  function renderNotes() {
    if (notesCountHintEl) {
      notesCountHintEl.textContent =
        state.notesTotal > 0 ? `(${state.notesTotal.toLocaleString('th-TH')} รายการ)` : '';
    }

    if (!state.notes || state.notes.length === 0) {
      if (state.notesQuery) {
        notesEmptyTitleEl.textContent = `ไม่พบข้อความที่ตรงกับ "${state.notesQuery}"`;
        notesEmptyDescEl.textContent = 'ลองค้นหาด้วยคำอื่นจากหัวข้อหรือเนื้อหาข้อความ';
      } else {
        notesEmptyTitleEl.textContent = 'ยังไม่มีข้อความที่เก็บไว้';
        notesEmptyDescEl.textContent = 'พิมพ์หรือวางข้อความในกล่องด้านบน (หรือกด Ctrl+V / Cmd+V ได้ทันที)';
      }
      setNotesUiState('empty');
      return;
    }

    const frag = document.createDocumentFragment();

    for (const note of state.notes) {
      const card = document.createElement('article');
      card.className = note.isPinned ? 'note-card is-pinned' : 'note-card';
      card.setAttribute('tabindex', '0');

      const header = document.createElement('div');
      header.className = 'note-card-header';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'note-card-title-wrap';
      if (note.isPinned) {
        const pinSvg = createSvgIcon('pin', 'icon-sm note-pin-icon');
        titleWrap.appendChild(pinSvg);
      }
      const titleEl = document.createElement('h2');
      titleEl.className = 'note-card-title';
      titleEl.textContent = note.title;
      titleEl.title = note.title;
      titleWrap.appendChild(titleEl);
      header.appendChild(titleWrap);

      const badges = document.createElement('div');
      badges.className = 'note-card-badges';
      if (note.isShared) {
        const sb = document.createElement('span');
        sb.className = 'badge badge-success';
        sb.textContent = note.activeShare && note.activeShare.hasPassword ? 'แชร์ (มีรหัส)' : 'แชร์อยู่';
        badges.appendChild(sb);
      }
      if (note.expiresAt) {
        const eb = document.createElement('span');
        eb.className = 'badge badge-warning';
        eb.textContent = `หมดอายุ ${formatDateTime(note.expiresAt)}`;
        badges.appendChild(eb);
      }
      if (badges.childNodes.length > 0) {
        header.appendChild(badges);
      }
      card.appendChild(header);

      const preview = document.createElement('pre');
      preview.className = 'note-card-preview';
      preview.textContent = note.content;
      card.appendChild(preview);

      const footer = document.createElement('div');
      footer.className = 'note-card-footer';

      const meta = document.createElement('span');
      meta.className = 'note-card-meta tabular-nums';
      meta.textContent = `${note.charCount.toLocaleString('th-TH')} ตัวอักษร • ${note.lineCount.toLocaleString('th-TH')} บรรทัด • ${formatDateTime(note.updatedAt)}`;
      footer.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'note-card-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-sm';
      copyBtn.title = 'คัดลอกข้อความทั้งหมด';
      copyBtn.appendChild(createSvgIcon('copy', 'icon-sm'));
      const copyLabel = document.createElement('span');
      copyLabel.textContent = 'คัดลอก';
      copyBtn.appendChild(copyLabel);
      copyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        copyPlainText(note.content);
      });

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = 'btn btn-ghost btn-icon';
      pinBtn.title = note.isPinned ? 'เลิกปักหมุด' : 'ปักหมุดไว้บนสุด';
      pinBtn.setAttribute('aria-label', note.isPinned ? 'เลิกปักหมุด' : 'ปักหมุด');
      pinBtn.appendChild(createSvgIcon('pin', 'icon-sm'));
      pinBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          await apiRequest(`/api/notes/${note.id}`, {
            method: 'PATCH',
            body: { isPinned: !note.isPinned }
          });
          showToast(note.isPinned ? 'เลิกปักหมุดแล้ว' : 'ปักหมุดไว้ด้านบนแล้ว', 'success');
          loadNotes();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });

      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'btn btn-ghost btn-icon';
      shareBtn.title = 'แชร์ข้อความ';
      shareBtn.setAttribute('aria-label', `แชร์ข้อความ ${note.title}`);
      shareBtn.appendChild(createSvgIcon('share', 'icon-sm'));
      shareBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openNoteShareModal(note);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-icon';
      delBtn.title = 'ลบข้อความ';
      delBtn.setAttribute('aria-label', `ลบข้อความ ${note.title}`);
      delBtn.appendChild(createSvgIcon('trash', 'icon-sm'));
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDeleteNoteModal(note);
      });

      actions.appendChild(copyBtn);
      actions.appendChild(pinBtn);
      actions.appendChild(shareBtn);
      actions.appendChild(delBtn);
      footer.appendChild(actions);
      card.appendChild(footer);

      card.addEventListener('click', () => openNoteEditorModal(note));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openNoteEditorModal(note);
        }
      });

      frag.appendChild(card);
    }

    notesGridEl.replaceChildren(frag);
    notesPaginationInfoEl.textContent = `หน้า ${state.notesPage} จาก ${state.notesTotalPages} (ทั้งหมด ${state.notesTotal.toLocaleString('th-TH')} รายการ)`;
    notesPagePrevBtn.disabled = state.notesPage <= 1;
    notesPageNextBtn.disabled = state.notesPage >= state.notesTotalPages;
    setNotesUiState('grid');
  }

  function openNoteEditorModal(existingNote = null) {
    const isEdit = Boolean(existingNote);
    const form = document.createElement('form');

    const titleGroup = document.createElement('div');
    titleGroup.className = 'form-group';
    const titleLabel = document.createElement('label');
    titleLabel.className = 'form-label';
    titleLabel.textContent = 'หัวข้อ (ไม่บังคับ)';
    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'input';
    titleInput.maxLength = 200;
    titleInput.placeholder = 'เว้นว่างเพื่อดึงจากบรรทัดแรกอัตโนมัติ';
    titleInput.value = isEdit ? existingNote.title : '';
    titleGroup.appendChild(titleLabel);
    titleGroup.appendChild(titleInput);
    form.appendChild(titleGroup);

    const contentGroup = document.createElement('div');
    contentGroup.className = 'form-group';
    const contentLabel = document.createElement('label');
    contentLabel.className = 'form-label';
    contentLabel.textContent = 'เนื้อหาข้อความ';
    const textarea = document.createElement('textarea');
    textarea.className = 'note-editor-textarea';
    textarea.placeholder = 'พิมพ์หรือวางข้อความที่นี่...';
    textarea.value = isEdit ? existingNote.content : '';
    const counter = document.createElement('div');
    counter.className = 'form-hint tabular-nums';
    counter.textContent = formatNoteStatsText(textarea.value);
    textarea.addEventListener('input', () => {
      counter.textContent = formatNoteStatsText(textarea.value);
    });
    contentGroup.appendChild(contentLabel);
    contentGroup.appendChild(textarea);
    contentGroup.appendChild(counter);
    form.appendChild(contentGroup);

    const expGroup = document.createElement('div');
    expGroup.className = 'form-group';
    const expLabel = document.createElement('label');
    expLabel.className = 'form-label';
    expLabel.textContent = 'วันหมดอายุข้อความ';
    const expSelect = document.createElement('select');
    expSelect.className = 'select';
    for (const o of [
      { val: 'none', text: 'ไม่หมดอายุ' },
      { val: '1h', text: '1 ชั่วโมง' },
      { val: '24h', text: '24 ชั่วโมง' },
      { val: '7d', text: '7 วัน' },
      { val: '30d', text: '30 วัน' },
      { val: 'custom', text: 'กำหนดวันและเวลาเอง' }
    ]) {
      const opt = document.createElement('option');
      opt.value = o.val;
      opt.textContent = o.text;
      expSelect.appendChild(opt);
    }
    if (isEdit && existingNote.expiresAt) expSelect.value = 'custom';
    expGroup.appendChild(expLabel);
    expGroup.appendChild(expSelect);
    form.appendChild(expGroup);

    const customExpGroup = document.createElement('div');
    customExpGroup.className = isEdit && existingNote.expiresAt ? 'form-group' : 'form-group hidden';
    const customExpInput = document.createElement('input');
    customExpInput.type = 'datetime-local';
    customExpInput.className = 'input';
    customExpInput.value = isEdit ? toLocalDateTimeInputValue(existingNote.expiresAt) : '';
    customExpGroup.appendChild(customExpInput);
    form.appendChild(customExpGroup);

    expSelect.addEventListener('change', () => {
      customExpGroup.classList.toggle('hidden', expSelect.value !== 'custom');
    });

    const pinWrap = document.createElement('div');
    pinWrap.className = 'form-group';
    const pinLabel = document.createElement('label');
    pinLabel.className = 'checkbox-row';
    const pinCheckbox = document.createElement('input');
    pinCheckbox.type = 'checkbox';
    pinCheckbox.checked = isEdit ? Boolean(existingNote.isPinned) : false;
    const pinText = document.createElement('span');
    pinText.textContent = 'ปักหมุดไว้บนสุด';
    pinLabel.appendChild(pinCheckbox);
    pinLabel.appendChild(pinText);
    pinWrap.appendChild(pinLabel);
    form.appendChild(pinWrap);

    const save = async () => {
      const content = textarea.value;
      if (!content.trim()) {
        showToast('กรุณากรอกหรือวางข้อความก่อนบันทึก', 'warning');
        return;
      }
      if (expSelect.value === 'custom' && !customExpInput.value) {
        showToast('กรุณาเลือกวันและเวลาหมดอายุ', 'warning');
        return;
      }
      const expiresAt = computeNotePresetExpiry(expSelect.value, customExpInput.value);
      try {
        if (isEdit) {
          await apiRequest(`/api/notes/${existingNote.id}`, {
            method: 'PATCH',
            body: {
              title: titleInput.value.trim(),
              content,
              isPinned: pinCheckbox.checked,
              expiresAt
            }
          });
          showToast('บันทึกการแก้ไขข้อความแล้ว', 'success');
        } else {
          await apiRequest('/api/notes', {
            method: 'POST',
            body: {
              title: titleInput.value.trim(),
              content,
              isPinned: pinCheckbox.checked,
              expiresAt
            }
          });
          showToast('บันทึกข้อความใหม่แล้ว', 'success');
        }
        closeModal();
        await loadNotes();
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    textarea.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        save();
      }
    });

    const footerButtons = [];
    if (isEdit) {
      footerButtons.push(
        {
          label: 'คัดลอก',
          className: 'btn',
          onClick: () => copyPlainText(textarea.value)
        },
        {
          label: 'โหลด .txt',
          className: 'btn',
          onClick: () =>
            downloadNoteAsTxt({
              title: titleInput.value.trim() || existingNote.title,
              content: textarea.value
            })
        },
        {
          label: 'แชร์',
          className: 'btn',
          onClick: () => openNoteShareModal(existingNote)
        }
      );
    }
    footerButtons.push(
      { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
      { label: isEdit ? 'บันทึกการแก้ไข' : 'บันทึกข้อความ', className: 'btn btn-primary', onClick: save }
    );

    openModal({
      title: isEdit ? existingNote.title : 'เพิ่มข้อความใหม่',
      bodyEl: form,
      large: true,
      footerButtons
    });
    textarea.focus();
  }

  function openDeleteNoteModal(note) {
    const wrap = document.createElement('div');
    const p1 = document.createElement('p');
    p1.textContent = `ต้องการลบข้อความ "${note.title}" ใช่หรือไม่?`;
    const p2 = document.createElement('p');
    p2.className = 'form-hint';
    p2.textContent = 'ข้อความและลิงก์แชร์ที่เกี่ยวข้องจะถูกลบถาวร';
    wrap.appendChild(p1);
    wrap.appendChild(p2);

    openModal({
      title: 'ยืนยันการลบข้อความ',
      bodyEl: wrap,
      footerButtons: [
        { label: 'ยกเลิก', className: 'btn', onClick: closeModal },
        {
          label: 'ลบข้อความ',
          className: 'btn btn-danger',
          onClick: async () => {
            try {
              await apiRequest(`/api/notes/${note.id}`, { method: 'DELETE' });
              closeModal();
              showToast('ลบข้อความเรียบร้อยแล้ว', 'success');
              loadNotes();
            } catch (err) {
              showToast(err.message, 'error');
            }
          }
        }
      ]
    });
  }

  async function openNoteShareModal(note) {
    const container = document.createElement('div');
    const loading = document.createElement('p');
    loading.className = 'form-hint';
    loading.textContent = 'กำลังโหลดข้อมูลการแชร์...';
    container.appendChild(loading);

    openModal({
      title: `แชร์ข้อความ — ${note.title}`,
      bodyEl: container,
      footerButtons: [{ label: 'ปิด', className: 'btn', onClick: closeModal }]
    });

    const renderNoteShareBody = async () => {
      try {
        const res = await apiRequest(`/api/notes/${note.id}/shares`);
        const shares = res.data.shares || [];
        const currentShare = shares[0] || null;
        container.replaceChildren();

        if (currentShare) {
          const card = document.createElement('div');
          card.className = 'share-existing-card';

          const top = document.createElement('div');
          top.className = 'share-existing-top';
          const title = document.createElement('strong');
          title.textContent = 'ลิงก์แชร์ข้อความปัจจุบัน';

          const badge = document.createElement('span');
          if (currentShare.status === 'active') {
            badge.className = 'badge badge-success';
            badge.textContent = currentShare.hasPassword ? 'เปิดใช้งาน (มีรหัสผ่าน)' : 'เปิดใช้งาน';
          } else if (currentShare.status === 'expired') {
            badge.className = 'badge badge-error';
            badge.textContent = 'หมดอายุแล้ว';
          } else {
            badge.className = 'badge badge-warning';
            badge.textContent = 'ปิดใช้งานชั่วคราว';
          }
          top.appendChild(title);
          top.appendChild(badge);
          card.appendChild(top);

          const fullUrl = `${window.location.origin}${currentShare.sharePath}`;
          const copyRow = document.createElement('div');
          copyRow.className = 'copy-row';
          const urlInput = document.createElement('input');
          urlInput.type = 'text';
          urlInput.className = 'input';
          urlInput.readOnly = true;
          urlInput.value = fullUrl;
          const copyBtn = document.createElement('button');
          copyBtn.type = 'button';
          copyBtn.className = 'btn btn-primary btn-sm';
          copyBtn.textContent = 'คัดลอกลิงก์';
          copyBtn.addEventListener('click', () => copyPlainText(fullUrl, 'คัดลอกลิงก์แชร์แล้ว'));
          copyRow.appendChild(urlInput);
          copyRow.appendChild(copyBtn);
          card.appendChild(copyRow);

          const meta = document.createElement('p');
          meta.className = 'form-hint mt-6';
          meta.textContent = currentShare.expiresAt
            ? `วันหมดอายุลิงก์: ${formatDateTime(currentShare.expiresAt)}`
            : 'วันหมดอายุลิงก์: ไม่หมดอายุ';
          card.appendChild(meta);

          const actionRow = document.createElement('div');
          actionRow.className = 'share-existing-actions';

          const toggleBtn = document.createElement('button');
          toggleBtn.type = 'button';
          toggleBtn.className = 'btn btn-sm';
          toggleBtn.textContent = currentShare.isActive ? 'ปิดการแชร์ชั่วคราว' : 'เปิดการแชร์';
          toggleBtn.addEventListener('click', async () => {
            try {
              await apiRequest(`/api/notes/shares/${currentShare.id}`, {
                method: 'PATCH',
                body: { isActive: !currentShare.isActive }
              });
              showToast('อัปเดตสถานะการแชร์แล้ว', 'success');
              await renderNoteShareBody();
              loadNotes();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });

          const regenBtn = document.createElement('button');
          regenBtn.type = 'button';
          regenBtn.className = 'btn btn-sm';
          regenBtn.textContent = 'สร้างลิงก์ใหม่';
          regenBtn.addEventListener('click', async () => {
            try {
              await apiRequest(`/api/notes/shares/${currentShare.id}`, {
                method: 'PATCH',
                body: { regenerateToken: true }
              });
              showToast('สร้างลิงก์ใหม่แล้ว', 'success');
              await renderNoteShareBody();
              loadNotes();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });

          const revokeBtn = document.createElement('button');
          revokeBtn.type = 'button';
          revokeBtn.className = 'btn btn-sm btn-danger';
          revokeBtn.textContent = 'ยกเลิกลิงก์';
          revokeBtn.addEventListener('click', async () => {
            try {
              await apiRequest(`/api/notes/shares/${currentShare.id}`, { method: 'DELETE' });
              showToast('ยกเลิกลิงก์แชร์แล้ว', 'success');
              await renderNoteShareBody();
              loadNotes();
            } catch (err) {
              showToast(err.message, 'error');
            }
          });

          actionRow.appendChild(toggleBtn);
          actionRow.appendChild(regenBtn);
          actionRow.appendChild(revokeBtn);
          card.appendChild(actionRow);
          container.appendChild(card);
        }

        const form = document.createElement('form');
        const pwGroup = document.createElement('div');
        pwGroup.className = 'form-group';
        const pwLabel = document.createElement('label');
        pwLabel.className = 'form-label';
        pwLabel.textContent = currentShare
          ? 'ตั้ง/เปลี่ยนรหัสผ่านสำหรับลิงก์ (เว้นว่างหากไม่เปลี่ยน)'
          : 'รหัสผ่านสำหรับลิงก์ (ไม่บังคับ)';
        const pwInput = document.createElement('input');
        pwInput.type = 'password';
        pwInput.className = 'input';
        pwInput.placeholder = 'อย่างน้อย 4 ตัวอักษร';
        pwGroup.appendChild(pwLabel);
        pwGroup.appendChild(pwInput);
        form.appendChild(pwGroup);

        let removePwCheckbox = null;
        if (currentShare && currentShare.hasPassword) {
          const rmWrap = document.createElement('div');
          rmWrap.className = 'form-group';
          const rmLabel = document.createElement('label');
          rmLabel.className = 'checkbox-row';
          removePwCheckbox = document.createElement('input');
          removePwCheckbox.type = 'checkbox';
          const rmText = document.createElement('span');
          rmText.textContent = 'ลบรหัสผ่านออกจากลิงก์นี้';
          rmLabel.appendChild(removePwCheckbox);
          rmLabel.appendChild(rmText);
          rmWrap.appendChild(rmLabel);
          form.appendChild(rmWrap);
        }

        const expGroup = document.createElement('div');
        expGroup.className = 'form-group';
        const expLabel = document.createElement('label');
        expLabel.className = 'form-label';
        expLabel.textContent = 'วันหมดอายุของลิงก์แชร์';
        const expSelect = document.createElement('select');
        expSelect.className = 'select';
        for (const o of [
          { val: 'none', text: 'ไม่มีวันหมดอายุ' },
          { val: '1h', text: '1 ชั่วโมง' },
          { val: '24h', text: '24 ชั่วโมง' },
          { val: '7d', text: '7 วัน' },
          { val: '30d', text: '30 วัน' },
          { val: 'custom', text: 'กำหนดวันและเวลาเอง' }
        ]) {
          const opt = document.createElement('option');
          opt.value = o.val;
          opt.textContent = o.text;
          expSelect.appendChild(opt);
        }
        if (currentShare && currentShare.expiresAt) expSelect.value = 'custom';
        expGroup.appendChild(expLabel);
        expGroup.appendChild(expSelect);
        form.appendChild(expGroup);

        const customExpGroup = document.createElement('div');
        customExpGroup.className =
          currentShare && currentShare.expiresAt ? 'form-group' : 'form-group hidden';
        const customExpInput = document.createElement('input');
        customExpInput.type = 'datetime-local';
        customExpInput.className = 'input';
        customExpInput.value =
          currentShare && currentShare.expiresAt ? toLocalDateTimeInputValue(currentShare.expiresAt) : '';
        customExpGroup.appendChild(customExpInput);
        form.appendChild(customExpGroup);

        expSelect.addEventListener('change', () => {
          customExpGroup.classList.toggle('hidden', expSelect.value !== 'custom');
        });

        const submitBtn = document.createElement('button');
        submitBtn.type = 'submit';
        submitBtn.className = 'btn btn-primary btn-block';
        submitBtn.textContent = currentShare ? 'บันทึกการตั้งค่าลิงก์' : 'สร้างลิงก์แชร์ข้อความ';
        form.appendChild(submitBtn);

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (expSelect.value === 'custom' && !customExpInput.value) {
            showToast('กรุณาเลือกวันและเวลาหมดอายุของลิงก์', 'warning');
            return;
          }
          const expiresAt = computeNotePresetExpiry(expSelect.value, customExpInput.value);
          try {
            if (currentShare) {
              const body = { expiresAt };
              if (removePwCheckbox && removePwCheckbox.checked) body.password = null;
              else if (pwInput.value) body.password = pwInput.value;
              await apiRequest(`/api/notes/shares/${currentShare.id}`, { method: 'PATCH', body });
              showToast('อัปเดตลิงก์แชร์แล้ว', 'success');
            } else {
              await apiRequest(`/api/notes/${note.id}/shares`, {
                method: 'POST',
                body: { password: pwInput.value || null, expiresAt }
              });
              showToast('สร้างลิงก์แชร์ข้อความสำเร็จ', 'success');
            }
            await renderNoteShareBody();
            loadNotes();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });

        container.appendChild(form);
      } catch (err) {
        container.replaceChildren();
        const errDiv = document.createElement('div');
        errDiv.className = 'alert alert-error';
        errDiv.textContent = err.message;
        container.appendChild(errDiv);
      }
    };

    renderNoteShareBody();
  }

  // Quick Note Composer & Global Paste on /notes
  if (newNoteModalBtn) {
    newNoteModalBtn.addEventListener('click', () => openNoteEditorModal(null));
  }

  if (noteQuickContentInput && noteQuickCounterEl) {
    noteQuickContentInput.addEventListener('input', () => {
      noteQuickCounterEl.textContent = formatNoteStatsText(noteQuickContentInput.value);
    });
    noteQuickContentInput.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        noteQuickForm.requestSubmit();
      }
    });
  }

  if (noteQuickForm) {
    noteQuickForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = noteQuickContentInput.value;
      if (!content.trim()) {
        showToast('กรุณากรอกหรือวางข้อความก่อนบันทึก', 'warning');
        noteQuickContentInput.focus();
        return;
      }

      noteQuickSubmitBtn.disabled = true;
      noteQuickSubmitBtn.textContent = 'กำลังบันทึก...';
      try {
        await apiRequest('/api/notes', {
          method: 'POST',
          body: {
            title: noteQuickTitleInput.value.trim(),
            content,
            expiresAt: computeNotePresetExpiry(noteQuickExpirySelect.value)
          }
        });
        noteQuickTitleInput.value = '';
        noteQuickContentInput.value = '';
        noteQuickExpirySelect.value = 'none';
        noteQuickCounterEl.textContent = formatNoteStatsText('');
        showToast('บันทึกข้อความแล้ว', 'success');
        state.notesPage = 1;
        await loadNotes();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        noteQuickSubmitBtn.disabled = false;
        noteQuickSubmitBtn.textContent = 'บันทึกข้อความ';
      }
    });
  }

  if (notesRetryBtn) {
    notesRetryBtn.addEventListener('click', () => loadNotes());
  }

  if (notesPagePrevBtn) {
    notesPagePrevBtn.addEventListener('click', () => {
      if (state.notesPage > 1) {
        state.notesPage -= 1;
        loadNotes();
      }
    });
  }

  if (notesPageNextBtn) {
    notesPageNextBtn.addEventListener('click', () => {
      if (state.notesPage < state.notesTotalPages) {
        state.notesPage += 1;
        loadNotes();
      }
    });
  }

  // Instant Ctrl+V / Cmd+V paste anywhere on /notes page
  document.addEventListener('paste', (e) => {
    if (state.view !== 'notes') return;
    if (!modalBackdropEl.classList.contains('hidden')) return;
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.isContentEditable)
    ) {
      return;
    }
    const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    if (!text || !text.trim()) return;

    e.preventDefault();
    noteQuickContentInput.value = text;
    noteQuickCounterEl.textContent = formatNoteStatsText(text);
    noteQuickContentInput.focus();
    noteQuickForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    showToast('วางข้อความลงกล่องแล้ว กดบันทึกหรือ Ctrl+Enter ได้เลย', 'default');
  });

  // Bootstrap
  async function init() {
    try {
      await fetchCsrfToken();
      const cfgRes = await apiRequest('/api/system/config');
      if (cfgRes.data && cfgRes.data.limits) {
        uploadManager.setLimits(cfgRes.data.limits);
      }
      await Promise.all([applyLocationRoute(), loadStorageInfo()]);
    } catch (err) {
      showToast(err.message || 'ไม่สามารถเริ่มต้นระบบได้', 'error');
    }
  }

  init();
})();
