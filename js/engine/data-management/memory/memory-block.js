import { BaseDataManager } from "../base.js";

class MemoryBlock {
    /** @type {BaseDataManager} */
    manager;

    /**
     * @param {BaseDataManager} manager 
     */
    constructor(manager) {
        this.manager = manager;
    }
}