/** @typedef {import("../inference/base.js").BaseInferenceAdapter} InferenceAdapter */

/**
 * Each active rule has equal weight regardless of its number of query texts.
 * @param {DEDatabaseSearchOptions} options
 */
export function embeddingRules(options) {
    return [
        { texts: options.embeddingMatchAll, aggregate: "avg", exclude: false },
        { texts: options.embeddingMatchAny, aggregate: "max", exclude: false },
        { texts: options.embeddingExcludeAll, aggregate: "avg", exclude: true },
        { texts: options.embeddingExcludeAny, aggregate: "max", exclude: true },
    ].flatMap(({ texts, aggregate, exclude }) => texts?.length ? [{ texts, aggregate, exclude }] : []);
}

/**
 * @typedef {{
 *   rules: ReturnType<typeof embeddingRules>,
 *   vectors: Uint8Array[],
 *   model: string,
 *   threshold: number
 * }} EmbeddingSearch
 */

/**
 * Use a VALUES table per rule so even long lists only need one distance
 * expression. Cosine distance runs from 0 to 2. Clamp negative similarities
 * to zero before reversing the score for exclusions.
 * @param {EmbeddingSearch} search
 */
function embeddingScore(search) {
    const scores = search.rules.map(({ texts, aggregate, exclude }) => {
        const values = texts.map(() => "(?)").join(", ");
        const distance = "min(1.0, max(0.0, vec_distance_cosine(m.embedding, column1)))";
        const score = exclude ? distance : `1.0 - ${distance}`;
        return `(SELECT ${aggregate}(${score}) FROM (VALUES ${values}))`;
    });
    return `(${scores.join(" + ")}) / ${scores.length}`;
}

/**
 * @param {DEDatabaseIndividualSearchOptions} options
 * @param {string | undefined} charId
 * @param {EmbeddingSearch | undefined} embedding
 */
