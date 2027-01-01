import { Explorer } from './explorer.js';
import '../world.js';

customElements.define('app-manage-worlds', class extends Explorer {
    constructor() {
        super('World');
    }
});
