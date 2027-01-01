import { Explorer } from './explorer.js';
import '../script.js';

customElements.define('app-manage-scripts', class extends Explorer {
    constructor() {
        super('Script');
    }
});
