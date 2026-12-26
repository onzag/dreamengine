# The Observer Past and Present

DreamEngine uses the concept of an observer to keep track of the events that occur in the story. For a given location, characters are observed; the user is the centerpoint character that is observed by the observer. Every character that the user "converses" with becomes part of the observation.

Any other character is in the unobserved state, and therefore runs in the "wander" mode (which will be explained later).

Observed characters are the ones that have LLM powers and are able to interact using communication with the LLM. Unobserved characters are not able to interact with the LLM and accumulate potential events that will be processed when they become observed again, therefore their past has not been realized.