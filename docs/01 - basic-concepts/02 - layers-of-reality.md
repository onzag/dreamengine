# Layers of Reality

In every conversation fragment an agent generates, there are 4 realities that are present.

To make an example, let's imagine the following situation, let's make several examples (there are realistic scenarios for the engine to generate):

1. Alice and Bob, where both are native speakers of the same language and have just met each other (Bob knows Alice's name but Alice's doesn't know Bob's name).
2. Peter and Hank, where Hank is partially deaf.
3. Kim and Olivia, where Kim is not a native speaker of Olivia's language and partially understands.
4. John and Sarah, where Sarah is schizophrenic and having a psychotic episode.
5. Mark and Lisa, where Lisa is a dog that is completely blind.

DreamEngine layers the reality of a character in something called the "perspective".

## Story Master Perspective - Superobjective Reality

In the code, you will rarely get to fetch the superobjective reality of a character's story, however it exists as the combination of all objective realities of all the characters in the storyline of a given character. It is the "story master" perspective, the real user, also called "God's perspective" because it holds all the information. We will now define the superobjective reality of the characters in the examples above, which will help to understand the concept of superobjective reality in the engine.

1. Alice and Bob:
   - superobjective reality of Alice and Bob:

     > `<character-0:Bob>` (thinking): I should probably tell `<character-1:Alice>` about the surprise party that we have prepared for the boss. (not perceived by `<character-1:Alice>`)\
     > `<character-0:Bob>`: Hey `<character-1:Alice>`, I have something to tell you about a surprise party...\
     > `<character-1:Alice>` (thinking): Why is `<character-0:this guy>` telling me about a surprise party? I don't even know `<character-0:him>` that well. Maybe `<character-0:he>` is trying to impress me or something. (not perceived by `<character-0:Bob>`)\
     > `<character-1:Alice>`: Oh, really? \*`<character-1:Alice>` tells `<character-0:Bob>` while fidgeting nervously\* whose surprise party is it? (Keep in mind `<character-1:Alice>` recognizes `<character-0:Bob>` as <character-0:Stranger>)

2. Peter and Hank:
   - superobjective reality of Peter and Hank:

     > `<character-0:Peter>`: Hey `<character-1:Hank>`, how's it going? (Perceived by `<character-1:Hank>` as: [inaudible], how's [inaudible]?)\
     > `<character-1:Hank>` (thinking): I think `<character-0:he>` said something about going to the movies, but I'm not sure. Maybe I should ask `<character-0:him>` to repeat it. (not perceived by `<character-0:Peter>`)\
     > `<character-1:Hank>`: Sorry `<character-0:Peter>`, could you repeat that? I didn't catch what you said.

3. Kim and Olivia:
   - Superobjective reality of Kim and Olivia:

     > `<character-0:Olivia>` (in language: german): Hi `<character-1:Kim>`, how are you doing today? (perceived by `<character-1:Kim>` as: [german speech] `<character-1:Kim>`, how [german speech] doing [german speech] [question])\
     > `<character-1:Kim>` (thinking): Ugh? is `<character-0:she>` asking how am I doing today?...\
     > `<character-1:Kim>`: Sorry `<character-0:Olivia>`, my German isn't very good, could you repeat that in English?

4. John and Sarah:
   - Superobjective reality of John and Sarah:

     > `<character-0:John>`: Hey `<character-1:Sarah>`, how's it going?\
     > `<null:Jose>` (auditory hallucination of `<character-1:Sarah>`): Don't listen to `<character-0:him>`, `<character-0:he>`'s trying to trick you! You need to stay away from `<character-0:him>`! (not perceived by `<character-0:John>`)\
     > `<character-1:Sarah>` (thinking): Wait, what is `<character-0:he>` saying? I don't trust `<character-0:him>`, maybe `<character-0:he>`'s trying to hurt me. I need to be careful. (not perceived by `<character-0:John>`)\
     > `<character-1:Sarah>`: I'm sorry `<character-0:John>`, I don't feel comfortable talking to you right now. Maybe we can talk later.