export function buildMemorySearch(options, charId, embedding) {
    const filters = ["m.memory_type = ?"];
    /** @type {(string | number)[]} */
    const params = [options.type];
    const individual = charId !== undefined;
    if (individual) {
        filters.push("h.character_id = ?");
        params.push(charId);
        if (options.minConfidence !== undefined) {
            filters.push("h.confidence >= ?");
            params.push(options.minConfidence);
        }
        if (options.maxConfidence !== undefined) {
            filters.push("h.confidence <= ?");
            params.push(options.maxConfidence);
        }
        if (options.learnedFromCharIds !== undefined) {
            filters.push("h.acquired_from = ?");
            params.push(options.learnedFromCharIds);
        }
    }
    if (options.fullTextMatch) {
        filters.push("instr(lower(m.content_raw), lower(?)) > 0");
        params.push(options.fullTextMatch);
    }
    if (options.locationId !== undefined) {
        filters.push("m.location_id = ?");
        params.push(options.locationId);
    }
    if (options.locationSlotId !== undefined) {
        filters.push("m.location_slot_id = ?");
        params.push(options.locationSlotId);
    }
    if (options.mustBeAbout !== undefined) {
        filters.push("EXISTS (SELECT 1 FROM json_each(m.concept_tags) WHERE value = ?)");
        params.push(options.mustBeAbout);
    }

    // EXCEPT is empty exactly when the stored array contains every requested value.
    if (options.charIdsMustBeInvolved?.length) {
        filters.push(`NOT EXISTS (SELECT value FROM json_each(?)
            EXCEPT SELECT value FROM json_each(m.involved_characters))`);
        params.push(JSON.stringify(options.charIdsMustBeInvolved));
    }
    if (options.mustHaveAllTags?.length) {
        filters.push(`NOT EXISTS (SELECT value FROM json_each(?)
            EXCEPT SELECT value FROM json_each(m.tags))`);
        params.push(JSON.stringify(options.mustHaveAllTags));
    }
    if (options.mustHaveAnyTags?.length) {
        filters.push(`EXISTS (SELECT value FROM json_each(?)
            INTERSECT SELECT value FROM json_each(m.tags))`);
        params.push(JSON.stringify(options.mustHaveAnyTags));
    }

    // Score parameters occur before WHERE parameters in the statement.
    /** @type {(string | Uint8Array)[]} */
    const scoreParams = [];
    let score = "1.0";
    if (embedding) {
        filters.push("m.embedding_model = ?", "m.embedding IS NOT NULL", "length(m.embedding) = ?");
        params.push(embedding.model, embedding.vectors[0].byteLength);
        score = embeddingScore(embedding);
        scoreParams.push(...embedding.vectors);
        params.push(embedding.threshold);
    } else if (options.mustHaveAnyTags?.length) {
        // Required tags and the concept already matched. Only optional tags vary.
        const tags = new Set([...(options.mustHaveAllTags ?? []), ...options.mustHaveAnyTags]);
        const concept = Number(options.mustBeAbout !== undefined);
        score = `(SELECT (count(*) + ${concept}) * 1.0 / ${tags.size + concept}
            FROM (SELECT value FROM json_each(?) INTERSECT SELECT value FROM json_each(m.tags)))`;
        scoreParams.push(JSON.stringify([...tags]));
    }

    // Materialize vector scores once for thresholding and ranking. For unranked
    // reads SQLite can scan in ID order and stop as soon as the page is full.
    const ranking = embedding || options.mustHaveAnyTags?.length ? "score DESC, memory_id" : "memory_id";
    const lastLearned = individual && options.lastLearned;
    const sql = `
        WITH scored AS ${embedding ? "MATERIALIZED" : ""} (
            SELECT m.memory_id, ${score} AS score
                ${individual ? ", h.character_id, h.confidence, h.acquired_from, h.learned_time, h.learned_at, h.learned_at_location_id, h.level" : ""}
            FROM collective_memory m
            ${individual ? "JOIN collective_memory_holders h USING (memory_id)" : ""}
            WHERE ${filters.join("\n              AND ")}
        ), page AS (
            SELECT * FROM scored
            ${embedding ? "WHERE score >= ?" : ""}
            ORDER BY ${lastLearned ? "learned_time DESC, " : ""}${ranking}
            LIMIT ? OFFSET ?
        )
        SELECT CAST(page.memory_id AS TEXT) AS memoryId, page.score,
               m.memory_type AS memoryType, m.content_raw AS content,
               m.concept_tags, m.involved_characters, m.tags, m.location_id, m.location_slot_id, m.location_name,
               m.rareness, m.intelligence, CAST(m.happened_time AS TEXT) AS happened_time,
               CAST(m.relative_happened_time AS TEXT) AS relative_happened_time
               ${individual ? ", page.character_id, page.confidence, page.acquired_from, CAST(page.learned_time AS TEXT) AS learned_time, page.learned_at, page.learned_at_location_id, page.level" : ""}
        FROM page JOIN collective_memory m USING (memory_id)
        ORDER BY ${lastLearned ? "page.learned_time DESC, " : ""}page.score DESC, page.memory_id`;
    return { sql, params: [...scoreParams, ...params, options.limit + 1, options.offset] };
}

/**
 * @param {DEObject | null} deObject
 * @param {any} row
 * @param {DECompleteCharacterReference|null} emitterAndPerspective
 * @returns {Promise<DEDatabaseCollectiveMemorySearchResult>} */
