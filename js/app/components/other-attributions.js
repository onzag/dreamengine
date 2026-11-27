import './dark-overlay.js';
import "./profile-image.js";
import { playCancelSound, playConfirmSound, playHoverSound, playPauseSound } from '../sound.js';

const ATTRIBS = {
    "Onza (The Author)": {
        "url": "https://github.com/onzag",
        "for": "Theme Music",
        "license": "Creative Commons BY-SA 4.0 License"
    },
    "Feraly_": {
        "url": "https://freesound.org/people/Feraly_/",
        "for": "UI Sound Effects",
        "license": "CC0 (Public Domain)"
    },
    "anthonyrox": {
        "url": "https://freesound.org/people/AnthonyRox/",
        "for": "UI Sound Effects",
        "license": "CC0 (Public Domain)"
    },
};

const HONORABLE_MENTIONS = {
    "Aes Sedai": {
        "for": "Support with Resources for testing and development",
    },
    "Beaver AI Community": {
        "for": "Models and Inspiration for the AI Engine",
    },
};

class OtherAttributions extends HTMLElement {
    constructor() {
        super();
        /**
         * @type {ShadowRoot}
         */
        this.root = this.attachShadow({ mode: 'open' });

        this.onCloseOtherAttributions = this.onCloseOtherAttributions.bind(this);
    }

    connectedCallback() {
        this.render();

        // @ts-expect-error
        this.root.querySelector('app-dark-overlay').addEventListener('confirm', this.onCloseOtherAttributions);
    }

    onCloseOtherAttributions() {
        playCancelSound();
        this.dispatchEvent(new CustomEvent('close'));
    }

    render() {
        const attribItems = Object.entries(ATTRIBS).map(([name, info]) => `
            <div class="attrib-item">
                <p><strong><a href="${info.url}" target="_blank" tabindex="0" data-de-aria-horizontal-alignment="end-outside" data-de-aria-key="l">${name}</a></strong></p>
                <p tabindex="0" data-de-aria-text="true">${info.for}</p>
                <p class="attrib-license" tabindex="0" data-de-aria-text="true">${info.license}</p>
            </div>
        `).join('');

        const honorableMentionItems = Object.entries(HONORABLE_MENTIONS).map(([name, info]) => `
            <div class="attrib-item">
                <p tabindex="0" data-de-aria-text="true"><strong>${name}</strong></p>
                <p tabindex="0" data-de-aria-text="true">${info.for}</p>
            </div>
        `).join('');

        this.root.innerHTML = `
        <style>
            .profile-image-spacer {
                height: 4vh;
            }
            .main-profile-image-container {
                width: 20vw;
                height: 20vw;
            }
            .attrib-content {
                padding: 10vh 10vh;
                font-size: 4vh;
                text-align: left;
            }
            .attrib-item {
                margin: 0 0 5vh 0;
            }
            .attrib-item p {
                margin: 0;
            }
            .attrib-item a {
                color: inherit;
                text-decoration: underline;
            }
            .attrib-license {
                font-style: italic;
                opacity: 0.7;
            }
            .honorable-mentions {
                font-size: 0.8em;
            }
            .honorable-mentions h2 {
                font-size: 1.1em;
                margin: 0 0 0.75em;
            }
            strong {
               position: relative;
            }
        </style>
        <app-dark-overlay overlay-title="Other Attributions" confirm-text="Close">
            <div class="attrib-content">
                ${attribItems}
                <section class="honorable-mentions" aria-labelledby="honorable-mentions-title">
                    <h2 id="honorable-mentions-title" tabindex="0" data-de-aria-text="true">Honorable Mentions</h2>
                    ${honorableMentionItems}
                </section>
            </div>
        </app-dark-overlay>`;
    }
}

customElements.define('app-other-attributions', OtherAttributions);
