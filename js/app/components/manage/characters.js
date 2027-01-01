import { Explorer } from './explorer.js';
import '../character.js';

customElements.define('app-manage-characters', class extends Explorer {
    constructor() {
        super('Character');
    }
});
