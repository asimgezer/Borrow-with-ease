const STORAGE_KEY = 'borrow-with-ease:v1';
const form = document.getElementById('loan-form');
const personInput = document.getElementById('person');
const itemInput = document.getElementById('item');
const formMessage = document.getElementById('form-message');
const inventoryForm = document.getElementById('inventory-form');
const inventoryInput = document.getElementById('inventory-item');
const inventoryMessage = document.getElementById('inventory-message');
const itemHint = document.getElementById('item-hint');
const list = document.getElementById('item-list');
const listMessage = document.getElementById('list-message');
const searchInput = document.getElementById('search');
const filters = [...document.querySelectorAll('.filter')];
const emptyState = document.getElementById('empty-state');
const saveStatus = document.getElementById('save-status');
const resetButton = document.getElementById('reset-items');
const resetDialog = document.getElementById('reset-dialog');
const resetDescription = document.getElementById('reset-description');
const resetMessage = document.getElementById('reset-message');

let hasUnsavedChanges = false;
let state = loadState();
let resetSelection = [];

function showSaveStatus(saved) {
    saveStatus.classList.toggle('unsaved', !saved);
    saveStatus.lastChild.textContent = saved ? ' Saved on this device' : ' Could not save on this device';
}

function loadState(fallback = { items: [], filter: 'all' }) {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === null) {
            return { items: [], filter: 'all' };
        }
        if (saved) {
            const data = JSON.parse(saved);
            if (Array.isArray(data.items)) {
                const filter = ['all', 'borrowed', 'available'].includes(data.filter) ? data.filter : 'all';
                return { items: data.items, filter };
            }
        }
    } catch (error) {
        showSaveStatus(false);
    }
    return fallback;
}

function saveState() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        hasUnsavedChanges = false;
        showSaveStatus(true);
    } catch (error) {
        hasUnsavedChanges = true;
        showSaveStatus(false);
    }
}

function refreshState() {
    if (!hasUnsavedChanges) {
        state = loadState(state);
    }
}

function normalize(value) {
    return value.trim().replace(/\s+/g, ' ');
}

function itemKey(value) {
    return normalize(value).toLowerCase();
}

function setFieldError(input, message = '') {
    const error = document.getElementById(`${input.id}-error`);
    error.textContent = message;
    error.hidden = !message;
    if (message) {
        input.setAttribute('aria-invalid', 'true');
    } else {
        input.removeAttribute('aria-invalid');
    }
}

function setMessage(element, message = '', isError = false) {
    element.textContent = message;
    element.classList.toggle('error', isError);
}

inventoryForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const item = normalize(inventoryInput.value);

    if (!item) {
        setFieldError(inventoryInput, "You forgot to write the item name. Can't add an item without its name.");
        setMessage(inventoryMessage, 'Please enter an item name.', true);
        inventoryInput.focus();
        return;
    }

    refreshState();
    const existing = state.items.find((record) => itemKey(record.name) === itemKey(item));
    if (existing) {
        render();
        const status = existing.status === 'borrowed' ? 'not available' : 'available';
        setFieldError(inventoryInput, `${existing.name} is already in your list and is ${status}.`);
        setMessage(inventoryMessage, 'Use a unique name for each item.', true);
        inventoryInput.focus();
        return;
    }

    state.items.unshift({ name: item, borrower: '', status: 'available' });
    if (state.filter === 'borrowed') {
        state.filter = 'all';
    }
    searchInput.value = '';
    saveState();
    inventoryForm.reset();
    setFieldError(inventoryInput);
    setMessage(inventoryMessage, `${item} is available and ready to lend.`);
    render();
    inventoryInput.focus();
});

inventoryInput.addEventListener('input', () => {
    setFieldError(inventoryInput);
    setMessage(inventoryMessage);
});