5. Mark and Lisa:
   - superobjective reality of Mark and Lisa:

     > `<character-0:Mark>`: Hey `<character-1:Lisa>`, who is a good girl? Do you want to go for a walk? \*`<character-0:Mark>` waves a leash in front of `<character-1:Lisa>`\* (perceived by `<character-1:Lisa>` as: [human speech] [question] [human speech] [question] \*`<character-1:Lisa>` smells a leash in front of `<character-1:her>`\*)\
     > `<character-1:Lisa>`: [Woof!] \*`<character-1:Lisa>` wags `<character-1:her>` tail\*

## Objective Reality - Character's Reality

This is the reality of a character once the information has been filtered through the character's unique perspective.

It includes only the information they directly received, and whatever their senses made them perceive and nothing else. It therefore does not include assumptions of what the other character might have perceived or thought, only their own objective reality is included.

1. Alice and Bob:
   - Objective reality of Alice:

     > `<character-0:Stranger>`: Hey `<character-1:Alice>`, I have something to tell you about a surprise party...\
     > `<character-1:Alice>` (thinking): Why is `<character-0:this guy>` telling me about a surprise party? I don't even know `<character-0:him>` that well. Maybe `<character-0:he>` is trying to impress me or something.\
     > `<character-1:Alice>`: Oh, really? \*`<character-1:Alice>` tells `<character-0:Stranger>` while fidgeting nervously\* whose surprise party is it?

   - Objective reality of Bob:

     > `<character-0:Bob>` (thinking): I should probably tell `<character-1:Alice>` about the surprise party that we have prepared for the boss.\
     > `<character-0:Bob>`: Hey `<character-1:Alice>`, I have something to tell you about a surprise party...\
     > `<character-1:Alice>`: Oh, really? \*`<character-1:Alice>` tells `<character-0:Bob>` while fidgeting nervously\* whose surprise party is it?

2. Peter and Hank:
   - Objective reality of Peter:

     > `<character-0:Peter>`: Hey `<character-1:Hank>`, how's it going?\
     > `<character-1:Hank>`: Sorry `<character-0:Peter>`, could you repeat that? I didn't catch what you said.

   - Objective reality of Hank:

     > `<character-0:Peter>`: Hey `<character-1:Hank>`, how's it going? (Perceived by `<character-1:Hank>` as: [inaudible], how's [inaudible]?)\
     > `<character-1:Hank>` (thinking): I think `<character-0:he>` said something about going to the movies, but I'm not sure. Maybe I should ask `<character-0:him>` to repeat it.\
     > `<character-1:Hank>`: Sorry `<character-0:Peter>`, could you repeat that? I didn't catch what you said.

3. Kim and Olivia:
   - Objective reality of Kim:

     > `<character-0:Olivia>` (in language: german, which `<character-1:Kim>` partially understands): Hi `<character-1:Kim>`, how are you doing today? (perceived by `<character-1:Kim>` as: [german speech] `<character-1:Kim>`, how [german speech] doing [german speech] [question])\
     > `<character-1:Kim>` (thinking): Ugh? is `<character-0:she>` asking how am I doing today?...\
     > `<character-1:Kim>`: Sorry `<character-0:Olivia>`, my German isn't very good, could you repeat that in English?

   - Objective reality of Olivia:

     > `<character-0:Olivia>` (in language: german): Hi `<character-1:Kim>`, how are you doing today?\
     > `<character-1:Kim>`: Sorry `<character-0:Olivia>`, my German isn't very good, could you repeat that in English?

