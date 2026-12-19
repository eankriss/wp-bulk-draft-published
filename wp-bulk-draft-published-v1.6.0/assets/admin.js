(function () {
    'use strict';

    function byId(id) {
        return document.getElementById(id);
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function initManualSelection() {
        var bulkForm = byId('wbdp-bulk-form');
        var filterForm = byId('wbdp-manual-filter-form');

        if (!bulkForm || !filterForm) return;

        var postType = byId('wbdp-post-type');
        var statusFilter = byId('wbdp-status-filter');
        var search = byId('wbdp-search');
        var perPage = byId('wbdp-per-page');
        var filterButton = byId('wbdp-manual-filter-button');

        var body = byId('wbdp-manual-body');
        var selectAll = byId('wbdp-select-all');
        var submitButton = byId('wbdp-status-selected');
        var selectedCount = byId('wbdp-selected-count');
        var targetStatusInput = byId('wbdp-manual-target-status');
        var notice = byId('wbdp-manual-ajax-notice');
        var total = byId('wbdp-manual-total');
        var pagination = byId('wbdp-manual-pagination');
        var paginationLinks = byId('wbdp-manual-pagination-links');

        var formPostType = byId('wbdp-manual-form-post-type');
        var formStatus = byId('wbdp-manual-form-status');
        var formSearch = byId('wbdp-manual-form-search');
        var formPerPage = byId('wbdp-manual-form-per-page');
        var formPaged = byId('wbdp-manual-form-paged');

        var currentPage = parseInt(formPaged ? formPaged.value : '1', 10) || 1;
        var searchTimer = null;
        var requestSerial = 0;

        function checkboxes() {
            return Array.prototype.slice.call(bulkForm.querySelectorAll('.wbdp-post-checkbox'));
        }

        function refreshState() {
            var checks = checkboxes();
            var checked = checks.filter(function (checkbox) { return checkbox.checked; }).length;

            if (submitButton) submitButton.disabled = checked === 0;
            if (selectedCount) selectedCount.textContent = checked + ' selected';

            if (selectAll) {
                selectAll.checked = checks.length > 0 && checked === checks.length;
                selectAll.indeterminate = checked > 0 && checked < checks.length;
            }
        }

        function bindCheckboxes() {
            checkboxes().forEach(function (checkbox) {
                if (checkbox.dataset.wbdpBound) return;
                checkbox.dataset.wbdpBound = '1';
                checkbox.addEventListener('change', refreshState);
            });
        }

        function showNotice(message, type) {
            if (!notice) return;
            notice.hidden = false;
            notice.className = 'wbdp-ajax-notice wbdp-ajax-notice-' + (type || 'success');
            notice.textContent = message;
        }

        function hideNotice() {
            if (notice) notice.hidden = true;
        }

        function syncBulkForm(sourceStatus, targetStatus, page) {
            if (formPostType) formPostType.value = postType.value;
            if (formStatus) formStatus.value = sourceStatus;
            if (formSearch) formSearch.value = search.value || '';
            if (formPerPage) formPerPage.value = perPage.value;
            if (formPaged) formPaged.value = String(page || 1);
            if (targetStatusInput) targetStatusInput.value = targetStatus;

            if (submitButton) {
                submitButton.textContent = targetStatus === 'publish'
                    ? 'Publish Selected'
                    : 'Move Selected to Draft';
            }
        }

        function updateUrl(page) {
            if (!window.history || !window.URL) return;

            var url = new URL(window.location.href);
            url.searchParams.set('tab', 'manual');
            url.searchParams.set('post_type_filter', postType.value);
            url.searchParams.set('status_filter', statusFilter.value);
            url.searchParams.set('per_page', perPage.value);
            url.searchParams.set('paged', String(page || 1));

            if ((search.value || '').trim()) {
                url.searchParams.set('s', search.value.trim());
            } else {
                url.searchParams.delete('s');
            }

            window.history.replaceState({}, '', url.toString());
        }

        function renderItems(items) {
            var html = '';

            items.forEach(function (item) {
                var title = escapeHtml(item.title || '(no title)');
                var titleHtml = item.edit_link
                    ? '<a href="' + escapeHtml(item.edit_link) + '">' + title + '</a>'
                    : title;

                html += '<tr data-post-id="' + escapeHtml(item.id) + '">';
                html += '<th scope="row" class="check-column">';
                html += '<input class="wbdp-post-checkbox" type="checkbox" name="post_ids[]" value="' + escapeHtml(item.id) + '">';
                html += '</th>';
                html += '<td><strong>' + titleHtml + '</strong></td>';
                html += '<td class="wbdp-col-author">' + escapeHtml(item.author || '') + '</td>';
                html += '<td class="wbdp-col-date">' + escapeHtml(item.date || '') + '</td>';
                html += '<td class="wbdp-col-id">' + escapeHtml(item.id) + '</td>';
                html += '</tr>';
            });

            body.innerHTML = html || '<tr><td colspan="5">No items found for this status/filter.</td></tr>';
            bindCheckboxes();
            refreshState();
        }

        function renderPagination(current, totalPages) {
            if (!pagination || !paginationLinks) return;

            if (totalPages <= 1) {
                pagination.hidden = true;
                paginationLinks.innerHTML = '';
                return;
            }

            pagination.hidden = false;

            var html = '<span class="pagination-links">';
            html += '<button type="button" class="button wbdp-manual-page" data-page="' + (current - 1) + '"' + (current <= 1 ? ' disabled' : '') + '>&lsaquo;</button> ';
            html += '<span class="paging-input">Page <strong>' + current + '</strong> of <strong>' + totalPages + '</strong></span> ';
            html += '<button type="button" class="button wbdp-manual-page" data-page="' + (current + 1) + '"' + (current >= totalPages ? ' disabled' : '') + '>&rsaquo;</button>';
            html += '</span>';

            paginationLinks.innerHTML = html;
        }

        function setLoading(isLoading) {
            if (filterButton) {
                filterButton.disabled = isLoading;
                filterButton.textContent = isLoading ? 'Searching…' : 'Filter';
            }
        }

        function loadResults(page, options) {
            options = options || {};

            if (typeof WBDP_MANUAL === 'undefined' || !window.fetch) {
                filterForm.submit();
                return Promise.resolve();
            }

            page = Math.max(1, parseInt(page || '1', 10) || 1);
            currentPage = page;
            requestSerial += 1;
            var serial = requestSerial;

            var data = new FormData();
            data.append('action', 'wbdp_manual_search');
            data.append('nonce', WBDP_MANUAL.nonce);
            data.append('post_type', postType.value);
            data.append('status', statusFilter.value);
            data.append('search', search.value || '');
            data.append('per_page', perPage.value);
            data.append('paged', String(page));

            setLoading(true);
            if (!options.keepNotice) hideNotice();

            return fetch(WBDP_MANUAL.ajaxUrl, {
                method: 'POST',
                credentials: 'same-origin',
                body: data
            })
            .then(function (response) {
                return response.json();
            })
            .then(function (json) {
                if (serial !== requestSerial) return;

                if (!json.success) {
                    throw new Error(json.data && json.data.message ? json.data.message : 'Manual search failed.');
                }

                var result = json.data;
                currentPage = parseInt(result.current_page || '1', 10) || 1;

                renderItems(result.items || []);
                renderPagination(currentPage, parseInt(result.total_pages || '0', 10) || 0);
                syncBulkForm(result.source_status, result.target_status, currentPage);

                if (total) {
                    total.setAttribute('data-total', String(result.total || 0));
                    total.setAttribute('data-status', result.source_status);
                    total.textContent = (result.total || 0) + ' ' +
                        (result.source_status === 'draft' ? 'draft ' : 'published ') +
                        String(result.post_type_label || 'items').toLowerCase() + ' found';
                }

                updateUrl(currentPage);
            })
            .catch(function (error) {
                if (serial !== requestSerial) return;
                showNotice(error.message || String(error), 'error');
            })
            .finally(function () {
                if (serial === requestSerial) setLoading(false);
            });
        }

        if (selectAll) {
            selectAll.addEventListener('change', function () {
                checkboxes().forEach(function (checkbox) {
                    checkbox.checked = selectAll.checked;
                });
                refreshState();
            });
        }

        bindCheckboxes();

        filterForm.addEventListener('submit', function (event) {
            if (typeof WBDP_MANUAL === 'undefined' || !window.fetch) return;
            event.preventDefault();
            loadResults(1);
        });

        [postType, statusFilter, perPage].forEach(function (control) {
            if (!control) return;
            control.addEventListener('change', function () {
                loadResults(1);
            });
        });

        if (search) {
            search.addEventListener('input', function () {
                if (typeof WBDP_MANUAL === 'undefined' || !window.fetch) return;
                window.clearTimeout(searchTimer);
                searchTimer = window.setTimeout(function () {
                    loadResults(1);
                }, 350);
            });
        }

        if (paginationLinks) {
            paginationLinks.addEventListener('click', function (event) {
                var button = event.target.closest('.wbdp-manual-page');
                if (button) {
                    if (button.disabled) return;
                    event.preventDefault();
                    loadResults(parseInt(button.getAttribute('data-page') || '1', 10) || 1);
                    return;
                }

                var link = event.target.closest('a.page-numbers');
                if (!link || typeof WBDP_MANUAL === 'undefined' || !window.fetch) return;

                event.preventDefault();
                try {
                    var linkUrl = new URL(link.href, window.location.href);
                    loadResults(parseInt(linkUrl.searchParams.get('paged') || '1', 10) || 1);
                } catch (error) {
                    loadResults(1);
                }
            });
        }

        bulkForm.addEventListener('submit', function (event) {
            var checkedBoxes = checkboxes().filter(function (checkbox) { return checkbox.checked; });
            var checked = checkedBoxes.length;
            var targetStatus = targetStatusInput ? targetStatusInput.value : 'draft';
            var isPublish = targetStatus === 'publish';
            var actionLabel = isPublish ? 'Publish' : 'Move to Draft';

            if (!checked) {
                event.preventDefault();
                return;
            }

            if (!window.confirm(actionLabel + ' ' + checked + ' selected item' + (checked === 1 ? '' : 's') + '?')) {
                event.preventDefault();
                return;
            }

            if (typeof WBDP_MANUAL === 'undefined' || !window.fetch) {
                return;
            }

            event.preventDefault();

            var data = new FormData();
            data.append('action', 'wbdp_manual_bulk_status');
            data.append('nonce', WBDP_MANUAL.nonce);
            data.append('target_status', targetStatus);
            checkedBoxes.forEach(function (checkbox) {
                data.append('post_ids[]', checkbox.value);
            });

            var originalText = submitButton ? submitButton.textContent : '';
            if (submitButton) {
                submitButton.disabled = true;
                submitButton.textContent = isPublish ? 'Publishing…' : 'Moving to Draft…';
            }
            hideNotice();

            fetch(WBDP_MANUAL.ajaxUrl, {
                method: 'POST',
                credentials: 'same-origin',
                body: data
            })
            .then(function (response) {
                return response.json();
            })
            .then(function (json) {
                if (!json.success) {
                    throw new Error(json.data && json.data.message ? json.data.message : 'Bulk status update failed.');
                }

                return loadResults(currentPage, { keepNotice: true }).then(function () {
                    showNotice(
                        json.data.message || 'Status updated.',
                        json.data.failed > 0 || json.data.skipped > 0 ? 'warning' : 'success'
                    );
                });
            })
            .catch(function (error) {
                showNotice(error.message || String(error), 'error');
            })
            .finally(function () {
                if (submitButton) submitButton.textContent = originalText;
                refreshState();
            });
        });

        refreshState();
    }

    function initFileImport() {
        var previewButton = byId('wbdp-preview-import');
        var fileInput = byId('wbdp-import-file');

        if (!previewButton || !fileInput || typeof WBDP_IMPORT === 'undefined') {
            return;
        }

        var postType = byId('wbdp-import-post-type');
        var targetStatus = byId('wbdp-import-target-status');
        var matchMethod = byId('wbdp-import-match');
        var statusFilter = byId('wbdp-import-status-filter');
        var loading = byId('wbdp-import-loading');
        var results = byId('wbdp-import-results');
        var body = byId('wbdp-import-body');
        var selectReady = byId('wbdp-import-select-ready');
        var clearSelection = byId('wbdp-import-clear');
        var checkAll = byId('wbdp-import-check-all');
        var submit = byId('wbdp-import-draft-selected');
        var selectedCount = byId('wbdp-import-selected-count');
        var search = byId('wbdp-import-search');
        var form = byId('wbdp-import-draft-form');
        var formPostType = byId('wbdp-import-form-post-type');
        var formTargetStatus = byId('wbdp-import-form-target-status');
        var skippedLabel = byId('wbdp-stat-skipped-label');
        var actionLabel = byId('wbdp-import-action-label');
        var actionHelp = byId('wbdp-import-action-help');

        var rows = [];

        function isPublishAction() {
            return targetStatus && targetStatus.value === 'publish';
        }

        function updateDirectionUi() {
            var publish = isPublishAction();

            if (formTargetStatus) formTargetStatus.value = publish ? 'publish' : 'draft';
            if (actionLabel) actionLabel.textContent = publish ? 'Publish Selected Matches' : 'Move Selected Matches to Draft';
            if (actionHelp) actionHelp.textContent = publish
                ? 'Only currently Draft items will be published.'
                : 'Only currently Published items will be moved to Draft.';
            if (skippedLabel) skippedLabel.textContent = publish ? 'Already not Draft' : 'Already not Published';
        }

        function resultLabel(row) {
            if (row.result === 'ready') {
                return '<span class="wbdp-status wbdp-status-ready">' + escapeHtml(row.result_label || (isPublishAction() ? 'READY TO PUBLISH' : 'READY TO DRAFT')) + '</span>';
            }
            if (row.result === 'wrong_status') {
                return '<span class="wbdp-status wbdp-status-skip">' + escapeHtml(row.result_label || 'WRONG STATUS') + '</span>';
            }
            if (row.result === 'wrong_cpt') return '<span class="wbdp-status wbdp-status-error">WRONG CPT</span>';
            if (row.result === 'ambiguous') return '<span class="wbdp-status wbdp-status-error">AMBIGUOUS</span>';
            return '<span class="wbdp-status wbdp-status-error">NOT FOUND</span>';
        }

        function visibleRows() {
            var query = (search.value || '').trim().toLowerCase();
            if (!query) return rows;

            return rows.filter(function (row) {
                return [
                    row.file_id,
                    row.file_title,
                    row.file_slug,
                    row.file_cpt,
                    row.post_id,
                    row.post_title,
                    row.post_slug,
                    row.post_status,
                    row.match_method,
                    row.result,
                    row.result_label
                ].join(' ').toLowerCase().indexOf(query) !== -1;
            });
        }

        function refreshSelectionState() {
            var checks = Array.prototype.slice.call(body.querySelectorAll('.wbdp-import-checkbox'));
            var checked = checks.filter(function (cb) { return cb.checked; }).length;
            var ready = checks.filter(function (cb) { return !cb.disabled; });
            var readyChecked = ready.filter(function (cb) { return cb.checked; }).length;

            submit.disabled = checked === 0;
            selectedCount.textContent = checked + ' selected';

            checkAll.checked = ready.length > 0 && readyChecked === ready.length;
            checkAll.indeterminate = readyChecked > 0 && readyChecked < ready.length;
        }

        function renderRows() {
            var data = visibleRows();
            var html = '';

            data.forEach(function (row) {
                var wpItem = row.post_id
                    ? '<strong>#' + escapeHtml(row.post_id) + ' ' + escapeHtml(row.post_title || '(no title)') + '</strong>' +
                      (row.edit_link ? '<br><a href="' + escapeHtml(row.edit_link) + '" target="_blank" rel="noopener">Edit ↗</a>' : '')
                    : '—';

                html += '<tr>';
                html += '<th scope="row" class="check-column">';
                html += row.actionable
                    ? '<input class="wbdp-import-checkbox" type="checkbox" name="post_ids[]" value="' + escapeHtml(row.post_id) + '" checked>'
                    : '<input type="checkbox" disabled>';
                html += '</th>';
                html += '<td>' + resultLabel(row) + '</td>';
                html += '<td>' + escapeHtml(row.row) + '</td>';
                html += '<td>' + escapeHtml(row.file_id || '—') + '</td>';
                html += '<td><strong>' + escapeHtml(row.file_title || '—') + '</strong></td>';
                html += '<td>' + escapeHtml(row.file_slug || '—') + '</td>';
                html += '<td>' + wpItem + '</td>';
                html += '<td>' + escapeHtml(row.post_status || '—') + '</td>';
                html += '<td>' + escapeHtml(row.match_method || '—') + '</td>';
                html += '</tr>';
            });

            body.innerHTML = html || '<tr><td colspan="9">No preview rows match the current search.</td></tr>';

            Array.prototype.slice.call(body.querySelectorAll('.wbdp-import-checkbox')).forEach(function (cb) {
                cb.addEventListener('change', refreshSelectionState);
            });

            refreshSelectionState();
        }

        function clearPreviewForDirectionChange() {
            rows = [];
            results.hidden = true;
            byId('wbdp-stat-file').textContent = '0';
            byId('wbdp-stat-ready').textContent = '0';
            byId('wbdp-stat-skipped').textContent = '0';
            byId('wbdp-stat-missing').textContent = '0';
            updateDirectionUi();
        }

        function setLoading(isLoading) {
            loading.hidden = !isLoading;
            previewButton.disabled = isLoading;
        }

        previewButton.addEventListener('click', function () {
            var file = fileInput.files && fileInput.files[0];

            if (!file) {
                window.alert('Choose a CSV or XLSX file first.');
                return;
            }

            var data = new FormData();
            data.append('action', 'wbdp_import_preview');
            data.append('nonce', WBDP_IMPORT.nonce);
            data.append('post_type', postType.value);
            data.append('target_status', targetStatus.value);
            data.append('match_method', matchMethod.value);
            data.append('status_filter', statusFilter.value);
            data.append('file', file);

            setLoading(true);
            results.hidden = true;

            fetch(WBDP_IMPORT.ajaxUrl, {
                method: 'POST',
                credentials: 'same-origin',
                body: data
            })
            .then(function (response) {
                return response.json();
            })
            .then(function (json) {
                if (!json.success) {
                    throw new Error(json.data && json.data.message ? json.data.message : 'Import preview failed.');
                }

                rows = json.data.rows || [];

                byId('wbdp-stat-file').textContent = json.data.stats.file_rows || 0;
                byId('wbdp-stat-ready').textContent = json.data.stats.ready || 0;
                byId('wbdp-stat-skipped').textContent = json.data.stats.skipped || 0;
                byId('wbdp-stat-missing').textContent = json.data.stats.missing || 0;

                formPostType.value = postType.value;
                formTargetStatus.value = json.data.target_status || targetStatus.value;
                search.value = '';
                results.hidden = false;
                updateDirectionUi();
                renderRows();
            })
            .catch(function (error) {
                window.alert(error.message || String(error));
            })
            .finally(function () {
                setLoading(false);
            });
        });

        if (targetStatus) {
            targetStatus.addEventListener('change', clearPreviewForDirectionChange);
        }

        selectReady.addEventListener('click', function () {
            Array.prototype.slice.call(body.querySelectorAll('.wbdp-import-checkbox')).forEach(function (cb) {
                if (!cb.disabled) cb.checked = true;
            });
            refreshSelectionState();
        });

        clearSelection.addEventListener('click', function () {
            Array.prototype.slice.call(body.querySelectorAll('.wbdp-import-checkbox')).forEach(function (cb) {
                cb.checked = false;
            });
            refreshSelectionState();
        });

        checkAll.addEventListener('change', function () {
            Array.prototype.slice.call(body.querySelectorAll('.wbdp-import-checkbox')).forEach(function (cb) {
                if (!cb.disabled) cb.checked = checkAll.checked;
            });
            refreshSelectionState();
        });

        search.addEventListener('input', renderRows);

        form.addEventListener('submit', function (event) {
            var checked = body.querySelectorAll('.wbdp-import-checkbox:checked').length;
            var publish = formTargetStatus.value === 'publish';

            if (!checked) {
                event.preventDefault();
                return;
            }

            var message = publish
                ? 'Publish ' + checked + ' matched Draft item' + (checked === 1 ? '' : 's') + '?'
                : 'Move ' + checked + ' matched Published item' + (checked === 1 ? '' : 's') + ' to Draft?';

            if (!window.confirm(message)) {
                event.preventDefault();
            }
        });

        updateDirectionUi();
    }

    function init() {
        initManualSelection();
        initFileImport();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
}());

(function(){
    'use strict';
    function initTabs(){
        var nav=document.querySelector('.wbdp-tabs');
        if(!nav) return;
        var buttons=[].slice.call(nav.querySelectorAll('[data-wbdp-tab]'));
        var panels=[].slice.call(document.querySelectorAll('[data-wbdp-panel]'));
        var active=nav.getAttribute('data-active-tab') || 'file';
        var params=new URLSearchParams(window.location.search);
        if(params.get('tab')==='manual'||params.get('tab')==='file') active=params.get('tab');
        function show(tab){
            active=tab;
            buttons.forEach(function(b){b.classList.toggle('nav-tab-active',b.getAttribute('data-wbdp-tab')===tab);});
            panels.forEach(function(p){p.hidden=p.getAttribute('data-wbdp-panel')!==tab;});
            var clearReturn=document.getElementById('wbdp-return-tab');
            if(clearReturn) clearReturn.value=tab;
            var u=new URL(window.location.href);u.searchParams.set('tab',tab);window.history.replaceState({},'',u.toString());
        }
        buttons.forEach(function(b){b.addEventListener('click',function(){show(b.getAttribute('data-wbdp-tab'));});});
        show(active);
    }
    if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',initTabs); else initTabs();
})();
