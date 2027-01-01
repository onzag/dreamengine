import { createFile } from './manage/create-file.js';
import { playCancelSound, playConfirmSound, playHoverSound, playPauseSound, setTempSoundDisable } from '../sound.js';
import './scripting/script-info.js';

class ScriptOverlay extends HTMLElement {
    constructor() {
        super();
        this.root = this.attachShadow({ mode: 'open' });

        this.currentScriptPath = "";
    }

    async connectedCallback() {
        this.currentScriptPath = this.getAttribute("script-path") || "";

        if (!this.currentScriptPath) {
            this.currentScriptPath = await createFile('Script', '');
        }

        if (!this.currentScriptPath) {
            this.dispatchEvent(new CustomEvent('close'));
            return;
        }

        this.render();

        // @ts-expect-error
        this.root.querySelector("app-overlay").addEventListener('cancel', () => {
            playCancelSound();
            setTempSoundDisable();
            this.dispatchEvent(new CustomEvent('close'));
            this.remove();
        });
    }

    render() {
        this.root.innerHTML = `
            <style>
                @import "./components/script.css";
            </style>
            <app-overlay
                overlay-title="Script: ${(this.currentScriptPath.replace(/^@/, "(System|ReadOnly) ")).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')}"
                cancel-text="Go Back"
            >
                <div class="internal-content-area">
                    <app-script-info
                        script-path="${this.currentScriptPath.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')}"
                    ></app-script-info>
                </div>
            </app-overlay>
        `;
    }
}

customElements.define('app-script', ScriptOverlay);