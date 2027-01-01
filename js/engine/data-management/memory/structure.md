# Memory Structure Draft

## Structure of the collective memory

### collective_memory table
 - memory_id (unique identifier for the memory, can be a simple number)
 - memory_type (`belief`, `species-belief`, `event`, `biography`, `recap`, `species-contact`, or `item-contact`)
 - content_raw (memory text with optional {{char}} references, or a numeric encounter count for contacts)
 - concept_tags (belief concepts, exactly one species or item name for a contact, or an empty array for other types)
 - tags (Array of strings, tags for the memory, e.g. "apple", "cat", "dog", etc.)
 - involved_characters (Array of character IDs, the characters involved in this memory, can be empty)
 - embedding_vector (NULLABLE, the embedding vector of the memory, used for semantic search and retrieval)
 - embedding_model (NULLABLE, the model used to generate the embedding vector)
 - rareness (a number between 0 and 1, representing how rare or unique the memory is, with 1 being very rare and 0 being common)
 - intelligence (NULL for contacts, otherwise the intelligence required to acquire this memory from 0 to 1)
 - happened_time (optional event, contact or recap timestamp in Unix seconds, exposed as `happenedTime` with type `DETimeDescription`)
 - relative_happened_time (optional event, contact or recap offset in whole seconds, exposed as `relativeHappenedTime`. Zero means simulation start, and negative values mean before the start. Events and contacts can have either time field or neither.)

A contact records how many times a character encountered the species or item named in its single concept tag. Item contacts use the exact item name across copies. A belief tagged with that name or `item:<name>` indicates the character knows the name. Store the count as a numeric string in `content`. Blank or invalid values count as one encounter. Tags, involved characters, location ID, location slot ID and location name can describe the circumstances. The fraction of characters who experienced these encounters is `1 - rareness`.

A `species-belief` uses the same fields as a `belief` and records knowledge about other characters' species. A concept tag matching the exact species name indicates that the character knows that name.

Events, biographies and recaps support dynamic character generation. An event describes a character's experience in the world at a given time. A biography describes origins or backstory and can branch as a shared biography is updated for individual characters. A recap describes a specific past memory held by a character or group and requires one absolute or relative time. Biographies have no timing. Both biographies and recaps omit locations and use an empty array for involved characters.

### collective_memory_holders table
 - memory_id (foreign key to collective_memory.memory_id)
 - confidence (a number between 0 and 1, representing how confident the character is about this memory or belief)
 - acquired_from (another character's id or NULL for personal experience or discovery)
 - learned_time (the time when the character learned this memory or belief, in Unix seconds)
 - level (a number between 1 and 5, representing how long the memory holds for, we start at high levels because this is long term memory)

### TODO keep in mind

distortion likelihood a property of a character to distort content, also to a character not to be clear enough and give distorted information at the collective memory level, mostly for event transfer but also other things. using BERT masking.
