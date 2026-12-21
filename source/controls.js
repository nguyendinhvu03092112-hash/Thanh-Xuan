// TXK V2 — Optical Control System (Zero Generic Control Leakage)
// Progressively upgrades all native <select> elements (static and dynamically injected)
// into accessible Editorial Optical Glass combobox/listbox controls while keeping the
// underlying <select> value, options, disabled/hidden state, and change events 100% synced.

(function initTXKOpticalControls() {
    let activeCombo = null;
    let idSeed = 0;

    function closeActiveCombo(restoreFocus = false) {
        if (!activeCombo) return;
        const { wrapper, trigger, popover, cleanupPosition } = activeCombo;
        activeCombo = null;
        wrapper.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
        trigger.removeAttribute('aria-activedescendant');
        popover.hidden = true;
        popover.classList.remove('is-flipped');
        cleanupPosition?.();
        if (restoreFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
    }

    function positionPopover(wrapper, trigger, popover) {
        const rect = trigger.getBoundingClientRect();
        const viewH = window.innerHeight || document.documentElement.clientHeight;
        const viewW = window.innerWidth || document.documentElement.clientWidth;
        const spaceBelow = viewH - rect.bottom - 14;
        const spaceAbove = rect.top - 14;
        const flip = spaceBelow < 220 && spaceAbove > spaceBelow;
        popover.classList.toggle('is-flipped', flip);
        const maxH = Math.max(150, Math.min(320, (flip ? spaceAbove : spaceBelow) - 10));
        popover.style.maxHeight = `${maxH}px`;
        const minW = Math.max(rect.width, 196);
        popover.style.minWidth = `${Math.min(minW, viewW - 24)}px`;
        if (rect.left + minW > viewW - 12) {
            popover.style.left = 'auto';
            popover.style.right = '0';
        } else {
            popover.style.left = '0';
            popover.style.right = 'auto';
        }
    }

    function accessibleNameFor(select) {
        if (select.getAttribute('aria-label')) return select.getAttribute('aria-label');
        if (select.id) {
            const explicit = document.querySelector(`label[for="${CSS.escape(select.id)}"]`);
            if (explicit) {
                const clone = explicit.cloneNode(true);
                clone.querySelectorAll('select, .txk-select').forEach(n => n.remove());
                const txt = clone.textContent.replace(/\s+/g, ' ').trim();
                if (txt) return txt;
            }
        }
        const parentLabel = select.closest('label');
        if (parentLabel) {
            const clone = parentLabel.cloneNode(true);
            clone.querySelectorAll('select, .txk-select').forEach(n => n.remove());
            const txt = clone.textContent.replace(/\s+/g, ' ').trim();
            if (txt) return txt;
        }
        return 'Chọn tùy chọn';
    }

    function syncComboFromSelect(record) {
        const { select, wrapper, trigger, labelNode, list } = record;
        const isHidden = select.hidden || select.classList.contains('hidden');
        wrapper.hidden = isHidden;
        trigger.disabled = select.disabled;
        wrapper.classList.toggle('is-disabled', select.disabled);

        const options = [...select.options];
        const selected = options[select.selectedIndex] || options[0];
        labelNode.textContent = selected ? selected.textContent : '—';
        trigger.setAttribute('aria-label', `${accessibleNameFor(select)}: ${labelNode.textContent}`);

        if (activeCombo?.wrapper === wrapper && (select.disabled || isHidden)) closeActiveCombo(false);
        if (activeCombo?.wrapper === wrapper) {
            buildOptionNodes(record);
            highlightOption(record, list.querySelector('[aria-selected="true"]:not(:disabled)') ||
                list.querySelector('.txk-select-option:not(:disabled)'));
        } else {
            list.dataset.dirty = '1';
        }
    }

    function buildOptionNodes(record) {
        const { select, list, uid } = record;
        list.replaceChildren();
        delete list.dataset.dirty;
        const options = [...select.options];
        options.forEach((opt, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.tabIndex = -1;
            btn.id = `${uid}-opt-${idx}`;
            btn.className = 'txk-select-option';
            btn.setAttribute('role', 'option');
            btn.dataset.index = String(idx);
            const isSelected = idx === select.selectedIndex;
            btn.setAttribute('aria-selected', String(isSelected));
            btn.disabled = opt.disabled;

            const text = document.createElement('span');
            text.className = 'txk-select-option-label';
            text.textContent = opt.textContent;

            const mark = document.createElement('span');
            mark.className = 'txk-select-option-check';
            mark.setAttribute('aria-hidden', 'true');
            mark.innerHTML = '<svg viewBox="0 0 16 16" fill="none"><path d="M3.5 8.4 6.6 11.5 12.6 4.8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>';

            btn.append(text, mark);
            btn.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                chooseIndex(record, idx, true);
            });
            list.append(btn);
        });
    }

    function chooseIndex(record, idx, closeAfter = true) {
        const { select } = record;
        const opt = select.options[idx];
        if (!opt || opt.disabled) return;
        const changed = select.selectedIndex !== idx;
        select.selectedIndex = idx;
        syncComboFromSelect(record);
        if (changed) {
            select.dispatchEvent(new Event('input', { bubbles: true }));
            select.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (closeAfter) closeActiveCombo(true);
    }

    function highlightOption(record, option) {
        if (!option) return;
        record.list.querySelector('[data-highlighted]')?.removeAttribute('data-highlighted');
        option.setAttribute('data-highlighted', '');
        record.trigger.setAttribute('aria-activedescendant', option.id);
        const optionBox = option.getBoundingClientRect();
        const view = record.popover.getBoundingClientRect();
        if (optionBox.bottom > view.bottom - 6) record.popover.scrollTop += optionBox.bottom - view.bottom + 6;
        if (optionBox.top < view.top + 6) record.popover.scrollTop -= view.top - optionBox.top + 6;
    }

    function openCombo(record) {
        if (record.select.disabled || record.wrapper.hidden) return;
        if (activeCombo?.wrapper === record.wrapper) {
            closeActiveCombo(true);
            return;
        }
        closeActiveCombo(false);
        buildOptionNodes(record);
        record.popover.hidden = false;
        record.wrapper.classList.add('is-open');
        record.trigger.setAttribute('aria-expanded', 'true');
        positionPopover(record.wrapper, record.trigger, record.popover);

        const onReposition = () => positionPopover(record.wrapper, record.trigger, record.popover);
        window.addEventListener('resize', onReposition, { passive: true });
        window.addEventListener('scroll', onReposition, { passive: true, capture: true });

        activeCombo = {
            ...record,
            cleanupPosition() {
                window.removeEventListener('resize', onReposition);
                window.removeEventListener('scroll', onReposition, { capture: true });
            }
        };

        highlightOption(record, record.list.querySelector('[aria-selected="true"]:not(:disabled)') ||
            record.list.querySelector('.txk-select-option:not(:disabled)'));
    }

    const upgraded = new WeakMap();

    function upgradeSelect(select) {
        if (!(select instanceof HTMLSelectElement)) return;
        if (upgraded.has(select) || select.dataset.nativeSelect === 'true' || select.multiple || select.size > 1) return;

        const uid = `txk-sel-${++idSeed}`;
        const wrapper = document.createElement('span');
        wrapper.className = 'txk-select';
        if (select.classList.contains('paper-select')) wrapper.classList.add('txk-select--paper');
        if (select.closest('#reader-modal')) wrapper.classList.add('txk-select--reader');
        if (select.closest('#studio-modal, #local-studio-modal, #studio-os-shell, .studio-media-window')) {
            wrapper.classList.add('txk-select--studio');
        }
        if (select.closest('#ocean-dock-panel')) wrapper.classList.add('txk-select--dock');

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'txk-select-trigger';
        trigger.setAttribute('role', 'combobox');
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');
        trigger.setAttribute('aria-controls', `${uid}-list`);

        const labelNode = document.createElement('span');
        labelNode.className = 'txk-select-value';

        const chevron = document.createElement('span');
        chevron.className = 'txk-select-chevron';
        chevron.setAttribute('aria-hidden', 'true');
        chevron.innerHTML = '<svg viewBox="0 0 16 16" fill="none"><path d="M4.25 6.25 8 10l3.75-3.75" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>';

        trigger.append(labelNode, chevron);

        const popover = document.createElement('div');
        popover.className = 'txk-select-popover';
        popover.setAttribute('data-optic', 'editorial');
        popover.hidden = true;

        const list = document.createElement('div');
        list.id = `${uid}-list`;
        list.className = 'txk-select-list';
        list.setAttribute('role', 'listbox');
        popover.append(list);

        // Wrap without detaching <select> listeners; mark <select> visually concealed via class
        select.classList.add('txk-select-native');
        select.tabIndex = -1;
        select.setAttribute('aria-hidden', 'true');
        select.after(wrapper);
        wrapper.append(trigger, popover);

        // Prevent outer <label> click from fighting with custom combobox button
        const hostLabel = select.closest('label');
        if (hostLabel) {
            hostLabel.addEventListener('click', event => {
                if (event.target === wrapper || wrapper.contains(event.target)) return;
                event.preventDefault();
                trigger.focus({ preventScroll: true });
                openCombo(record);
            });
        }

        const record = { uid, select, wrapper, trigger, labelNode, popover, list };
        upgraded.set(select, record);

        trigger.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            openCombo(record);
        });

        trigger.addEventListener('keydown', event => {
            if (activeCombo?.wrapper !== wrapper) {
                if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
                    event.preventDefault();
                    openCombo(record);
                }
                return;
            }
            if (event.key === 'Tab') { closeActiveCombo(false); return; }
            const options = [...list.querySelectorAll('.txk-select-option:not(:disabled)')];
            if (!options.length) return;
            const selected = options.findIndex(option => option.hasAttribute('data-highlighted'));
            let next;
            switch (event.key) {
                case 'ArrowDown': next = options[(selected + 1) % options.length]; break;
                case 'ArrowUp': next = options[(selected - 1 + options.length) % options.length]; break;
                case 'Home': next = options[0]; break;
                case 'End': next = options.at(-1); break;
                case 'Enter':
                case ' ':
                    event.preventDefault();
                    if (selected >= 0) chooseIndex(record, Number(options[selected].dataset.index));
                    return;
                default:
                    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
                    const startsWithKey = option => option.textContent.trim().toLocaleLowerCase('vi').startsWith(event.key.toLocaleLowerCase('vi'));
                    next = options.slice(selected + 1).find(startsWithKey) || options.find(startsWithKey);
            }
            if (!next) return;
            event.preventDefault();
            highlightOption(record, next);
        });
        popover.addEventListener('mousedown', event => {
            if (event.target.closest('.txk-select-option')) event.preventDefault();
        });
        trigger.addEventListener('blur', event => {
            if (activeCombo?.wrapper === wrapper && !wrapper.contains(event.relatedTarget)) closeActiveCombo(false);
        });

        select.addEventListener('change', () => syncComboFromSelect(record));

        // Intercept programmatic `.value = ...` and `.selectedIndex = ...` writes so UI updates immediately
        const proto = HTMLSelectElement.prototype;
        const valDesc = Object.getOwnPropertyDescriptor(proto, 'value');
        const idxDesc = Object.getOwnPropertyDescriptor(proto, 'selectedIndex');
        if (valDesc?.set && idxDesc?.set) {
            Object.defineProperties(select, {
                value: {
                    configurable: true,
                    get() { return valDesc.get.call(this); },
                    set(v) { valDesc.set.call(this, v); syncComboFromSelect(record); }
                },
                selectedIndex: {
                    configurable: true,
                    get() { return idxDesc.get.call(this); },
                    set(v) { idxDesc.set.call(this, v); syncComboFromSelect(record); }
                }
            });
        }

        syncComboFromSelect(record);
    }

    function scanSelects(root = document) {
        if (!root?.querySelectorAll) return;
        if (root instanceof HTMLSelectElement) upgradeSelect(root);
        root.querySelectorAll('select').forEach(upgradeSelect);
    }

    function boot() {
        scanSelects(document);
        const selectObserver = new MutationObserver(mutations => {
            const changed = new Set();
            for (const mutation of mutations) {
                const target = mutation.target.nodeType === 1 ? mutation.target : mutation.target.parentElement;
                const record = upgraded.get(target?.closest('select'));
                if (record) {
                    changed.add(record);
                } else if (mutation.type === 'childList') {
                    for (const node of mutation.addedNodes) {
                        if (node.nodeType === 1) scanSelects(node);
                    }
                }
            }
            for (const record of changed) syncComboFromSelect(record);
        });
        selectObserver.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['hidden', 'disabled', 'aria-label']
        });

        document.addEventListener('pointerdown', event => {
            if (!activeCombo) return;
            if (activeCombo.wrapper.contains(event.target)) return;
            closeActiveCombo(false);
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && activeCombo) {
                event.stopPropagation();
                closeActiveCombo(true);
            }
        }, true);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }

    globalThis.txkRefreshOpticalSelects = () => {
        document.querySelectorAll('select.txk-select-native').forEach(sel => {
            const rec = upgraded.get(sel);
            if (rec) syncComboFromSelect(rec);
        });
        scanSelects(document);
    };
    globalThis.txkCloseOpticalSelect = closeActiveCombo;
})();
