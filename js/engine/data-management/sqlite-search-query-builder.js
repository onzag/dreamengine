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
    const order = embedding || options.mustHaveAnyTags?.length ? "score DESC, memory_id" : "memory_id";
    const sql = `
        WITH scored AS ${embedding ? "MATERIALIZED" : ""} (
            SELECT m.memory_id, ${score} AS score
                ${individual ? ", h.confidence, h.acquired_from" : ""}
            FROM collective_memory m
            ${individual ? "JOIN collective_memory_holders h USING (memory_id)" : ""}
            WHERE ${filters.join("\n              AND ")}
        ), page AS (
            SELECT * FROM scored
            ${embedding ? "WHERE score >= ?" : ""}
            ORDER BY ${order}
            LIMIT ? OFFSET ?
        )
        SELECT CAST(page.memory_id AS TEXT) AS memoryId, page.score,
               m.memory_type AS memoryType, m.content_raw AS content,
               m.concept_tags, m.involved_characters, m.tags, m.location_id
               ${individual ? ", page.confidence, page.acquired_from" : ""}
        FROM page JOIN collective_memory m USING (memory_id)
        ORDER BY page.score DESC, page.memory_id`;
    return { sql, params: [...scoreParams, ...params, options.limit + 1, options.offset] };
}

/** @param {any} row @returns {DEDatabaseCollectiveMemorySearchResult} */
export function collectiveResult(row) {
    return {
        memoryId: row.memoryId,
        memoryType: row.memoryType,
        content: row.content,
        conceptTags: JSON.parse(row.concept_tags),
        involvedCharacters: JSON.parse(row.involved_characters),
        tags: JSON.parse(row.tags),
        ...(row.location_id === null ? {} : { locationId: row.location_id }),
        score: row.score,
    };
}

/** @param {any} row @returns {DEDatabaseIndividualMemorySearchResult} */
export function individualResult(row) {
    return {
        ...collectiveResult(row),
        confidence: row.confidence,
        learnedFromCharIds: row.acquired_from === null ? [] : [row.acquired_from],
    };
}

/**
 * @template {DEDatabaseCollectiveMemorySearchResult} T
 * @param {T[]} page
 * @param {DEDatabaseSearchOptions} options
 * @param {InferenceAdapter} adapter
 */
export async function filterByNLI(page, options, adapter) {
    const ranges = adapter.getNLIRanges();
    /** @param {number} score @returns {"strong" | "medium" | "weak"} */
    function strength(score) {
        if (score >= ranges.strong) return "strong";
        if (score >= ranges.medium) return "medium";
        return "weak";
    }

    const hypotheses = page.map(memory => memory.content);
    const premises = new Set([options.mustConflict, options.mustComplement]);
    for (const premise of premises) {
        if (premise === undefined) continue;
        const comparisons = await adapter.getNLIFor(premise, hypotheses, "always");
        for (const comparison of comparisons) {
            const memory = page[comparison.index];
            if (premise === options.mustConflict) {
                const score = Math.max(comparison.contradiction ?? 0, comparison.reverseContradiction ?? 0);
                memory.conflictNumericScore = score;
                memory.conflictScore = strength(score);
            }
            if (premise === options.mustComplement) {
                const score = Math.max(comparison.entailment ?? 0, comparison.reverseEntailment ?? 0);
                memory.complementNumericScore = score;
                memory.complementScore = strength(score);
            }
        }
    }

    const conflictThreshold = ranges[options.conflictThreshold ?? "strong"];
    const complementThreshold = ranges[options.complementThreshold ?? "strong"];
    return page.filter(memory =>
        (options.mustConflict === undefined || (memory.conflictNumericScore ?? -1) >= conflictThreshold) &&
        (options.mustComplement === undefined || (memory.complementNumericScore ?? -1) >= complementThreshold)
    );
}