4. John and Sarah:
   - Objective reality of John:

     > `<character-0:John>`: Hey `<character-1:Sarah>`, how's it going?\
     > `<character-1:Sarah>`: I'm sorry `<character-0:John>`, I don't feel comfortable talking to you right now. Maybe we can talk later.

   - Objective reality of Sarah:

     > `<character-0:John>`: Hey `<character-1:Sarah>`, how's it going?\
     > `<null:Jose>` (auditory hallucination of `<character-1:Sarah>`): Don't listen to `<character-0:him>`, `<character-0:he>`'s trying to trick you! You need to stay away from `<character-0:him>`!\
     > `<character-1:Sarah>` (thinking): Wait, what is `<character-0:he>` saying? I don't trust `<character-0:him>`, maybe `<character-0:he>`'s trying to hurt me. I need to be careful.\
     > `<character-1:Sarah>`: I'm sorry `<character-0:John>`, I don't feel comfortable talking to you right now. Maybe we can talk later.

5. Mark and Lisa:
   - Objective reality of Mark:

     > `<character-0:Mark>`: Hey `<character-1:Lisa>`, who is a good girl? Do you want to go for a walk? \*`<character-0:Mark>` waves a leash in front of `<character-1:Lisa>`\*\
     > `<character-1:Lisa>`: [Woof!] \*`<character-1:Lisa>` wags `<character-1:her>` tail\*

   - Objective reality of Lisa:

     > `<character-0:Mark>`: Hey `<character-1:Lisa>`, who is a good girl? Do you want to go for a walk? \*`<character-0:Mark>` waves a leash in front of `<character-1:Lisa>`\* (perceived by `<character-1:Lisa>` as: [human speech] [question] [human speech] [question] \*`<character-1:Lisa>` smells a leash in front of `<character-1:her>`\*)\
     > `<character-1:Lisa>`: [Woof!] \*`<character-1:Lisa>` wags `<character-1:her>` tail\*

## Perceived Reality - Character's Perception

This is the reality of a character once the information has been filtered through the character's unique perspective and analyzed by the way the senses operate with them. Note the small changes between perceived and objective.

There is zero information of the raw unfiltered objective reality in this layer. Only information interpreted by the character's perspective is available here.

1. Alice and Bob:
   - Perceived reality of Alice:

     > `<character-0:Stranger>`: Hey `<character-1:Alice>`, I have something to tell you about a surprise party...\
     > `<character-1:Alice>` (thinking): Why is `<character-0:this guy>` telling me about a surprise party? I don't even know `<character-0:him>` that well. Maybe `<character-0:he>` is trying to impress me or something.\
     > `<character-1:Alice>`: Oh, really? \*`<character-1:Alice>` tells `<character-0:the stranger>` while fidgeting nervously\* whose surprise party is it?

   - Perceived reality of Bob:

     > `<character-0:Bob>` (thinking): I should probably tell `<character-1:Alice>` about the surprise party that we have prepared for the boss.\
     > `<character-0:Bob>`: Hey `<character-1:Alice>`, I have something to tell you about a surprise party...\
     > `<character-1:Alice>`: Oh, really? \*`<character-1:Alice>` tells `<character-0:Bob>` while fidgeting nervously\* whose surprise party is it?

2. Peter and Hank:
   - Perceived reality of Peter:

     > `<character-0:Peter>`: Hey `<character-1:Hank>`, how's it going?\
     > `<character-1:Hank>`: Sorry `<character-0:Peter>`, could you repeat that? I didn't catch what you said.

   - Perceived reality of Hank:

     > `<character-0:Peter>`: [inaudible], how's [inaudible]?\
     > `<character-1:Hank>` (thinking): I think `<character-0:he>` said something about going to the movies, but I'm not sure. Maybe I should ask `<character-0:him>` to repeat it.\
     > `<character-1:Hank>`: Sorry `<character-0:Peter>`, could you repeat that? I didn't catch what you said.

