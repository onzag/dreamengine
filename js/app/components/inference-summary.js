/** @param {DEInferenceSummary} value @returns {HTMLElement} */
function renderValue(value) {
    if (value === null || typeof value !== 'object' || Object.keys(value).length === 0) {
        const text = document.createElement('span');
        text.textContent = value === null ? '—' : typeof value === 'object' ? 'None' : String(value);
        return text;
    }

    if (Array.isArray(value)) {
        const list = document.createElement('ul');
        for (const item of value) {
            const entry = document.createElement('li');
            entry.append(renderValue(item));
            list.append(entry);
        }
        return list;
    }

    const fields = document.createElement('dl');
    for (const [label, field] of Object.entries(value)) {
        const name = document.createElement('dt');
        name.textContent = label;
        const description = document.createElement('dd');
        description.append(renderValue(field));
        fields.append(name, description);
    }
    return fields;
}

/** @param {DEInferenceSummary} summary */
export function showInferenceSummary(summary) {
    const dialog = document.createElement('app-dialog');
    dialog.setAttribute('dialog-title', 'Inference summary');
    dialog.setAttribute('extra-z-index', '200');
    const content = document.createElement('div');
    content.className = 'inference-summary';
    const sections = summary && typeof summary === 'object' && !Array.isArray(summary) && Object.keys(summary).length
        ? Object.entries(summary) : [['Summary', summary]];
    for (const [label, value] of sections) {
        const section = document.createElement('section');
        section.tabIndex = 0;
        section.setAttribute('data-de-aria-text', 'true');
        const heading = document.createElement('h2');
        heading.textContent = String(label);
        section.append(heading, renderValue(value));
        content.append(section);
    }
    dialog.append(content);
    dialog.addEventListener('cancel', () => dialog.remove());
    document.body.append(dialog);
}
