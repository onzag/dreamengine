# Space and Time

DreamEngine simulates both space and time, due to constraints and optimization; it splits the world into deemed locations and location slots.

Time flows forwards (and always forwards) each time a character takes an action, speaks, or narration takes place from the Story Master. The time is tracked in milliseconds internally (however in practice only seconds are used).