3. Kim and Olivia:
   - Perceived reality of Kim:

     > `<character-0:Olivia>` (in language: german, which `<character-1:Kim>` partially understands): [german speech] `<character-1:Kim>`, how [german speech] doing [german speech] [question]\
     > `<character-1:Kim>` (thinking): Ugh? is `<character-0:she>` asking how am I doing today?...\
     > `<character-1:Kim>`: Sorry `<character-0:Olivia>`, my German isn't very good, could you repeat that in English?

   - Perceived reality of Olivia:

     > `<character-0:Olivia>` (in language: german): Hi `<character-1:Kim>`, how are you doing today?\
     > `<character-1:Kim>`: Sorry `<character-0:Olivia>`, my German isn't very good, could you repeat that in English?

4. John and Sarah:
   - Perceived reality of John:

     > `<character-0:John>`: Hey `<character-1:Sarah>`, how's it going?\
     > `<character-1:Sarah>`: I'm sorry `<character-0:John>`, I don't feel comfortable talking to you right now. Maybe we can talk later.

   - Perceived reality of Sarah:

     > `<character-0:John>`: Hey `<character-1:Sarah>`, how's it going?\
     > `<null:Jose>`: Don't listen to `<character-0:him>`, `<character-0:he>`'s trying to trick you! You need to stay away from `<character-0:him>`!\
     > `<character-1:Sarah>` (thinking): Wait, what is `<character-0:he>` saying? I don't trust `<character-0:him>`, maybe `<character-0:he>`'s trying to hurt me. I need to be careful.\
     > `<character-1:Sarah>`: I'm sorry `<character-0:John>`, I don't feel comfortable talking to you right now. Maybe we can talk later.

5. Mark and Lisa:
   - Perceived reality of Mark:

     > `<character-0:Mark>`: Hey `<character-1:Lisa>`, who is a good girl? Do you want to go for a walk? \*`<character-0:Mark>` waves a leash in front of `<character-1:Lisa>`\*\
     > `<character-1:Lisa>`: [Woof!] \*`<character-1:Lisa>` wags `<character-1:her>` tail\*

   - Perceived reality of Lisa:

     > `<character-0:Mark>`: [human speech] [question] [human speech] [question] \*`<character-1:Lisa>` smells a leash in front of `<character-1:her>`\*\
     > `<character-1:Lisa>`: [Woof!] \*`<character-1:Lisa>` wags `<character-1:her>` tail\*

## Lyrical Reality - Linguistic Sugar

Lyrical reality (or the lyrical layer) is a reality of a character from the point of view of the reader of a novel that reads in the perspective of that given character. It is basically linguistic sugar that is added on top with hyperbolic and poetic language to make the story more interesting and engaging for the reader.

Because lyrical reality is a literary device and only affects narration (which we didn't have much of in our examples), we will only make one example of it.

1. Alice and Bob:
   - Lyrical reality of Alice:

     > `<character-0:Stranger>`: Hey `<character-1:Alice>`, I have something to tell you about a surprise party...\
     > `<character-1:Alice>` (thinking): Why is `<character-0:this guy>` telling me about a surprise party? I don't even know `<character-0:him>` that well. Maybe `<character-0:he>` is trying to impress me or something.\
     > `<character-1:Alice>`: Oh, really? \*`<character-1:Alice>` tells `<character-0:the stranger>` as `<character-1:her>` hands tremble with such nervousness that the words almost escape `<character-1:her>` lips in a soft whisper of the little girl `<character-1:she>` once was\* whose surprise party is it?

# The user lives in the Lyrical Layer

The player operates at the lyrical level, because in DreamEngine the user is a character as well, and NOT the story master. The user has their own perspective and their own subjective reality which means they can also be under the effects of hallucinations, delusions, and other mental states that can affect their perception of reality. They can also be a dog and not understand human language, be deaf, blind, not know a language and be unable to talk, etc... as promised in the Readme, dreamengine does not give the user any special status.

For performance reasons the lyrical layer is only calculated to the user and the party, and not to another characters; as calculating the lyrical layer is yet another LLM operation and we don't need to do this for every character in the observation.