export async function collectiveResult(deObject, row, emitterAndPerspective) {
    let resultContent = row.content;
    if (deObject && emitterAndPerspective) {
        // this will convert script given ids into ids
        const parsedContent = await deObject.utils.narrationAndDialogue.parseNarration(row.content, emitterAndPerspective);
        const renderedContent = deObject.utils.narrationAndDialogue.renderNarration(parsedContent);
        resultContent = renderedContent;
    }

    return {
        memoryId: row.memoryId,
        memoryType: row.memoryType,
        content: resultContent,
        conceptTags: JSON.parse(row.concept_tags),
        involvedCharacters: JSON.parse(row.involved_characters),
        tags: JSON.parse(row.tags),
        rareness: row.rareness,
        intelligence: row.intelligence,
        ...(row.location_id === null ? {} : { locationId: row.location_id }),
        ...(row.location_slot_id === null ? {} : { locationSlotId: row.location_slot_id }),
        ...(row.location_name === null ? {} : { locationName: row.location_name }),
        ...(row.happened_time === null ? {} : { happenedTime: { time: BigInt(row.happened_time) } }),
        ...(row.relative_happened_time === null ? {} : { relativeHappenedTime: BigInt(row.relative_happened_time) }),
        score: row.score,
    };
}

/**
 * @param {DEObject} deObject
 * @param {any} row
 * @param {DECompleteCharacterReference|null} emitterAndPerspective
 * @returns {Promise<DEDatabaseIndividualMemorySearchResult>} */
export async function individualResult(deObject, row, emitterAndPerspective) {
    return {
        ...(await collectiveResult(deObject, row, emitterAndPerspective)),
        characterId: row.character_id,
        confidence: row.confidence,
        adquiredFrom: row.acquired_from,
        learnedTime: { time: BigInt(row.learned_time) },
        learnedAt: row.learned_at,
        learnedAtLocationId: row.learned_at_location_id,
        level: row.level,
    };
}

/**
 * Evaluate the selected page after SQL limit and offset. Individual memories
 * go to NLI in descending confidence order, preserving search order for ties.
 * Request only enough candidates to fill the remaining slots. A rejected
 * candidate opens a slot for the next batch until the page is exhausted.
 * @template {DEDatabaseCollectiveMemorySearchResult & {confidence?: number}} T
 * @param {T[]} page
 * @param {DEDatabaseSearchOptions} options
 * @param {InferenceAdapter | null | undefined} adapter
 */
export async function filterByNLI(page, options, adapter) {
    const limit = options.limitNLI ?? page.length;
    if (!limit || !page.length) return [];
    if (!adapter) throw new Error("NLI inference adapter is not available.");
    const ranges = adapter.getNLIRanges();
    /** @param {number} score @returns {"strong" | "medium" | "weak"} */
    function strength(score) {
        if (score >= ranges.strong) return "strong";
        if (score >= ranges.medium) return "medium";
        return "weak";
    }

    if (page[0]?.confidence !== undefined) {
        page.sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));
    }
    const conflictThreshold = ranges[options.conflictThreshold ?? "strong"];
    const complementThreshold = ranges[options.complementThreshold ?? "strong"];
    const premises = new Set([options.mustConflict, options.mustComplement]);
    /** @type {T[]} */
    const matches = [];
    let cursor = 0;
    while (cursor < page.length && matches.length < limit) {
        const remaining = limit - matches.length;
        let batch = page.slice(cursor, cursor + remaining);
        cursor += batch.length;
        for (const premise of premises) {
            if (premise === undefined || !batch.length) continue;
            const hypotheses = batch.map(memory => memory.content);
            const comparisons = await adapter.getNLIFor(premise, hypotheses, "always");
            // Keep the original ranking even if the adapter returns comparisons out of order.
            const accepted = new Set();
            for (const comparison of comparisons) {
                const memory = batch[comparison.index];
                if (premise === options.mustConflict) {
                    const score = Math.max(comparison.contradiction ?? 0, comparison.reverseContradiction ?? 0);
                    if (score < conflictThreshold) continue;
                    memory.conflictNumericScore = score;
                    memory.conflictScore = strength(score);
                }
                if (premise === options.mustComplement) {
                    const score = Math.max(comparison.entailment ?? 0, comparison.reverseEntailment ?? 0);
                    if (score < complementThreshold) continue;
                    memory.complementNumericScore = score;
                    memory.complementScore = strength(score);
                }
                accepted.add(comparison.index);
            }
            batch = batch.filter((_, index) => accepted.has(index));
        }
        for (const memory of batch) matches.push(memory);
    }
    return matches;
}