form.addEventListener('submit', (event) => {
    event.preventDefault();
    const person = normalize(personInput.value);
    const item = itemInput.value;
    setFieldError(personInput, person ? '' : "You forgot to write the name. Can't register without the name of the person.");
    setFieldError(itemInput, item ? '' : "You forgot to select an item. Can't register without the name of the item.");

    if (!person || !item) {
        setMessage(formMessage, 'Please fill in the missing information.', true);
        (person ? itemInput : personInput).focus();
        return;
    }

    refreshState();
    const record = state.items.find((entry) => entry.name === item);
    if (!record || record.status !== 'available') {
        render();
        const message = record ? `${record.name} is not available. ${record.borrower} is still borrowing it.` : 'Choose an available item from your list.';
        setFieldError(itemInput, message);
        setMessage(formMessage, 'Only available items can be lent.', true);
        itemInput.focus();
        return;
    }

    record.borrower = person;
    record.status = 'borrowed';

    // Keep the registered loan visible.
    if (state.filter === 'available') {
        state.filter = 'all';
    }
    searchInput.value = '';
    saveState();
    form.reset();
    if (!inventoryInput.hasAttribute('aria-invalid')) {
        setMessage(inventoryMessage);
    }
    setMessage(formMessage, `${record.name} has been lent to ${person}.`);
    render();
    personInput.focus();
});

[personInput, itemInput].forEach((input) => {
    input.addEventListener('input', () => {
        if (input.hasAttribute('aria-invalid')) {
            setFieldError(input);
        }
        setMessage(formMessage);
    });
});

function returnItem(previousRecord) {
    refreshState();
    const record = state.items.find((entry) => entry.name === previousRecord.name);
    if (!record || record.status !== 'borrowed' || record.borrower !== previousRecord.borrower) {
        render();
        setMessage(formMessage, `${previousRecord.name}'s loan has changed. Check its current status.`, true);
        return;
    }

    record.status = 'available';
    saveState();
    setMessage(formMessage);
    render();
    listMessage.textContent = `${record.name} has been returned and is available again.`;

    const matchingButton = [...list.querySelectorAll('button')].find((button) => button.dataset.item === record.name);
    if (matchingButton) {
        matchingButton.focus();
    } else {
        filters.find((filter) => filter.dataset.filter === state.filter).focus();
    }
}

function prepareLoan(record) {
    itemInput.value = record.name;
    setFieldError(itemInput);
    setMessage(formMessage, 'Enter the borrower’s name to lend this item.');
    personInput.focus();
}

function createItemRow(record) {
    const borrowed = record.status === 'borrowed';
    const row = document.createElement('li');
    row.className = `item-row ${record.status}`;

    const mark = document.createElement('span');
    mark.className = 'check-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = borrowed ? '' : '✓';

    const info = document.createElement('div');
    info.className = 'item-info';
    const name = document.createElement('h3');
    name.textContent = record.name;
    const borrower = document.createElement('p');
    if (record.borrower) {
        borrower.append(borrowed ? 'Borrowed by ' : 'Returned by ');
        const borrowerName = document.createElement('strong');
        borrowerName.textContent = record.borrower;
        borrower.append(borrowerName);
    } else {
        borrower.textContent = 'Ready to lend';
    }
    info.append(name, borrower);

    const actions = document.createElement('div');
    actions.className = 'item-actions';
    const status = document.createElement('span');
    status.className = `status-badge ${record.status}`;
    status.textContent = borrowed ? 'Not available' : 'Available';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'item-action';
    button.dataset.item = record.name;
    button.textContent = borrowed ? '✓ Mark returned' : '↗ Lend item';
    button.setAttribute('aria-label', borrowed ? `Mark ${record.name} returned` : `Lend ${record.name}`);
    button.addEventListener('click', () => borrowed ? returnItem(record) : prepareLoan(record));
    actions.append(status, button);
    row.append(mark, info, actions);
    return row;
}

