/**
 * @typedef {Object} SettingEntry
 * @property {string} label
 * @property {string} [placeholder]
 * @property {string} description
 * @property {"boolean" | "string" | "text" | "number" | "select"} type - Text renders as an auto-growing multiline field.
 * @property {string|boolean|number} [default]
 * @property {number} [min] - For number type: minimum allowed value
 * @property {number} [max] - For number type: maximum allowed value
 * @property {boolean} [integer] - For number type: whether the value must be an integer
 * @property {{value: string, label?: string, description?: string}[]} [options] - For select type: the list of selectable options
 */

/**
 * @typedef {() => Promise<Object<string, SettingEntry | null>> | Object<string, SettingEntry | null>} SettingsFunction
 */
