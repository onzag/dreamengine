# Multi Dimensional Bonds

After too much refactoring, a system of multi dimensional bonds was created to define relationships; the standard system (as the time of the writting) represents 9 dimensions of a relationship, some of which support negative values, and some which are only positive. The system is designed to be extensible, so different bond systems can be created and used in the engine depending on the application to generate any potential personality.

It is important to know that a character in dreamengine is made of two main components, "personality" and "memory". The bond system forms part of the personality of a character and it is the primary trait that defines how they behave in social scenarios.

## Bonds are directional

A character bond is directional, meaning that the bond from character A to character B is not necessarily the same as the bond from character B to character A. This allows for differences in perception and interpretation of relationships between characters, which can lead to more complex and realistic interactions.

The bond is therefore retrieved from the character "towards" another character, and then you get the bond value (or the list of bond values) from that character to the other character. The bond is not a property of the relationship itself, but rather a property of the character's perception of that relationship.

Bonds often contain some metadata about the relationship, such as what they know the other character as (their name, nickname, title, etc...), what they think their gender is, and basic small things. This sort of "memory" information is one of those that exists outside of the "mind memory", and can generate confusion if it doesn't align.

## Example of a bond value

```js
{
    // this is id of that character that the bond is towards
    "towards": "character-0",
    "knowsAs": [
        // the character knows the other character under the name of "Mara", and this is the primary name they know them as
        {
            "name": "Mara",
            "primary": true
        }
    ],
    // this is the bond value of the system, each system can track different thing, this is but the standard
    "bondValue": {
        // they are overall in friendly terms
        "bond": 28,
        // they think they are competent
        "competence": 42,
        // they don't see them as a creep
        "creep": 0,
        // they think they are honest and have no malicious intent
        "maliciousness": -12,
        // they have no romantic feelings towards them
        "romance": 0,
        // they don't have a stranger bond value
        "stranger": 0,
        // they don't see them as a stranger
        "isStranger": 0,
        // they trust them quite a bit
        "trust": 32,
        // they see them as mostly independent
        "caretaker": 5
    },
    // the gender they think the other character is, this is not necessarily the same as the character's actual gender, but rather what they perceive it to be
    "seesAsGender": {
        // the origin
        "origin": "perception",
        // the gender they perceive the other character to be
        "genderAppearance": "female",
        // the sex they perceive the other character to be
        "sex": "female",
        // the pronouns they will use
        "pronouns": "female"
    },
    // a family relationship
    "seesAsFamilyRelation": null,
    // they think they are in the human tier, as strong as a human
    "believedTier": "human",
    // they don't think the other character is dead
    "believesDead": false,
    // when the bond was created, this is the timestamp of when it was created
    "createdAt": {
        "time": 1735689600000,
        "hourOfDay": 0,
        "minuteOfHour": 0,
        "dayOfWeek": 3,
        "dayOfMonth": 1,
        "monthOfYear": 1,
        "year": 2025
    },
    // accumulated shifts  are used to track changes in the bond over time
    "accumulatedShifts": [],
    // accumulated learnings are used to track what the character has learned about the other character over time, these are "important" core statements, not simple memories
    "accumulatedLearnings": []
}
```

