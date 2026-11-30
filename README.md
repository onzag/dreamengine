# WildReality DreamEngine (WIP)

> [!NOTE]
> This is a work in progress, and is not yet ready for production use; the client runs; the roadmap requires at least 1 more year of active development to reach a stable release.

AI Simulation Engine created based on the RStory prototype, now written as an electron app that can be used to evolve multiple AI agents in a shared simulated reality each one with a simulated mind and body, that can interact with each other and the world, possesses simulated emotions, and has the capacity to evolve over time.

Created as a LLM Roleplay and Simulation engine, but considerably more advanced than thin LLM clients.

<img width="891" height="596" alt="image" src="https://github.com/user-attachments/assets/66f56520-d07c-4ab2-943d-eb7cca31d8bd" />

## Differences from Kobold / SillyTavern; DreamEngine is an Engine, not a Client

DreamEngine is made as a LLM Roleplay Simulation engine, not as a simple method to interact with language models; therefore it is considerably more advanced than thin LLM clients that set up character cards.

As a content creator or developer, you create your own worlds, characters and items with as much fidelity as you want.

The name DreamEngine is not merely a name, it is indeed akin a small RPG game engine with lifecycles, that orchestate using a LLM to mantain an internal game state, therefore:

### Item Persistance
If you head to a simulated location, and pick up an item and place it on a table; then come back after 10000 messages, the item will still be right where you left it, unless someone else moved it.

### Character Evolvement
Characters have an extremely complex bond system that can cause them to evolve differently, depending on their behaviour, not only towards the user but towards the other characters.

The strength of a bond with a character causes them to build relationships, that change over time; and how they change is fully customizable.

### The User is a Character
From the Engine Perspective, the user is also a character; they are not trated any specially than the others, the user is not the main character and does not dictate the rules.

### Story Rules
A sci-fi world does not allow magic, you are not strong enough to carry an item, you cannot beat the dragon, etc... these are all rules that can be set up in the story, and the characters will abide by them, they will not do things that are not allowed in the story, and they will not do things that they are not strong enough to do.

The world can be as realistic or as fantastic as it is defined to be, pursuing hyper-realism or fantasy realms is up to the developer.

### Characters have traits, states and triggers
Characters are a complex dynamic of traits, hidden mental and emotional states and triggers (reactions to the environment); that cause them to behave a certain way, since a script can also define these, a character can be constructed of many imported traits, states and triggers; or otherwise fully customized.

The level of customization of the behaviour of a character is virtually endless, and because it doesn't consume attention in the final execution; a character can be absurdly complex, even, and it will not affect quality of the output.

### Characters experience the world individually
Each character experiences the world in their own way, they have their own perspective and knowledge and even remember events differently.

### Perspective
Perspective is the internal system that keeps track of what a character knows and doesn't know as well as their individual reality; each character has a evolving perspective along their simulated cognition, and the user is also a character with their own perspective.

### Space and Time
Space and time are simulated, therefore characters can be in different locations and experience different events at the same time, and they will not know what happens in other locations unless they are present or someone tells them.

### Observer
The world is observed by the user and directed by the story master; when a user is not present or is not observing a location, event or character; the world evolves as a series of potential events; once the observer (the user) interacts with another character, their past will be generated to make sense of its current present and all other past events; as before that they existed as a series of potentials (the wander mode).

The wander system is highly complex, and is inspired by the concept of quantum mechanics, where a particle exists as a series of potentials that are observed and collapsed into a single reality by the observer. However wander is not a quantum simulation, but merely an optimization mechanism, and within DreamEngine it is called "wander".

### Collective Mind
The collective mind is a shared memory system that allows characters to share memories and knowledge with each other, this plays a huge role in wander mode; and it is generated based on an embedding system and a NLI classifier into a database, characters can query this database to their own knowledge and perspective, and it is used to determine what a character knows and doesn't know, and what they can infer from their own knowledge and perspective.

This removes omniscience from the characters and allows them to answer "I don't know", as well as have disagreements and different views of reality.

### No Omniscience
Characters do not have omniscience, that includes you, the user. Things that happen when a character is not present are simply unknowable by such character.