function renderAvailableItems() {
    const availableItems = state.items.filter((record) => record.status === 'available');
    resetButton.disabled = availableItems.length === 0;
    const selectedItem = itemInput.value;
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.disabled = true;
    placeholder.defaultSelected = true;
    placeholder.textContent = availableItems.length ? 'Choose an available item' : 'No available items';

    const options = availableItems.map((record) => {
        const option = document.createElement('option');
        option.value = record.name;
        option.textContent = record.name;
        return option;
    });

    itemInput.replaceChildren(placeholder, ...options);
    itemInput.value = availableItems.some((record) => record.name === selectedItem) ? selectedItem : '';
    if (availableItems.length) {
        itemHint.textContent = 'Only available items can be borrowed.';
    } else {
        itemHint.textContent = state.items.length ? 'Everything is borrowed. Return or add an item first.' : 'Add an item to your list before lending.';
    }
}

function availableItemNames() {
    return state.items.filter((record) => record.status === 'available').map((record) => record.name).sort();
}

function describeReset(names, changed = false) {
    resetSelection = names;
    const count = names.length;
    const notice = changed ? 'The available items have changed. Please confirm again. ' : '';
    resetDescription.textContent = `${notice}Remove ${count} available ${count === 1 ? 'item' : 'items'} from your list? Active loans stay in your list. You'll need to add the removed items again.`;
}

resetButton.addEventListener('click', () => {
    refreshState();
    render();
    const names = availableItemNames();
    if (names.length === 0) {
        resetMessage.textContent = 'There are no available items to reset.';
        return;
    }
    describeReset(names);
    resetDialog.showModal();
});

document.getElementById('cancel-reset').addEventListener('click', () => {
    resetDialog.close();
});

document.getElementById('confirm-reset').addEventListener('click', () => {
    refreshState();
    const names = availableItemNames();
    if (names.length === 0) {
        render();
        resetMessage.textContent = 'There are no available items to reset.';
        resetDialog.close();
        return;
    }
    if (JSON.stringify(names) !== JSON.stringify(resetSelection)) {
        render();
        describeReset(names, true);
        return;
    }
    state.items = state.items.filter((record) => record.status !== 'available');
    if (state.filter === 'available') {
        state.filter = 'all';
    }
    searchInput.value = '';
    saveState();
    setFieldError(itemInput);
    setMessage(formMessage);
    if (!inventoryInput.hasAttribute('aria-invalid')) {
        setMessage(inventoryMessage);
    }
    render();
    resetMessage.textContent = `${names.length} available ${names.length === 1 ? 'item' : 'items'} removed.`;
    resetDialog.close();
});

resetDialog.addEventListener('close', () => {
    (resetButton.disabled ? inventoryInput : resetButton).focus();
});

function render() {
    const total = state.items.length;
    const borrowed = state.items.filter((record) => record.status === 'borrowed').length;
    const query = itemKey(searchInput.value);

    document.getElementById('total-count').textContent = total;
    document.getElementById('borrowed-count').textContent = borrowed;
    document.getElementById('available-count').textContent = total - borrowed;
    document.getElementById('item-summary').textContent = `${total} ${total === 1 ? 'item' : 'items'} in your list`;
    renderAvailableItems();

    filters.forEach((button) => {
        const active = button.dataset.filter === state.filter;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    });

    const visibleItems = state.items.filter((record) => {
        const matchesFilter = state.filter === 'all' || record.status === state.filter;
        const matchesQuery = itemKey(record.name).includes(query) || itemKey(record.borrower || '').includes(query);
        return matchesFilter && matchesQuery;
    });

    list.replaceChildren(...visibleItems.map(createItemRow));
    emptyState.hidden = visibleItems.length > 0;
    if (total === 0) {
        document.getElementById('empty-title').textContent = 'Nothing on the list yet';
        document.getElementById('empty-text').textContent = 'Add an available item to start your inventory.';
    } else {
        document.getElementById('empty-title').textContent = 'No matching items';
        document.getElementById('empty-text').textContent = 'Choose a different filter or search for something else.';
    }
}

filters.forEach((button) => {
    button.addEventListener('click', () => {
        refreshState();
        state.filter = button.dataset.filter;
        saveState();
        render();
    });
});

window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) {
        refreshState();
        render();
    }
});

searchInput.addEventListener('input', render);
render();
