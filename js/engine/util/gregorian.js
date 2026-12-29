const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
];
const day = 86400n;
const cycle = 146097n * day;
const meanYear = cycle / 400n;
const meanMonth = meanYear / 12n;

// A Gregorian cycle contains exactly 20,871 weeks. Even a negative remainder
// lands close to 1970, so Date can safely handle every field except the year.
/** @param {bigint} seconds */
function calendar(seconds) {
    const date = new Date(Number(seconds % cycle) * 1000);
    const year = BigInt(date.getUTCFullYear()) + seconds / cycle * 400n;
    return { date, year: year <= 0n ? `${1n - year} BCE` : String(year) };
}

// Approximate oldest ages in years, from the ICS chart (2024/12).
// https://stratigraphy.org/ICSchart/ChronostratChart2024-12.pdf
/** @type {[bigint, string][]} */
const periods = [
    [11_700n, "Cenozoic · Quaternary · Holocene"],
    [2_580_000n, "Cenozoic · Quaternary · Pleistocene"],
    [23_040_000n, "Cenozoic · Neogene"],
    [66_000_000n, "Cenozoic · Paleogene"],
    [143_100_000n, "Mesozoic · Cretaceous"],
    [201_400_000n, "Mesozoic · Jurassic"],
    [251_902_000n, "Mesozoic · Triassic"],
    [298_900_000n, "Paleozoic · Permian"],
    [358_860_000n, "Paleozoic · Carboniferous"],
    [419_620_000n, "Paleozoic · Devonian"],
    [443_100_000n, "Paleozoic · Silurian"],
    [486_850_000n, "Paleozoic · Ordovician"],
    [538_800_000n, "Paleozoic · Cambrian"],
    [635_000_000n, "Proterozoic · Ediacaran"],
    [720_000_000n, "Proterozoic · Cryogenian"],
    [1_000_000_000n, "Proterozoic · Tonian"],
    [1_600_000_000n, "Proterozoic · Mesoproterozoic"],
    [2_500_000_000n, "Proterozoic · Paleoproterozoic"],
    [4_031_000_000n, "Archean"],
    [4_567_000_000n, "Hadean"],
    [13_800_000_000n, "Before Earth formed"],
];

/** @param {bigint} seconds */
function context(seconds) {
    // Measure the scale from the epoch without assuming the story's present.
    const age = seconds < 0n ? -seconds : seconds;
    const years = age / meanYear;
    if (years < 10_000n) return "";

    // Kiloannum, megaannum and gigaannum, rounded to three decimal places.
    const unit = years >= 1_000_000_000n ? "Ga" : years >= 1_000_000n ? "Ma" : "ka";
    const scale = unit === "Ga" ? 1_000_000n : unit === "Ma" ? 1000n : 1n;
    const thousandths = (years + scale / 2n) / scale;
    const fraction = String(thousandths % 1000n).padStart(3, "0").replace(/0+$/, "");
    const value = String(thousandths / 1000n) + (fraction ? "." + fraction : "");
    const cosmic = unit === "Ga" ? "Cosmic timescale · " : "";
    const label = `${cosmic}≈${value} ${unit}`;
    if (seconds > 0n) return label + " — ";

    const period = periods.find(([limit]) => age <= limit * meanYear);
    return `${label} · ${period ? period[1] : "Before the Big Bang"} — `;
}

/** @param {number} value */
function pad(value) {
    return String(value).padStart(2, "0");
}

/** @param {bigint} seconds */
function formatDuration(seconds) {
    let remaining = seconds < 0n ? -seconds : seconds;
    /** @type {[bigint, string][]} */
    const units = [[meanYear, "year"], [day, "day"], [3600n, "hour"], [60n, "minute"], [1n, "second"]];
    const parts = [];
    for (const [size, name] of units) {
        const count = remaining / size;
        if (count) parts.push(`${count} ${name}${count === 1n ? "" : "s"}`);
        remaining %= size;
    }
    return (seconds < 0n ? "-" : "") + (parts.join(", ") || "0 seconds");
}

/**
 * @param {boolean} [amPm=false]
 * @returns {DEClockSystem}
 */
export const gregorianClockSystem = (amPm = false) => {
    /** @type {DEClockSystem["formatTime"]} */
    const formatTime = (seconds, { clockType = "default" } = {}) => {
        const { date } = calendar(seconds);
        const hour = date.getUTCHours();
        let time = amPm ? String(hour % 12 || 12) : pad(hour);
        if (clockType !== "rough") time += ":" + pad(date.getUTCMinutes());
        if (clockType === "precise") time += ":" + pad(date.getUTCSeconds());
        return amPm ? time + (hour < 12 ? " AM" : " PM") : time;
    };

    /** @type {DEClockSystem["formatDate"]} */
    const formatDate = (seconds, { calendarType = "default" } = {}) => {
        const { date, year } = calendar(seconds);
        if (calendarType === "year-only") return context(seconds) + year;
        const weekday = weekdays[date.getUTCDay()];
        const dayText = `${weekday}, ${months[date.getUTCMonth()]} ${date.getUTCDate()}`;
        if (calendarType === "day-only") return dayText;
        return `${context(seconds)}${dayText}, ${year}`;
    };

    /** @type {DEClockSystem} */
    const system = {
        name: "Gregorian",
        dayLengthInSeconds: Number(day),
        yearLengthInSeconds: Number(meanYear),
        formatDay: seconds => String(calendar(BigInt(seconds)).date.getUTCDate()),
        formatYear: seconds => formatDate(BigInt(seconds), { calendarType: "year-only" }),
        otherSubdivisions: {
            week: {
                lengthInSeconds: Number(day) * 7,
                format: seconds => {
                    const result = BigInt(seconds) / (7n * day);
                    if (result === 1n) return result + " week";
                    return result + " weeks";
                },
                pluralName: "weeks",
                singularName: "week",
            },
            month: {
                lengthInSeconds: Number(meanMonth),
                format: seconds => {
                    const result = BigInt(seconds) / meanMonth;
                    if (result === 1n) return result + " month";
                    return result + " months";
                },
                pluralName: "months",
                singularName: "month",
            },
            minute: {
                lengthInSeconds: 60,
                format: seconds => {
                    const result = BigInt(seconds) / 60n;
                    if (result === 1n) return result + " minute";
                    return result + " minutes";
                },
                pluralName: "minutes",
                singularName: "minute",
            },
            hour: {
                lengthInSeconds: 3600,
                format: seconds => {
                    const result = BigInt(seconds) / 3600n;
                    if (result === 1n) return result + " hour";
                    return result + " hours";
                },
                pluralName: "hours",
                singularName: "hour",
            },
        },
        formatTime,
        formatDate,
        formatDateTime: (seconds, options) => `${formatDate(seconds, options)} at ${formatTime(seconds, options)} UTC`,
        formatTimeOfTheDay(seconds) {
            const hour = calendar(seconds).date.getUTCHours();
            if (hour < 5) return "night";
            if (hour < 12) return "morning";
            if (hour < 17) return "afternoon";
            if (hour < 21) return "evening";
            return "night";
        },
        formatDuration,
        formatAgo: seconds => formatDuration(seconds < 0n ? -seconds : seconds) + " ago",
        formatLater: seconds => formatDuration(seconds < 0n ? -seconds : seconds) + " later",
    };

    return system;
}