### Virtually Endless Context Size
The context is automatically resized as the story flows, DreamEngine uses a Dynamic exponential resizing context that keeps the story fresh and limits repetition by itself.

### Power Scaling
Builtin base and extendable power scaling system means you cannot just solo a universe by default, not even if you believe in yourself.

### Social Simulation
The social simulation is highly complex and detailed, characters have their own social lives, they can have relationships with each other, they can have friends and enemies, and they evolve independently of observation.

This is done by the wander system.

### Works with any underlying model
So as long as it is compatible with the inner infrastructure, Llama, Mistral, GLM, etc...

### Capable of Explicit Behaviour
Capable of being explicit, capable of being conditionally explicit too; you may need to build bonds and relationships first or otherwise you will destroy your relationship, the conditional nature means characters can respond very negatively to improper advances, highly realistic, the 2nd axis of the bond system is often used for romantic/sexual advances with characters and determines what is and isn't possible.

### Enforced World Layout
The world is defined granulary, every item, every location, every character position, place, posture, etc... is determined, and the characters will abide by it.

### Volume and Weight
The world is physical, therefore items have weight and volume, characters have strength and carrying capacity, and the world behaves accordingly.

### And More
The engine behaviour is fully customizable via scripting, after all; entire verses can be coded. The engine only shines then, it is meant as a world simulator not as a simple roleplay engine.

You can have missions, events, quests, etc... the world is your oyster.

## The Value Of Consistency

DreamEngine is a simulation engine that tries to mantain as much consistency as it computationally can achieve, it doesn't rely merely of prompts and context to achieve consistency but use highly complex behaviour dynamics to keep track of the world.

This can make the engine slower than systems that merely manage context, relying on Lorebooks or other methods to keep track of the world state.

The engine therefore excels at situations where a simulation is what is required and complex consistent behaviour is the aim of the game.

For example:
 - Patient disease progression simulation.
 - Emergency response training simulation.
 - Social Simulation.
 - Sales and marketing simulation.

Since the behaviour can be designed to be arbitrary, it can do as much of a fantasy realm as it can do a realistic one.

The engine can later be modded to provide a specific look, feel or theme; however it prides itself on being a simple roleplay gamified engine for these purposes as it helps much more the interactivity and immersion of the user.

## Key Considerations

### Extra Inference

DreamEngine quite often uses the LLM to keep track of the characters and their states, while some of the features are analyzed using heuristic, others come from LLM analysis, therefore, with very small models with low reasoning, DreamEngine can corrupt its own state; while this won't break the flow, the Simulation might become inconsistent.

The extra inference also costs many input tokens, while it is mostly mere yes/no questions, this can cause the model to take its time before it actually updates the game state. This means that DreamEngine works best with models that are at least 120B+ parameters. It will still work with smaller models, but the output might be of less quality.

The more characters and the more things at a location at once, the more it costs, and the slower the simulation runs.

### Scripting

DreamEngine ditches the concept of character cards, it's just not how it works, instead characters, worlds and items are all scripts; everything is a script, scripts are first class citizens of the engine.

Written in simple JavaScript, these are sandboxed scripts that run during LLM playthroughs to affect the game state and therefore the world behaviour.

Character cards are simply not compatible, so they cannot be reused.

On the other hand, the behaviour characters can display with DreamEngine scripting system is arbitrary and highly rich and complex, even in weaker LLM models (even in those that fail at keeping track of the world state), therefore the behaviour is rich and complex.

Character can be made to age, mature, change depending on circumstances, etc... the sky is the limit.

Because the system is not attention based, it doesn't consume tokens.

## Local Servers

For local servers check out vllm or Llama.cpp and deploy and openAI compatible API server, then point the engine to it.

It is important to have grammar enabled in the server, as the engine uses grammar to keep track of the world state and the characters.

## Prebuilt Electron App

## Initialaization

### Electron App

`npm run start` to start an electron app with the engine

### Web Version

`npm run web` to start a web version of the engine, it requires the optional dependencies to be installed, the web version creates a single user, secure server that runs in the browser and can be connected to by other clients, it is meant for sharing an instance of the engine, all the files are hosted on the host machine and can be accessed via a web browser.
