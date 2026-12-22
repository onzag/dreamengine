# Memory Structure Draft

## Structure of the collective memory

### collective_memory table
 - memory_id (unique identifier for the memory, can be a simple number)
 - type (e.g. a simple text, "event", "belief", "skill", etc.)
 - content_raw (the raw content of the memory, {{char}} can be used to refer to the character themself)
 - concept_tags (Array of strings, tags for the memory what it exactly describes specifically, usually only one, e.g. "apple", etc. or zero for non-specific memories)
 - tags (Array of strings, tags for the memory, e.g. "apple", "cat", "dog", etc.)
 - language (the language of the memory, e.g. "en", "es", "fr", etc.)
 - embedding_vector (NULLABLE, the embedding vector of the memory, used for semantic search and retrieval)
 - embedding_model (NULLABLE, the model used to generate the embedding vector)

### collective_memory_holders table
 - memory_id (foreign key to collective_memory.memory_id)
 - confidence (a number between 0 and 1, representing how confident the character is about this memory or belief)
 - acquired_from (another character's id or NULL for personal experience or discovery)
 - learned_time (the time when the character learned this memory or belief, a number representing the timestamp)
 - level (a number between 1 and 5, representing how long the memory holds for, we start at high levels because this is long term memory)
