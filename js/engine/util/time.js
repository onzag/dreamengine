/** @param {number} milliseconds @returns {DETimeDescription} */
export function millisecondsToTime(milliseconds) {
    return { time: BigInt(Math.floor(milliseconds / 1000)) };
}

/** @param {bigint} seconds */
export function dateFromSeconds(seconds) {
    return new Date(Number(seconds) * 1000);
}

/** @param {bigint} seconds */
export function formatCosmicTime(seconds) {
    return `${seconds} Unix seconds (cosmic timescale)`;
}

/** @param {bigint} seconds */
export function nonNegativeSeconds(seconds) {
    return seconds < 0n ? 0n : seconds;
}
