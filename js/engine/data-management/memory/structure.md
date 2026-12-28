# Memory Structure Draft

## Structure of the collective memory

### collective_memory table
 - memory_id (unique identifier for the memory, can be a simple number)
 - memory_type (`belief`, `event`, `biography`, or `recap`)
 - content_raw (the raw content of the memory, {{char}} can be used to refer to the character themself)
 - concept_tags (concepts described by a belief, or an empty array for all other types)
 - tags (Array of strings, tags for the memory, e.g. "apple", "cat", "dog", etc.)
 - involved_characters (Array of character IDs, the characters involved in this memory, can be empty)
 - embedding_vector (NULLABLE, the embedding vector of the memory, used for semantic search and retrieval)
 - embedding_model (NULLABLE, the model used to generate the embedding vector)
 - rareness (a number between 0 and 1, representing how rare or unique the memory is, with 1 being very rare and 0 being common)
 - intelligence (a number between 0 and 1, representing how intelligent one needs to acquire this memory, with 1 being very intelligent and 0 being understandable by anyone)
 - happened_time (optional event or recap timestamp in Unix seconds, exposed as `happenedTime` with type `DETimeDescription`)
 - relative_happened_time (optional event or recap offset in whole seconds, exposed as `relativeHappenedTime`. Zero means simulation start, and negative values mean before the start. For example, -3723 is displayed as 1 hour, 2 minutes, 3 seconds before simulation start. An event can have either time field or neither.)

Events, biographies and recaps support dynamic character generation. An event describes a character's experience in the world at a given time. A biography describes origins or backstory and can branch as a shared biography is updated for individual characters. A recap describes a specific past memory held by a character or group and requires one absolute or relative time. Biographies have no timing. Both biographies and recaps omit locations and use an empty array for involved characters.

### collective_memory_holders table
 - memory_id (foreign key to collective_memory.memory_id)
 - confidence (a number between 0 and 1, representing how confident the character is about this memory or belief)
 - acquired_from (another character's id or NULL for personal experience or discovery)
 - learned_time (the time when the character learned this memory or belief, in Unix seconds)
 - level (a number between 1 and 5, representing how long the memory holds for, we start at high levels because this is long term memory)

### TODO keep in mind

distortion likelihood a property of a character to distort content, also to a character not to be clear enough and give distorted information at the collective memory level, mostly for event transfer but also other things. using BERT masking.
