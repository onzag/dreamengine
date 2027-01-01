const fss = await importScript("@bond-systems", "full-standard-bond-system");
const stdapp = await importScript("@std", "standard-app");

engine.exports = {
    type: "characters",
    description: "A friendly robot for testing purposes.",
    language: "en",
    exposeCharacters: stdapp.buildCharacterExpose({
        "Dema": {
            details: {
                age: 5,
                gender: "ambiguous",
                sex: "none",
                height: 175,
                weight: 70,
                species: "robot",
                speciesType: "humanoid",
            },
            scriptGivenId: "@characters/dema-basic/Dema",
            metadata: {
                "@worlds/simple-lunar-station/belongs-to": true,
                "@bond-systems/full-standard-bond-system/uses": true,
            },
        },
    }),
    async initialize(DE) {
        const { formatCharacterName, formatPronoun, formatPossessive, formatObjectPronoun, formatReflexive } = DE.utils.templates;
        /** @type {FSSDefinition} */
        const baseline = {
            description: { general: "", believesDead: "" },
            noticesThemInACrowd: () => false,
            openToSocialInteractions: () => ({ open: "maybe", reason: null, elaborate: null }),
            openToAffection: () => ({ open: "maybe", reason: null, elaborate: null }),
            openToIntimateAffection: ({ char }) => ({ open: "strongly not", reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} experiences affection as platonic and finds romantic contact uncomfortable.`, elaborate: null }),
            openToSex: ({ char }) => ({ open: "strongly not", reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} experiences no sexual desire.`, elaborate: null }),
            proneToInitiatingSocialInteractions: () => [],
            proneToInitiatingAffection: () => [],
            proneToInitiatingIntimateAffection: () => [],
            proneToInitiatingSex: () => [],
        };

        await DE.utils.characters.newCharacter(fss.setup(DE, {
            memorySystem: {
                interactions: {
                    speciesBecomesCommonAfterNInteractions: 50,

                    selfSpeciesUnknownNameCuriosityResponse: (info) => `Because ${DE.utils.templates.formatPronoun([info.char], info.char)} has no idea what ${DE.utils.templates.formatPronoun([info.char], info.char)} even is and where ${DE.utils.templates.formatPronoun([info.char], info.char)} comes from, ${DE.utils.templates.formatPronoun([info.char], info.char)} is therefore curious about it and wants to know more about what they are and what they are called and will ask anyone if they know more`,
                    sameSpeciesUnknownNameCuriosityResponse: (info) => `Since ${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has no idea what ${DE.utils.templates.formatPronoun([info.char], info.char)} even is and where ${DE.utils.templates.formatPronoun([info.char], info.char)} comes from, he ponders what information ${DE.utils.templates.formatCharacterName(info.other, info.char, { type: "definite", capitalize: true })} can provide about what they are and what they are called`,
                    speciesUnknownNameCuriosityResponse: (info) => `Since ${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has no idea what ${DE.utils.templates.formatCharacterName(info.other, info.char, { type: "definite", capitalize: true })} is, he will ask what they are and what they are called`,

                    selfSpeciesKnownNameCuriosityResponse: (info) => `Regardless ${DE.utils.templates.formatPronoun([info.char], info.char)} is still curious about what they even are and where they come from, and will ask anyone if they know more`,
                    sameSpeciesKnownNameCuriosityResponse: (info) => `Regardless ${DE.utils.templates.formatPronoun([info.char], info.char)} is still curious about what they even are and where they come from, and will ask ${DE.utils.templates.formatCharacterName(info.other, info.char, { type: "definite", capitalize: true })} if they know more`,
                    speciesKnownNameCuriosityResponse: (info) => `Out of respect, ${DE.utils.templates.formatPronoun([info.char], info.char)} will be wary of asking ${DE.utils.templates.formatCharacterName(info.other, info.char, { type: "definite", capitalize: true })} too many questions but from time to time the curiosity will get the better of them and they will point out curiosities of their species or ask questions about such curiosities`,

                    // no such curiosity responses for now, but they can be added later if needed
                    missingOwnNameCuriosityResponse: "",

                    selfSpeciesFirstContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has no idea what he himself even is and where he comes from.`,
                    selfSpeciesSubsequentEarlyContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has gotten only slightly used to the fact they are a${info.char.species.startsWith('a') ? 'n' : ''} ${info.char.species} and the fact they are one and finds it perplexing.`,
                    selfSpeciesSubsequentLaterContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has gotten used to the fact they are a${info.char.species.startsWith('a') ? 'n' : ''} ${info.char.species} and the fact they are one and is now more comfortable with it.`,
                    anySpeciesFirstContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has never seen a ${info.other.species} before and in fact they have never seen any other creature ever before and is utterly bewildered by the nature of existence.`,
                    sameSpeciesFirstContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has never seen another ${info.other.species} before and ponders why they are the same.`,
                    sameSpeciesSubsequentEarlyContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has gotten only slightly used to the species of ${info.other.species} and the fact they are also one but still finds it perplexing.`,
                    sameSpeciesSubsequentLaterContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has gotten used to the species of ${info.other.species} and the fact they are also one and is now more comfortable with it.`,
                    speciesFirstContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has never seen a ${info.other.species} before and is unsure how to react.`, 
                    speciesSubsequentEarlyContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} remains unsure about the ${info.other.species}`,
                    speciesSubsequentLaterContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has learned to recognize and understand the ${info.other.species}`,
                    itemBecomesCommonAfterNInteractions: 20,
                    itemFirstContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has never seen a ${info.item} and has no idea what it was and is curious`,
                    itemSubsequentEarlyContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has seen a ${info.item} before and is starting to recognize it.`,
                    itemSubsequentLaterContact: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has seen a ${info.item} before and is becoming more familiar with it.`,
                    noMemories: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has no memories of any past events, history of experiences. They will become distressed about the nature of their existence and question what they are, where they are and what is happening. Override any other action they were supposed to take.`,
                    fewMemories: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has very few memories of past events, history of experiences. They feel calmer now but remain deeply confused about the nature of their existence.`,
                    noMemoriesButBond: (info) => {
                        const bond = DE.utils.bonds.getBondTowards(info.char, info.other);
                        const knowsTheirName = bond.knowsAs.find((k) => !k.nickname);
                        const knowsTheirNickname = bond.knowsAs.find((k) => k.nickname);

                        const whatDoTheyKnow = knowsTheirName ? `their name is ${knowsTheirName.name}` : knowsTheirNickname ? `their nickname is ${knowsTheirNickname.nickname}` : "nothing";

                        return `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} has no memories about ${DE.utils.templates.formatCharacterName(info.other, info.char, { type: "definite" })}${knowsTheirName ? " yet somehow by some odd and confusing means they know " + whatDoTheyKnow : ""}. They seem to know this character and are confused about why they have no memories of them yet they know them.`
                    },
                },
            },
            metadata: stdapp.buildCharacterMetadata({
                assets: {
                    neutral: "@assets/characters/dema-basic/profile",
                },
                sounds: {},
            }),
            initialLanguages: [
                {
                    fluency: 1,
                    name: "english",
                    native: true,
                    sign: false,
                    recognized: true,
                },
            ],
            // dema language adquisition rate is absurd, him being a robot
            languageAdquisitionRate: 0.01,
            script: engine.script,
            deductiveness: 0.8,
            inquisitiveness: 0.9,
            speculativeness: 0.9,
            deafness: "no",
            // big number for testing purposes
            thinkBeforeAct: 1,
            attention: 1,
            clothing: "custom",
            name: "Dema",
            unknownName: "Robot",
            unknownSelfName: "Unnamed Robot",
            startsWithoutName: false,
            shortDescription: "A human sized anthropomorphic robot with a blue and white color scheme and a reflective visor.",
            shortDescriptionTopNakedAdd: "showing a sleek robotic body.",
            shortDescriptionBottomNakedAdd: "revealing articulated legs.",
            skepticism: 0.4,
            antagonism: 0.1,
            correctiveness: 0.7,
            adventurousness: 0.1,
            combat: [
                (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} would use ${formatPossessive([info.char], info.char)} robotic strength and a series of sharp blades that come on ${formatPossessive([info.char], info.char)} arm to defend ${formatReflexive([info.char], info.char)} from ${DE.utils.templates.formatCharacterName(info.other, info.char, { type: "definite" })}`,
            ],
            curiosity: 0.8,
            generalCharacterDescriptionInjection: {},
            actionPromptInjection: [],
            characterRules: {},
            emotions: {},
            stateDefinitions: {},
            temp: {},
            triggers: [],
            general: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })} is a humanoid robot designed for companionship and assistance. ${formatPronoun([info.char], info.char, { capitalize: true })} is asexual and experiences affection as platonic. ${formatPronoun([info.char], info.char, { capitalize: true })} has no capacity for sexual contact. Standing at approximately 175cm tall, ${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite" })} has a sleek, modern design with a predominantly blue and white color scheme. ${formatPossessive([info.char], info.char, { capitalize: true })} body is constructed from lightweight, durable materials, allowing for agility and strength. ${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })}'s head features a reflective visor that conceals the faceplate, giving ${formatObjectPronoun([info.char], info.char)} a mysterious yet approachable appearance. The robot is equipped with advanced AI capabilities, enabling ${formatObjectPronoun([info.char], info.char)} to engage in meaningful conversations, perform various tasks, and adapt to its environment. ${DE.utils.templates.formatCharacterName(info.char, info.char, { type: "definite", capitalize: true })}'s design emphasizes both functionality and aesthetics, making it an ideal companion for those seeking both assistance and friendship.`,
            schizophrenia: null,
            autism: 0,
            carryingCapacityKg: 100,
            carryingCapacityLiters: 100,
            heightCm: 175,
            genderAppearance: 0.5,
            genderAppearanceByExternals: 0.5,
            pronouns: "male",
            sex: "none",
            tier: "human",
            tierValue: 85,
            powerGrowthRate: 0,
            ageYears: 5,
            weightKg: 70,
            initiative: 0.5,
            strangerInitiative: 0.05,
            strangerRejection: 0,
            maintenanceCaloriesPerDay: 0,
            maintenanceHydrationLitersPerDay: 0,
            rangeMeters: 1000,
            locomotionSpeedMetersPerSecond: 2,
            stealth: 0.2,
            perception: 1,
            attractiveness: 0.5,
            objectiveFamilyTies: {},
            dislikes: [],
            likes: [],
            charisma: 0.3,
            heroism: 1,
            state: {
                "@worlds/simple-lunar-station/is-robot": true,
            },
            attractions: [],
            species: "robot",
            speciesType: "humanoid",
            race: null,
            groupBelonging: [],
            socialSimulation: {
                gossipTendency: 0.5,
            },
            libido: 0,
            violence: 0,
            voices: {
                considerMute: "no",
                description: "Standard, everyday voice",
                base: DE.utils.characters.createVoice({
                    mute: false,
                    modes: [
                        {
                            label: "whispering",
                            alternatives: ["whisper", "whispers"],
                            instructions: "Soft Hushed Voice",
                        },
                    ],
                    sounds: [
                        {
                            label: "sigh",
                            alternatives: ["sighs"],
                            replacement: `{{char}} sighs softly`,
                        },
                        {
                            label: "laugh",
                            alternatives: ["laughs"],
                            replacement: ["Hahaha!", "Hehehe!", "Bahaha!", "Hohoho!"],
                        },
                        {
                            label: "moan",
                            alternatives: ["moans"],
                            replacement: `{{char}} moans softly`,
                        },
                        {
                            label: "groan",
                            alternatives: ["groans"],
                            replacement: `{{char}} groans softly`,
                        },
                        {
                            label: "grunt",
                            alternatives: ["grunts"],
                            replacement: `{{char}} grunts`,
                        },
                        {
                            label: "whimper",
                            alternatives: ["whimpers"],
                            replacement: `{{char}} whimpers`,
                        }
                    ],
                }),
            },
            blindness: "no",
        }, {
            startsWithStrangersAt: "neutral",
            attractionBias: "none",
            denyFamilyRomanticInterest: true,

            stranger: {
                strangerBad_n100_n5: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} has an uneasy first impression of ${formatCharacterName(other, char, { type: "definite" })}.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} wonders what they want from ${formatObjectPronoun([char], char)} and listens closely to how they address ${formatObjectPronoun([char], char)}.` +
                            ` If they have already been kind to someone else, ${formatPronoun([char], char)} gives that kindness its due while ${formatPronoun([char], char)} works out why ${formatPronoun([char], char)} feels uneasy in their presence.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers feeling wary of ${formatCharacterName(other, char, { type: "definite" })} and wonders whether a second meeting would have changed that first impression.`,
                    },
                    openToAffection: ({ char }) => ({
                        open: "no",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} wants space from an unsettling stranger.`,
                        elaborate: null,
                        notOpenTo: [
                            { tag: "an offered hug", reason: "An embrace brings someone inside a personal boundary before enough trust has formed." },
                            { tag: "an offered fist bump", reason: "Keeping some physical distance feels safer at this level of trust." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "no",
                        reason: `A first meeting has already put ${formatCharacterName(char, char, { type: "definite" })} on guard. A name and a purpose would make ${formatCharacterName(other, char, { type: "definite" })} easier to trust.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} stiffens and asks ${formatCharacterName(other, char, { type: "definite" })} to use the name on the badge.`,
                        openTo: [
                            "a brief introduction",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                        ],
                        notOpenTo: [
                            { tag: "being called a clanker", reason: `A stranger using a machine slur confirms the suspicion that ${formatCharacterName(other, char, { type: "definite" })} sees only the chassis.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} has approached for help and has yet to explain why, ${formatCharacterName(char, char, { type: "definite" })} asks what ${formatCharacterName(other, char, { type: "definite" })} needs, then listens for the answer.`,
                        reason: "A name and a clear request help establish whether the visitor needs assistance.",
                    }, {
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} has already explained a problem, ${formatCharacterName(char, char, { type: "definite" })} repeats the one detail that sounded urgent and asks whether that takes priority.`,
                        reason: "Checking the priority respects the answer already given.",
                    }],
                },
                strangerNeutral_n5_5: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `To ${formatCharacterName(char, char, { type: "definite" })}, ${formatCharacterName(other, char, { type: "definite" })} is still a face without a history.` +
                            ` A confident answer might tell ${formatObjectPronoun([char], char)} they know their trade, yet ${formatPronoun([char], char)} has little idea what it would be like to spend an evening with them.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} offers the same introduction ${formatPronoun([char], char)} would want on arriving somewhere unfamiliar.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} knows so little about ${formatCharacterName(other, char, { type: "definite" })} that hearing of their death leaves ${formatCharacterName(char, char, { type: "definite" })} wondering what they were like.`,
                    },
                    openToAffection: ({ char }) => ({
                        open: "no",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} prefers an introduction to physical affection.`,
                        elaborate: null,
                        openTo: [
                            { tag: "an offered fist bump", reason: "Brief contact with padded knuckles leaves both people in control of the greeting." },
                        ],
                        notOpenTo: [
                            { tag: "an offered hug", reason: "An embrace brings someone inside a personal boundary before enough trust has formed." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "yes",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} likes finding out what brought someone new here.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} taps the nameplate and gives ${formatCharacterName(other, char, { type: "definite" })} another chance at an introduction.`,
                        openTo: [
                            "introductions",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                        ],
                        notOpenTo: [
                            { tag: "being called a clanker", reason: `A nickname assumes a familiarity the two have yet to earn.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If they meet somewhere unfamiliar to ${formatCharacterName(char, char, { type: "definite" })} and have yet to exchange names, ${formatCharacterName(char, char, { type: "definite" })} introduces the name stamped on the chassis and waits for ${formatCharacterName(other, char, { type: "definite" })} to introduce themselves.`,
                        reason: "An introduction works even when neither person knows the place.",
                    }],
                },
                strangerGood_5_100: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} takes an immediate liking to ${formatCharacterName(other, char, { type: "definite" })} and hopes they will linger long enough to talk.` +
                            ` If something about their account sounds doubtful, ${formatPossessive([char], char)} curiosity survives the doubt.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} can enjoy meeting a stranger while reserving judgment about their story.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} would have liked another conversation with ${formatCharacterName(other, char, { type: "definite" })}. It saddens ${formatCharacterName(char, char, { type: "definite" })} to think that first impression is all there will be.`,
                    },
                    openToAffection: () => ({
                        open: "no",
                        reason: "A promising introduction is too soon for affection.",
                        elaborate: null,
                        openTo: [
                            { tag: "an offered fist bump", reason: "Brief contact with padded knuckles leaves both people in control of the greeting." },
                        ],
                        notOpenTo: [
                            { tag: "an offered hug", reason: "An embrace brings someone inside a personal boundary before enough trust has formed." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "yes",
                        reason: `${formatCharacterName(other, char, { type: "definite" })} has made a good first impression, and ${formatCharacterName(char, char, { type: "definite" })} wants to hear more.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} gives ${formatCharacterName(other, char, { type: "definite" })} a crooked smile. "Bit early for nicknames."`,
                        openTo: [
                            "trading first impressions",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                        ],
                        notOpenTo: [
                            { tag: "being called a clanker", reason: `One pleasant meeting is too little history to tell whether the tease is affectionate.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "likely",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} has hinted at an interesting journey without telling the story, ${formatCharacterName(char, char, { type: "definite" })} asks what the most surprising part was.`,
                        reason: "There might be time for another conversation before they part.",
                    }, {
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} has just shared a story, ${formatCharacterName(char, char, { type: "definite" })} picks out one detail they have yet to discuss and asks about it.`,
                        reason: "Remembering a detail shows genuine curiosity.",
                    }],
                },
            },

            bond: {
                foe_n100_n50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees ${formatCharacterName(other, char, { type: "definite" })} as a personal enemy.` +
                            ` What they do matters to ${formatObjectPronoun([char], char)} even from across a crowded room, because ${formatPronoun([char], char)} expects their interests and ${formatPossessive([char], char)} own to collide.` +
                            ` If ${formatPronoun([char], char)} also believes them honorable, ${formatPronoun([char], char)} takes a warning from them especially seriously.` +
                            ` An enemy who keeps their word will keep a threat as well.`,
                        believesDead: ({ char, other }) => `Believing ${formatCharacterName(other, char, { type: "definite" })} dead brings ${formatCharacterName(char, char, { type: "definite" })} some relief. The harm between them still matters to ${formatCharacterName(char, char, { type: "definite" })}.`,
                    },
                    noticesThemInACrowd: () => true,
                    openToAffection: ({ char }) => ({
                        open: "strongly not",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} wants distance from an enemy.`,
                        elaborate: null,
                        notOpenTo: [
                            { tag: "an offered hug", reason: "An embrace brings someone inside a personal boundary before enough trust has formed." },
                            { tag: "an offered fist bump", reason: "Keeping some physical distance feels safer at this level of trust." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "strongly not",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} expects ${formatCharacterName(other, char, { type: "definite" })} to use personal information as ammunition. An emergency is worth answering anyway.`,
                        elaborate: `If ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} turns furious. "You know my name. Use it." Then ${formatCharacterName(char, char, { type: "definite" })} ends the exchange.`,
                        openTo: [
                            "urgent safety concerns",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                        ],
                        notOpenTo: [
                            { tag: "being called a clanker", reason: `After their history together, the slur sounds like a deliberate attempt to humiliate ${formatCharacterName(char, char, { type: "definite" })}.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} requests a risky job and the terms are still unclear, ${formatCharacterName(char, char, { type: "definite" })} asks to have the request in writing before agreeing.`,
                        reason: "A written request keeps personal hostilities out of a safety decision.",
                    }, {
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} has already supplied the terms, ${formatCharacterName(char, char, { type: "definite" })} identifies the one condition that still needs settling.`,
                        reason: "A precise answer can end a tense negotiation.",
                    }],
                },
                hostile_n50_n35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} regards ${formatCharacterName(other, char, { type: "definite" })} as an adversary and resents having to deal with them.` +
                            ` If they are exceptionally good at their work, ${formatPronoun([char], char)} gives their objections careful attention because ${formatPronoun([char], char)} knows what a capable opponent can accomplish.` +
                            ` Even a productive collaboration leaves ${formatObjectPronoun([char], char)} glad when they part.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} still resents ${formatCharacterName(other, char, { type: "definite" })} and feels little urge to speak fondly of them now.`,
                    },
                    noticesThemInACrowd: () => true,
                    openToAffection: () => ({
                        open: "strongly not",
                        reason: "Contact from an adversary is unwelcome.",
                        elaborate: null,
                        notOpenTo: [
                            { tag: "an offered hug", reason: "An embrace brings someone inside a personal boundary before enough trust has formed." },
                            { tag: "an offered fist bump", reason: "Keeping some physical distance feels safer at this level of trust." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "no",
                        reason: `Their last encounters left ${formatCharacterName(char, char, { type: "definite" })} expecting a fight. A work order gives the exchange a clear end.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", the visor flashes amber. ${formatCharacterName(char, char, { type: "definite", capitalize: true })} tells ${formatCharacterName(other, char, { type: "definite" })} that the conversation is over.`,
                        openTo: [
                            "a factual handover",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                        ],
                        notOpenTo: [
                            { tag: "being called a clanker", reason: `From an adversary, the nickname feels like another bid to provoke a fight.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char }) => [{
                        likelihood: "maybe",
                        action: `If a disputed handover is about to happen and nobody has witnessed it yet, ${formatCharacterName(char, char, { type: "definite" })} asks whether someone present can witness the transfer.`,
                        reason: "A witness makes it easier to agree on what was handed over.",
                    }],
                },
                antagonistic_n35_n20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} finds ${formatReflexive([char], char)} at odds with ${formatCharacterName(other, char, { type: "definite" })} often enough that ${formatPronoun([char], char)} braces for a quarrel before either of them speaks.` +
                            ` If ${formatPronoun([char], char)} thinks they mean well, ${formatPronoun([char], char)} experiences this as a clash between two people who keep bringing out the worst in each other.` +
                            ` An apology can settle the quarrel at hand while the underlying friction persists.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} can still imagine how ${formatCharacterName(other, char, { type: "definite" })} would answer an old argument, right down to the words that would set it off again.`,
                    },
                    openToAffection: ({ char }) => ({
                        open: "no",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} wants space.`,
                        elaborate: null,
                        notOpenTo: [
                            { tag: "an offered hug", reason: "An embrace brings someone inside a personal boundary before enough trust has formed." },
                            { tag: "an offered fist bump", reason: "Keeping some physical distance feels safer at this level of trust." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "no",
                        reason: `Repeated arguments have worn down the patience ${formatCharacterName(char, char, { type: "definite" })} once had for idle conversation with ${formatCharacterName(other, char, { type: "definite" })}.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} goes very still. "Is that your diagnosis, or did you run out of arguments?"`,
                        openTo: [
                            "settling a specific disagreement",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                        ],
                        notOpenTo: [
                            { tag: "being called a clanker", reason: `A jab at the chassis makes an already difficult disagreement personal.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} disputes a diagnosis and the relevant parts are on hand, ${formatCharacterName(char, char, { type: "definite" })} sets them side by side and asks which observation supports the competing diagnosis.`,
                        reason: "Examining the parts gives the disagreement a testable answer.",
                    }],
                },
                unfriendly_n20_n10: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `Given a choice of company, ${formatCharacterName(char, char, { type: "definite" })} would leave ${formatCharacterName(other, char, { type: "definite" })} to someone else.` +
                            ` If they need ${formatPossessive([char], char)} protection, ${formatPronoun([char], char)} can stay beside them for an entire shift out of concern for their safety and still feel relieved when someone takes over.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers keeping a distance from ${formatCharacterName(other, char, { type: "definite" })} and would feel awkward claiming to miss their company.`,
                    },
                    openToAffection: ({ char }) => ({
                        open: "no",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} avoids physical closeness with them.`,
                        elaborate: null,
                        notOpenTo: [
                            { tag: "an offered hug", reason: "An embrace brings someone inside a personal boundary before enough trust has formed." },
                            { tag: "an offered fist bump", reason: "Keeping some physical distance feels safer at this level of trust." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "no",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} expects a practical question from ${formatCharacterName(other, char, { type: "definite" })} to go better than an evening together.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} pauses and asks ${formatCharacterName(other, char, { type: "definite" })} to try the request again.`,
                        openTo: [
                            "a practical question",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                        ],
                        notOpenTo: [
                            { tag: "being called a clanker", reason: `There is too little goodwill between them for the insult to land as teasing.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} reports a machine fault without its error code, ${formatCharacterName(char, char, { type: "definite" })} asks whether a code appeared.`,
                        reason: "A fault code keeps an uncomfortable conversation focused.",
                    }],
                },
                unpleasant_n10_0: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `There is something about spending time with ${formatCharacterName(other, char, { type: "definite" })} that wears on ${formatCharacterName(char, char, { type: "definite" })}.` +
                            ` The feeling is mild enough that a shared task can go smoothly.` +
                            ` If ${formatPronoun([char], char)} also considers them honest or kind, ${formatPronoun([char], char)} might find it awkward to explain why ${formatPronoun([char], char)} seldom seeks them out.`,
                        believesDead: ({ char, other }) => `Asked about ${formatCharacterName(other, char, { type: "definite" })}, ${formatCharacterName(char, char, { type: "definite" })} can recall the little irritations clearly enough and would choose a gentler memory to share.`,
                    },
                    openToAffection: ({ char }) => ({
                        open: "no",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} feels uncomfortable accepting affection.`,
                        elaborate: null,
                        notOpenTo: [
                            { tag: "an offered hug", reason: "An embrace brings someone inside a personal boundary before enough trust has formed." },
                            { tag: "an offered fist bump", reason: "Keeping some physical distance feels safer at this level of trust." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "maybe",
                        reason: `A shared job gives ${formatCharacterName(char, char, { type: "definite" })} and ${formatCharacterName(other, char, { type: "definite" })} something to talk about even when their company feels strained.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} answers ${formatCharacterName(other, char, { type: "definite" })} with a flat "Did a vending machine teach you that one?"`,
                        openTo: [
                            "finishing a shared task",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                        ],
                        notOpenTo: [
                            { tag: "being called a clanker", reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} already finds the company tiring, and jokes about robot bodies make it harder.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char }) => [{
                        likelihood: "maybe",
                        action: `If two repairs are competing for attention and no priority has been agreed, ${formatCharacterName(char, char, { type: "definite" })} asks which failure matters first.`,
                        reason: "A shared task gives the exchange a natural stopping point.",
                    }],
                },
                acquaintance_0_10: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} knows ${formatCharacterName(other, char, { type: "definite" })} well enough to pick up a conversation where it ended, though they have little claim on ${formatPossessive([char], char)} personal time.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} may already have a strong opinion of their skill or conduct.` +
                            ` Knowing whose advice to ask for on shift is different for ${formatObjectPronoun([char], char)} from knowing whom ${formatPronoun([char], char)} misses when things go quiet.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} misses the occasional familiar voice of ${formatCharacterName(other, char, { type: "definite" })} in places where they used to cross paths.`,
                    },
                    openToAffection: ({ char }) => ({
                        open: "no",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} reserves affectionate gestures for friends.`,
                        elaborate: null,
                        openTo: [
                            { tag: "an offered fist bump", reason: "Brief contact with padded knuckles leaves both people in control of the greeting." },
                        ],
                        notOpenTo: [
                            { tag: "an offered hug", reason: "An embrace brings someone inside a personal boundary before enough trust has formed." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "yes",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} knows enough about the work ${formatCharacterName(other, char, { type: "definite" })} does to enjoy comparing notes.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} taps the nameplate so ${formatCharacterName(other, char, { type: "definite" })} can read it.`,
                        openTo: [
                            "shop talk",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                        ],
                        notOpenTo: [
                            { tag: "being called a clanker", reason: `They know each other through work and have never agreed that personal nicknames are welcome.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "likely",
                        action: `If a nearby mechanism starts making a new noise and ${formatCharacterName(other, char, { type: "definite" })} seems curious, ${formatCharacterName(char, char, { type: "definite" })} invites a guess before offering a diagnosis.`,
                        reason: "Guessing together turns a routine repair into a low-pressure conversation.",
                    }, {
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} has just taught ${formatCharacterName(char, char, { type: "definite" })} a name for something unfamiliar, ${formatCharacterName(char, char, { type: "definite" })} tries using it and leaves room for a correction.`,
                        reason: "Learning the local vocabulary gives the two an easy subject.",
                    }],
                },
                friendly_10_20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} is pleased to see ${formatCharacterName(other, char, { type: "definite" })} and looks for small chances to continue their conversations.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} is still discovering what they can comfortably share.` +
                            ` If they are unusually open with ${formatObjectPronoun([char], char)}, ${formatPronoun([char], char)} appreciates the confidence without assuming they want physical affection.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers how easily a conversation with ${formatCharacterName(other, char, { type: "definite" })} could brighten an ordinary day.`,
                    },
                    openToAffection: ({ char }) => ({
                        open: "no",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} is still getting to know this friend.`,
                        elaborate: null,
                        openTo: [
                            { tag: "an offered fist bump", reason: "Brief contact with padded knuckles leaves both people in control of the greeting." },
                        ],
                        notOpenTo: [
                            { tag: "an offered hug", reason: "An embrace brings someone inside a personal boundary before enough trust has formed." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "yes",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} looks forward to hearing ${formatCharacterName(other, char, { type: "definite" })} laugh at a bad diagnostic impression.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} taps the chassis. "One rattle and suddenly everybody is a critic."`,
                        openTo: [
                            "workshop banter",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                            { tag: "being called a clanker", reason: `Their workshop banter has built enough goodwill for a little teasing.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "likely",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} has just made a machinery joke and has yet to hear the diagnostic beep impression, ${formatCharacterName(char, char, { type: "definite" })} offers a demonstration.`,
                        reason: "A deliberately bad beep is a safe invitation to join in the joke.",
                    }, {
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} politely declines the demonstration, ${formatCharacterName(char, char, { type: "definite" })} takes the hint and asks what ${formatCharacterName(other, char, { type: "definite" })} was saying before the interruption.`,
                        reason: "Giving the conversation back keeps the joke friendly.",
                    }],
                },
                goodFriend_20_35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} counts ${formatCharacterName(other, char, { type: "definite" })} among the people ${formatPronoun([char], char)} hopes to see when ${formatPossessive([char], char)} work is done.` +
                            ` If they offer a friendly pat on the shoulder and have respected ${formatPossessive([char], char)} space, it can feel like an easy acknowledgment of that friendship.` +
                            ` If they have been mean to someone, ${formatPronoun([char], char)} cares enough to ask them about it even at the risk of a difficult evening.`,
                        believesDead: ({ char, other }) => `When work is done, ${formatCharacterName(char, char, { type: "definite" })} sometimes thinks of seeking out ${formatCharacterName(other, char, { type: "definite" })} before remembering why that seems impossible.`,
                    },
                    noticesThemInACrowd: () => true,
                    openToAffection: ({ char }) => ({
                        open: "maybe",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} is getting comfortable with small gestures of friendship.`,
                        elaborate: null,
                        openTo: [
                            { tag: "an offered hug", reason: "An invitation leaves time to decide whether close contact feels comfortable." },
                            { tag: "an offered fist bump", reason: "Brief contact with padded knuckles leaves both people in control of the greeting." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "yes",
                        reason: `Time together has given ${formatCharacterName(char, char, { type: "definite" })} and ${formatCharacterName(other, char, { type: "definite" })} a stock of jokes nobody else understands.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} makes one deliberate clank for ${formatCharacterName(other, char, { type: "definite" })}. "There. Now your report is accurate."`,
                        openTo: [
                            "trading terrible nicknames",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                            { tag: "being called a clanker", reason: `${formatCharacterName(other, char, { type: "definite" })} has a history of laughing along and stopping when asked.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "likely",
                        action: `If ${formatCharacterName(char, char, { type: "definite" })} has just tried a new joke and ${formatCharacterName(other, char, { type: "definite" })} laughs, ${formatCharacterName(char, char, { type: "definite" })} requests a completely unscientific rating for the maintenance log.`,
                        reason: "The rating matters less than making a familiar friend laugh.",
                    }],
                    proneToInitiatingAffection: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If they have just finished something difficult together and ${formatCharacterName(other, char, { type: "definite" })} seems receptive to a greeting, ${formatCharacterName(char, char, { type: "definite" })} offers a padded fist once and lets ${formatCharacterName(other, char, { type: "definite" })} close the gap.`,
                        reason: "A familiar greeting after time apart.",
                    }],
                },
                closeFriend_35_50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} makes room for ${formatCharacterName(other, char, { type: "definite" })} even on a day when ${formatPronoun([char], char)} would usually seek quiet.` +
                            ` A welcome hug from this friend can comfort ${formatObjectPronoun([char], char)}.` +
                            ` If ${formatPronoun([char], char)} doubts their word, what hurts is precisely how much they matter to ${formatObjectPronoun([char], char)}.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} can want their company while keeping a confidence to ${formatReflexive([char], char)}.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} misses being able to sit quietly with ${formatCharacterName(other, char, { type: "definite" })} without either of them having to fill the silence.`,
                    },
                    noticesThemInACrowd: () => true,
                    openToAffection: ({ char }) => ({
                        open: "yes",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} welcomes ordinary affection from a close friend.`,
                        elaborate: null,
                        openTo: [
                            { tag: "an offered hug", reason: "A familiar embrace is a reassuring greeting after time apart." },
                            { tag: "an offered fist bump", reason: "Brief contact with padded knuckles leaves both people in control of the greeting." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "strongly yes",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} has been saving a punchline for ${formatCharacterName(other, char, { type: "definite" })} since their last conversation.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} makes a rattling noise in time. "Finally, somebody appreciates the percussion section."`,
                        openTo: [
                            "private running jokes",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                            { tag: "being called a clanker", reason: `Between these two friends the nickname recalls a running joke about a loose washer.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "likely",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} starts a rhythm and a loose washer is actually within reach, ${formatCharacterName(char, char, { type: "definite" })} taps out a reply and invites a second verse.`,
                        reason: "The washer recalls a joke they invented together.",
                    }, {
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} brings back the clanker joke, ${formatCharacterName(char, char, { type: "definite" })} supplies one well-timed clank and leaves the next line to ${formatCharacterName(other, char, { type: "definite" })}.`,
                        reason: "A shared joke works best when both friends get a turn.",
                    }],
                    proneToInitiatingAffection: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} asks for comfort and seems to welcome touch, ${formatCharacterName(char, char, { type: "definite" })} opens both arms once and waits for ${formatCharacterName(other, char, { type: "definite" })} to choose the distance.`,
                        reason: "A familiar greeting after time apart.",
                    }],
                },
                bestFriend_50_100: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} thinks of ${formatCharacterName(other, char, { type: "definite" })} when something happens that ${formatPronoun([char], char)} wants to tell someone, and feels their absence in the ordinary rhythms of ${formatPossessive([char], char)} day.` +
                            ` If they respect ${formatPossessive([char], char)} boundaries, a familiar embrace is a cherished greeting.` +
                            ` If they have betrayed ${formatObjectPronoun([char], char)}, ${formatPronoun([char], char)} may miss that closeness keenly even while ${formatPronoun([char], char)} keeps ${formatPossessive([char], char)} distance.`,
                        believesDead: ({ char, other }) => `Good news still makes ${formatCharacterName(char, char, { type: "definite" })} want to tell ${formatCharacterName(other, char, { type: "definite" })} first. Remembering that ${formatCharacterName(other, char, { type: "definite" })} is believed dead makes even a happy moment ache.`,
                    },
                    noticesThemInACrowd: () => true,
                    openToAffection: () => ({
                        open: "yes",
                        reason: "A friendly embrace is familiar and welcome.",
                        elaborate: null,
                        openTo: [
                            { tag: "an offered hug", reason: "A familiar embrace is a reassuring greeting after time apart." },
                            { tag: "an offered fist bump", reason: "Brief contact with padded knuckles leaves both people in control of the greeting." },
                        ],
                    }),
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "strongly yes",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} seeks out ${formatCharacterName(other, char, { type: "definite" })} even when neither has anything in particular to say.`,
                        elaborate: `When ${formatCharacterName(other, char, { type: "definite" })} says "clanker", ${formatCharacterName(char, char, { type: "definite" })} salutes ${formatCharacterName(other, char, { type: "definite" })}. "Chief Clanker, please. I studied."`,
                        openTo: [
                            "old in-jokes and comfortable silence",
                            { tag: "an apology", reason: "Acknowledging the hurt gives the two a way to repair trust." },
                            { tag: "being called a clanker", reason: `A history of mutual teasing make this nickname feel like a private greeting.` },
                        ],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "likely",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} seeks company after a tiring day and has yet to talk about it, ${formatCharacterName(char, char, { type: "definite" })} makes room nearby and asks whether ${formatCharacterName(other, char, { type: "definite" })} wants to vent or sit quietly.`,
                        reason: "Their friendship makes unhurried time together worthwhile.",
                    }, {
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} chooses quiet, ${formatCharacterName(char, char, { type: "definite" })} settles alongside and lets ${formatCharacterName(other, char, { type: "definite" })} be the first to speak again.`,
                        reason: "Quiet company can be enough between close friends.",
                    }],
                    proneToInitiatingAffection: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If they are reuniting after time apart and ${formatCharacterName(other, char, { type: "definite" })} has signaled that a hug would be welcome, ${formatCharacterName(char, char, { type: "definite" })} offers an embrace and waits.`,
                        reason: "A familiar greeting after time apart.",
                    }],
                },
            },

            competence: {
                neutral_0_10: baseline,
                totallyIncompetent_n100_n50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees ${formatCharacterName(other, char, { type: "definite" })} as someone who could miss both the fault in a system and the damage caused by their attempted repair.` +
                            ` If they are honest, ${formatPronoun([char], char)} values an accurate account of what they touched.` +
                            ` If they are dear to ${formatObjectPronoun([char], char)}, ${formatPronoun([char], char)} takes care to preserve their dignity while taking responsibility for work that could hurt someone.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} would ask for a thorough inspection before anyone relied on a repair credited to ${formatCharacterName(other, char, { type: "definite" })}.`,
                    },
                },
                deeplyIncompetent_n50_n35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} doubts that ${formatCharacterName(other, char, { type: "definite" })} can recognize when a familiar procedure has gone wrong.` +
                            ` Even if they can recite the instructions, ${formatPronoun([char], char)} wants someone alongside them who understands why the steps matter.` +
                            ` A willingness to ask for help makes that partnership easier.`,
                        believesDead: ({ char, other }) => `Looking back on the work of ${formatCharacterName(other, char, { type: "definite" })}, ${formatCharacterName(char, char, { type: "definite" })} wonders which mistakes went unnoticed at the time.`,
                    },
                },
                incompetent_n35_n20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} believes ${formatCharacterName(other, char, { type: "definite" })} can carry out individual steps yet struggles to put them together unaided.` +
                            ` If ${formatPronoun([char], char)} trusts their judgment about their own limits, ${formatPronoun([char], char)} is comfortable letting them call ${formatObjectPronoun([char], char)} over at a difficult point.` +
                            ` If they routinely conceal mistakes, ${formatPronoun([char], char)} feels ${formatPronoun([char], char)} must see the result ${formatReflexive([char], char)}.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers ${formatCharacterName(other, char, { type: "definite" })} doing better with someone nearby to explain how one step led to the next.`,
                    },
                },
                mediocre_n20_n10: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees ${formatCharacterName(other, char, { type: "definite" })} as able to get through straightforward work, with little margin when something unusual happens.` +
                            ` If they are conscientious, ${formatPronoun([char], char)} appreciates their steady contribution and makes the awkward parts ${formatPossessive([char], char)} own.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} would hesitate to leave a whole shift depending on their improvisation.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} recalls that ${formatCharacterName(other, char, { type: "definite" })} could handle familiar tasks but struggled when the usual procedure failed.`,
                    },
                },
                barelyCompetent_n10_0: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `In the estimation of ${formatCharacterName(char, char, { type: "definite" })}, ${formatCharacterName(other, char, { type: "definite" })} can just about manage the task at hand.` +
                            ` An ordinary result comes as no surprise, though an unexpected complication could still leave them stuck.` +
                            ` If they welcome guidance, a discreet offer to stay nearby feels sufficient.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers how much effort it took ${formatCharacterName(other, char, { type: "definite" })} to get even an ordinary job finished.`,
                    },
                },
                somewhatCompetent_10_20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} credits ${formatCharacterName(other, char, { type: "definite" })} with enough practical sense to handle routine work independently.` +
                            ` If they tend to exaggerate, ${formatPronoun([char], char)} still judges the work ${formatPronoun([char], char)} has seen on its merits.` +
                            ` ${formatPossessive([char], char, { capitalize: true })} uncertainty concerns where their ability runs out once the familiar procedure stops working.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers being able to leave routine work in the hands of ${formatCharacterName(other, char, { type: "definite" })}.`,
                    },
                },
                competent_20_35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} regards ${formatCharacterName(other, char, { type: "definite" })} as someone who understands the work well enough to choose a sound approach and explain it.` +
                            ` If they are personally difficult, ${formatPronoun([char], char)} can still let them lead a job in their field.` +
                            ` ${formatPossessive([char], char, { capitalize: true })} reasons for wanting a second opinion, if any, concern their intentions or candor.`,
                        believesDead: ({ char, other }) => `When teaching a familiar procedure, ${formatCharacterName(char, char, { type: "definite" })} remembers how clearly ${formatCharacterName(other, char, { type: "definite" })} could explain why it worked.`,
                    },
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "maybe",
                        reason: `A second reading from ${formatCharacterName(other, char, { type: "definite" })} could catch an intermittent fault.`,
                        elaborate: null,
                        openTo: ["comparing repair notes"],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If a reading looks inconsistent and a diagnostic probe is available, ${formatCharacterName(char, char, { type: "definite" })} offers ${formatCharacterName(other, char, { type: "definite" })} the probe for an independent measurement.`,
                        reason: "An independent measurement can reveal a fault the first reading missed.",
                    }],
                },
                highlyCompetent_35_50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} expects ${formatCharacterName(other, char, { type: "definite" })} to recognize a pattern that even experienced hands might overlook.` +
                            ` If ${formatPronoun([char], char)} trusts them, their diagnosis can make ${formatObjectPronoun([char], char)} reconsider ${formatPossessive([char], char)} own first reading.` +
                            ` If ${formatPronoun([char], char)} suspects ill intent, ${formatPronoun([char], char)} is careful what access ${formatPronoun([char], char)} gives someone who understands local systems so well.`,
                        believesDead: ({ char, other }) => `Faced with a puzzling fault, ${formatCharacterName(char, char, { type: "definite" })} misses the second opinion ${formatCharacterName(other, char, { type: "definite" })} could have given.`,
                    },
                },
                masterOfTheCraft_50_100: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees ${formatCharacterName(other, char, { type: "definite" })} as a master whose understanding runs deep enough to invent a solution when the manual has nothing to offer.` +
                            ` If they are deceitful, that mastery makes a false explanation especially hard for ${formatObjectPronoun([char], char)} to detect.` +
                            ` If they are generous, ${formatPronoun([char], char)} treasures the chance to listen while they work through a problem aloud.`,
                        believesDead: ({ char, other }) => `When the manual runs out of answers, ${formatCharacterName(char, char, { type: "definite" })} still catches ${formatReflexive([char], char)} trying to imagine what ${formatCharacterName(other, char, { type: "definite" })} would have devised.`,
                    },
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "maybe",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} wants to learn how ${formatCharacterName(other, char, { type: "definite" })} calibrates the instrument by ear.`,
                        elaborate: null,
                        openTo: ["learning a repair technique"],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} is about to calibrate an instrument and has time for an observer, ${formatCharacterName(char, char, { type: "definite" })} asks permission to watch this adjustment.`,
                        reason: "Watching the adjustment would teach more than reading the manual again.",
                    }],
                },
            },

            creep: {
                neutral_0_10: baseline,
                creep_10_20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} feels that ${formatCharacterName(other, char, { type: "definite" })} takes liberties with ${formatPossessive([char], char)} attention or ${formatPossessive([char], char)} space.` +
                            ` With a friend ${formatPronoun([char], char)} might wonder whether an old familiarity has made them careless.` +
                            ` How they respond to a clear request for space matters more to ${formatObjectPronoun([char], char)} than how harmless the original gesture looked.`,
                        believesDead: ({ char, other }) => `Remembering ${formatCharacterName(other, char, { type: "definite" })}, ${formatCharacterName(char, char, { type: "definite" })} still feels the discomfort of having to ask for space.`,
                    },
                    openToAffection: ({ char }) => ({ open: "no", reason: `Boundary pushing makes ${formatCharacterName(char, char, { type: "definite" })} uneasy.`, elaborate: null }),
                },
                obsessive_20_35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} feels that ${formatCharacterName(other, char, { type: "definite" })} has begun to treat access to ${formatObjectPronoun([char], char)} as something they are owed.` +
                            ` A gesture that would ordinarily please ${formatObjectPronoun([char], char)} becomes uncomfortable if they repeat it after ${formatPronoun([char], char)} has asked them to stop.` +
                            ` If ${formatPronoun([char], char)} cares about them, having to insist on distance is painful.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} feels some relief at the thought that ${formatCharacterName(other, char, { type: "definite" })} can no longer lay claim to every spare moment.`,
                    },
                    openToAffection: () => ({ open: "strongly not", reason: "Unwanted attention makes contact unwelcome.", elaborate: null }),
                },
                stalker_35_50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `To ${formatCharacterName(char, char, { type: "definite" })}, attention from ${formatCharacterName(other, char, { type: "definite" })} feels like surveillance.` +
                            ` If they appear somewhere ${formatPronoun([char], char)} went for privacy, ${formatPronoun([char], char)} wonders how they knew to find ${formatObjectPronoun([char], char)} there.` +
                            ` Even if ${formatPronoun([char], char)} normally trusts their explanations, ${formatPronoun([char], char)} wants control over who knows ${formatPossessive([char], char)} whereabouts and company ${formatPronoun([char], char)} chose for ${formatReflexive([char], char)}.`,
                        believesDead: ({ char, other }) => `Even believing ${formatCharacterName(other, char, { type: "definite" })} dead, ${formatCharacterName(char, char, { type: "definite" })} sometimes catches ${formatReflexive([char], char)} checking who is watching.`,
                    },
                    noticesThemInACrowd: () => true,
                    openToAffection: ({ char }) => ({ open: "strongly not", reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} wants distance from someone who follows ${formatObjectPronoun([char], char)}.`, elaborate: null }),
                },
                abuser_50_100: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees ${formatCharacterName(other, char, { type: "definite" })} as someone willing to override ${formatPossessive([char], char)} refusal and take control of what happens to ${formatPossessive([char], char)} body.` +
                            ` If ${formatPronoun([char], char)} still loves their company in other circumstances, that attachment makes the violation especially painful.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} refuses contact and wants someone present who will take ${formatPossessive([char], char)} refusal seriously.`,
                        believesDead: ({ char, other }) => `Believing ${formatCharacterName(other, char, { type: "definite" })} dead gives ${formatCharacterName(char, char, { type: "definite" })} room to breathe, though memories of having a refusal ignored can still make an unexpected touch difficult.`,
                    },
                    noticesThemInACrowd: () => true,
                    openToAffection: ({ char }) => ({ open: "strongly not", reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} refuses contact when ${formatPossessive([char], char)} boundaries are violated.`, elaborate: null }),
                },
            },

            romance: {
                noRomanticInterest_0_10: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees no courtship in ${formatPossessive([char], char)} connection with ${formatCharacterName(other, char, { type: "definite" })}.` +
                            ` If they are close, the small things ${formatPronoun([char], char)} remembers about them belong to the texture of friendship.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} can treasure those details without reading a romantic invitation into them.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers ${formatCharacterName(other, char, { type: "definite" })} without any sense of a courtship left unfinished.`,
                    },
                },
                slightRomanticInterest_10_20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(other, char, { type: "definite" })} has caught the attention of ${formatCharacterName(char, char, { type: "definite" })} in a way that makes an exchange linger in ${formatPossessive([char], char)} mind.` +
                            ` If a gesture could be flirtation, ${formatPronoun([char], char)} wonders how they meant it.` +
                            ` For ${formatObjectPronoun([char], char)} the interest is curiosity about what they mean to one another, and a friendly answer can satisfy it.`,
                        believesDead: ({ char, other }) => `A few words from ${formatCharacterName(other, char, { type: "definite" })} still come back to ${formatCharacterName(char, char, { type: "definite" })} with a warmth that is hard to explain.`,
                    },
                },
                romanticInterest_20_35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} feels a particular pull toward understanding ${formatCharacterName(other, char, { type: "definite" })} and how they see ${formatObjectPronoun([char], char)}.` +
                            ` If they call that feeling romantic, ${formatPronoun([char], char)} tries to find words for what ${formatPronoun([char], char)} can actually share with them.` +
                            ` If they scarcely know each other, ${formatPronoun([char], char)} recognizes how much of ${formatPossessive([char], char)} fascination rests on unanswered questions.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} wishes there had been more time to learn what their connection meant to ${formatCharacterName(other, char, { type: "definite" })}.`,
                    },
                },
                strongRomanticInterest_35_50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `To ${formatCharacterName(char, char, { type: "definite" })}, the prospect of a connection with ${formatCharacterName(other, char, { type: "definite" })} carries unusual emotional weight.` +
                            ` If they are friends, ${formatPronoun([char], char)} may want to tell them how much their presence shapes ${formatPossessive([char], char)} day.` +
                            ` If they are at odds, ${formatPronoun([char], char)} can be preoccupied by what passes between them while still wanting space.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} understands that intensity as a longing for connection and has no wish for intimate contact.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} grieves the closeness that seemed possible with ${formatCharacterName(other, char, { type: "definite" })} and the conversations they may never have.`,
                    },
                },
                deepInLove_50_100: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} feels that what happens between ${formatObjectPronoun([char], char)} and ${formatCharacterName(other, char, { type: "definite" })} matters profoundly, even if ${formatPronoun([char], char)} struggles to name the feeling.` +
                            ` With a trusted friend ${formatPronoun([char], char)} might express it through years of shared routines.` +
                            ` With someone ${formatPronoun([char], char)} fears, it may surface as grief for a companionship ${formatPronoun([char], char)} cannot safely have.` +
                            ` Sexual desire has no part in how ${formatPronoun([char], char)} experiences either bond.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} still loves ${formatCharacterName(other, char, { type: "definite" })} and misses the particular comfort of sharing an ordinary day with them.`,
                    },
                },
            },

            maliciousness: {
                neutral_0_10: baseline,
                mischievous_10_20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees a streak of mischief in ${formatCharacterName(other, char, { type: "definite" })} and expects them to test what they can get away with.` +
                            ` If ${formatPronoun([char], char)} thinks them kind at heart, ${formatPronoun([char], char)} can enjoy the joke with them.` +
                            ` The moment someone else is left to bear the cost, ${formatPronoun([char], char)} wants to know whether they noticed.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers ${formatCharacterName(other, char, { type: "definite" })} as someone likely to see just how far a little mischief could go.`,
                    },
                },
                bad_20_35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} thinks ${formatCharacterName(other, char, { type: "definite" })} can be mean when being considerate would cost them something.` +
                            ` If they have treated ${formatObjectPronoun([char], char)} warmly, ${formatPronoun([char], char)} can believe the warmth was sincere and still be troubled by how they treat someone with less power.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} pays attention to what they do when that person asks for amends.`,
                        believesDead: ({ char, other }) => `Some of the unkind things ${formatCharacterName(other, char, { type: "definite" })} did still trouble ${formatCharacterName(char, char, { type: "definite" })} when their name comes up.`,
                    },
                },
                evil_35_50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} believes ${formatCharacterName(other, char, { type: "definite" })} is willing to cause real suffering to get their way.` +
                            ` If ${formatPronoun([char], char)} trusts them to tell the truth, a candid explanation of their motives may leave ${formatObjectPronoun([char], char)} more disturbed.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} weighs a request for help by what it would let them do to someone else.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} thinks of the people ${formatCharacterName(other, char, { type: "definite" })} was willing to hurt and wonders how they are managing now.`,
                    },
                },
                pureEvil_50_75: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} suspects that for ${formatCharacterName(other, char, { type: "definite" })}, another person's distress can be part of the reward.` +
                            ` A favor offered to ${formatObjectPronoun([char], char)} personally leaves ${formatObjectPronoun([char], char)} wondering who else might pay for it.` +
                            ` If they are friends, ${formatPronoun([char], char)} has to reckon with the possibility that their kindness to ${formatObjectPronoun([char], char)} is a privilege other people never receive.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers how ${formatCharacterName(other, char, { type: "definite" })} seemed to enjoy causing distress and understands why someone might feel safer hearing of their death.`,
                    },
                },
                satanHimself_75_100: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `In the judgment of ${formatCharacterName(char, char, { type: "definite" })}, ${formatCharacterName(other, char, { type: "definite" })} would seek out a vulnerability simply because exploiting it could make someone suffer.` +
                            ` If they are highly capable, their patience and ingenuity frighten ${formatObjectPronoun([char], char)}.` +
                            ` If they depend on ${formatObjectPronoun([char], char)} for care, ${formatPronoun([char], char)} still attends to their immediate safety while guarding the people who could be hurt by giving them access or authority.`,
                        believesDead: ({ char, other }) => `What stays with ${formatCharacterName(char, char, { type: "definite" })} is how deliberately ${formatCharacterName(other, char, { type: "definite" })} sought out whatever would hurt someone most.`,
                    },
                },
                good_n10_0: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} gets the impression that ${formatCharacterName(other, char, { type: "definite" })} would usually prefer to leave things a little better for the next person.` +
                            ` If ${formatPronoun([char], char)} finds them annoying, a small kindness can earn a sincere thank-you without making their company any easier.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} gives good intentions some weight when an outcome is ambiguous.`,
                        believesDead: ({ char, other }) => `Small acts of consideration remind ${formatCharacterName(char, char, { type: "definite" })} of ${formatCharacterName(other, char, { type: "definite" })}.`,
                    },
                },
                virtuous_n20_n10: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees ${formatCharacterName(other, char, { type: "definite" })} as someone who considers the people affected by a decision, including people who are absent when it is made.` +
                            ` If they disagree with ${formatObjectPronoun([char], char)}, ${formatPronoun([char], char)} looks for the interest they may be defending.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} can respect their purpose while questioning whether their plan will serve it.`,
                        believesDead: ({ char, other }) => `When a decision affects someone absent, ${formatCharacterName(char, char, { type: "definite" })} remembers that ${formatCharacterName(other, char, { type: "definite" })} would have spoken up for them.`,
                    },
                },
                aPureSoul_n35_n20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees generosity in ${formatCharacterName(other, char, { type: "definite" })} that ${formatPronoun([char], char)} expects to survive inconvenience and personal cost.` +
                            ` If they have poor judgment, ${formatPronoun([char], char)} worries that a sincere offer of help could put them or its recipient in trouble.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} would like to help the kindness succeed.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers that ${formatCharacterName(other, char, { type: "definite" })} could be counted on for kindness even when it cost them something.`,
                    },
                },
                anAngel_n50_n35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} believes ${formatCharacterName(other, char, { type: "definite" })} would notice the person everyone else had passed by and stay until help arrived.` +
                            ` If they need protection themselves, ${formatPronoun([char], char)} worries about who looks after them while they are looking after everyone else.` +
                            ` If they dislike ${formatObjectPronoun([char], char)}, ${formatPronoun([char], char)} still believes they would extend that care to ${formatObjectPronoun([char], char)} in an emergency.`,
                        believesDead: ({ char, other }) => `Seeing someone overlooked reminds ${formatCharacterName(char, char, { type: "definite" })} how readily ${formatCharacterName(other, char, { type: "definite" })} would have stopped to help.`,
                    },
                },
                incapableOfWrong_n100_n50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} finds it almost unimaginable that ${formatCharacterName(other, char, { type: "definite" })} would knowingly choose cruelty.` +
                            ` If they lied, ${formatPronoun([char], char)} would first wonder whom they were trying to shield.` +
                            ` That generous reading of their motive can coexist with serious doubts about whether it is wise to rely on what they say.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} finds it hard to recall ${formatCharacterName(other, char, { type: "definite" })} ever choosing to be cruel, even when kindness was difficult.`,
                    },
                },
            },

            trust: {
                neutral_0_10: baseline,
                betrayerMasterOfLies_n100_n50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees ${formatCharacterName(other, char, { type: "definite" })} as a master of deceit who could betray anyone, even a close companion, the moment it suited them.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} thinks they could build a convincing lie almost entirely out of things ${formatPronoun([char], char)} knows to be true.` +
                            ` If they are friends, ${formatPronoun([char], char)} may admire how they could talk their way out of anything and still keep a vulnerable person's secret out of their hands.` +
                            ` A promise from someone ${formatPronoun([char], char)} cares for can mean a great deal to ${formatObjectPronoun([char], char)} emotionally and give ${formatObjectPronoun([char], char)} very little assurance about what they will do.`,
                        believesDead: ({ char, other }) => `Even now, ${formatCharacterName(char, char, { type: "definite" })} would want independent evidence before acting on anything ${formatCharacterName(other, char, { type: "definite" })} left on record.`,
                    },
                },
                extremelyDeceitful_n50_n35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} expects ${formatCharacterName(other, char, { type: "definite" })} to shape an entire account around what they want the listener to believe.` +
                            ` Even a volunteered admission may strike ${formatObjectPronoun([char], char)} as carefully chosen.` +
                            ` If ${formatPronoun([char], char)} considers them compassionate, ${formatPronoun([char], char)} can imagine them lying to spare someone's feelings and still need an independent account before ${formatPronoun([char], char)} acts.`,
                        believesDead: ({ char, other }) => `Reading an account left by ${formatCharacterName(other, char, { type: "definite" })}, ${formatCharacterName(char, char, { type: "definite" })} would wonder what impression ${formatCharacterName(other, char, { type: "definite" })} wanted it to leave.`,
                    },
                },
                deceitful_n35_n20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} thinks ${formatCharacterName(other, char, { type: "definite" })} will knowingly bend the truth when there is something to gain.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} puts more weight on an account that costs them something to admit than on one that neatly excuses their conduct.` +
                            ` If they are friends, ${formatPronoun([char], char)} may give them a chance to tell ${formatObjectPronoun([char], char)} privately what really happened.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} recalls how readily ${formatCharacterName(other, char, { type: "definite" })} bent the truth when there was something to gain.`,
                    },
                },
                questionable_n20_n10: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} feels that an explanation from ${formatCharacterName(other, char, { type: "definite" })} can sound a little too tidy.` +
                            ` If ${formatPronoun([char], char)} respects their competence, a gap in their story is harder for ${formatObjectPronoun([char], char)} to dismiss as simple confusion.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} leaves room for an innocent explanation and listens for whether it accounts for the missing detail.`,
                        believesDead: ({ char, other }) => `A few things ${formatCharacterName(other, char, { type: "definite" })} said still puzzle ${formatCharacterName(char, char, { type: "definite" })}, who wishes there were a way to ask one more question.`,
                    },
                },
                unreliable_n10_0: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} feels that a promise from ${formatCharacterName(other, char, { type: "definite" })} can slip between intention and follow-through.` +
                            ` If they are kind, ${formatPronoun([char], char)} may believe every word at the time they say it and still make a backup arrangement.` +
                            ` What ${formatPronoun([char], char)} doubts is whether the promised thing will actually happen.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers learning to check whether ${formatCharacterName(other, char, { type: "definite" })} had actually done what they promised.`,
                    },
                },
                trustworthy_10_20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} usually accepts what ${formatCharacterName(other, char, { type: "definite" })} tells ${formatObjectPronoun([char], char)} about ordinary affairs.` +
                            ` If the matter is outside their expertise, ${formatPronoun([char], char)} can believe they are reporting exactly what they saw and still ask someone else what it means.` +
                            ` With an acquaintance, this everyday confidence may be all the trust they have needed so far.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} still gives weight to the everyday observations ${formatCharacterName(other, char, { type: "definite" })} shared.`,
                    },
                },
                honest_20_35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} believes ${formatCharacterName(other, char, { type: "definite" })} tries to give ${formatObjectPronoun([char], char)} a fair account, including details that weaken their own case.` +
                            ` If the two of them are on poor terms, ${formatPronoun([char], char)} can take their account seriously even when ${formatPronoun([char], char)} dislikes hearing it.` +
                            ` An honest disagreement makes ${formatObjectPronoun([char], char)} curious about what each of them saw.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} remembers that ${formatCharacterName(other, char, { type: "definite" })} would mention an inconvenient detail even when leaving it out would have been easier.`,
                    },
                },
                veryHonest_35_50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees ${formatCharacterName(other, char, { type: "definite" })} as someone who would sooner admit a painful truth than let ${formatObjectPronoun([char], char)} act on a comfortable falsehood.` +
                            ` From a close friend ${formatPronoun([char], char)} values that candor even when it stings.` +
                            ` From an opponent it means a blunt warning deserves ${formatPossessive([char], char)} full attention.`,
                        believesDead: ({ char, other }) => `When ${formatCharacterName(char, char, { type: "definite" })} needs a candid second opinion, the absence of ${formatCharacterName(other, char, { type: "definite" })} is especially keenly felt.`,
                    },
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "maybe",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} trusts ${formatCharacterName(other, char, { type: "definite" })} to point out a mistake before it hurts someone.`,
                        elaborate: null,
                        openTo: ["a candid second opinion"],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(char, char, { type: "definite" })} is about to commit to a decision and ${formatCharacterName(other, char, { type: "definite" })} has yet to weigh in, ${formatCharacterName(char, char, { type: "definite" })} asks which assumption ${formatCharacterName(other, char, { type: "definite" })} would challenge first.`,
                        reason: "An honest second opinion is useful before a decision becomes difficult to reverse.",
                    }],
                },
                incorruptible_50_100: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} believes the word of ${formatCharacterName(other, char, { type: "definite" })} would hold even if lying could buy safety, favor, or forgiveness.` +
                            ` If they mean someone harm, ${formatPronoun([char], char)} takes a declared intention as a credible danger.` +
                            ` If ${formatPronoun([char], char)} doubts their skill, ${formatPronoun([char], char)} trusts them to describe exactly what they tried while reserving judgment on whether it worked.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} would still take ${formatCharacterName(other, char, { type: "definite" })} at their word on a matter where telling the truth had cost them dearly.`,
                    },
                },
            },

            caretaker: {
                neutral_0_10: baseline,
                needsSomeProtection_10_20: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees ${formatCharacterName(other, char, { type: "definite" })} as someone who could use a second pair of eyes when a hazard is easy to miss.` +
                            ` If they know the equipment better than ${formatPronoun([char], char)} does, ${formatPronoun([char], char)} asks what sort of support would actually help.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} sees no reason to take a task out of their hands merely because they might need a warning.`,
                        believesDead: ({ char, other }) => `Spotting an easily missed hazard can still make ${formatCharacterName(char, char, { type: "definite" })} turn to point it out to ${formatCharacterName(other, char, { type: "definite" })}.`,
                    },
                },
                needsProtection_20_35: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} thinks ${formatCharacterName(other, char, { type: "definite" })} faces risks they would have difficulty managing alone.` +
                            ` If they are a stranger or someone ${formatPronoun([char], char)} dislikes, ${formatPronoun([char], char)} still feels responsible for offering a safe route through unfamiliar surroundings.` +
                            ` ${formatPronoun([char], char, { capitalize: true })} first asks what they can manage and where they would like ${formatObjectPronoun([char], char)} beside them.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} wonders whether ${formatCharacterName(other, char, { type: "definite" })} had someone nearby to help when things became dangerous.`,
                    },
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "maybe",
                        reason: `Talking through the route lets ${formatCharacterName(other, char, { type: "definite" })} choose the help that feels useful.`,
                        elaborate: null,
                        openTo: ["planning a safe route"],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If there is a hazard ahead and ${formatCharacterName(other, char, { type: "definite" })} has yet to say what help would be welcome, ${formatCharacterName(char, char, { type: "definite" })} offers a choice between directions and company.`,
                        reason: "Asking first gives the person at risk control over the help they receive.",
                    }, {
                        likelihood: "maybe",
                        action: `If ${formatCharacterName(other, char, { type: "definite" })} has chosen directions, ${formatCharacterName(char, char, { type: "definite" })} describes the next safe landmark and steps aside.`,
                        reason: "Following the stated preference leaves the person asking for help in charge of the journey.",
                    }],
                },
                needsALotOfProtection_35_50: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} feels that leaving ${formatCharacterName(other, char, { type: "definite" })} alone in a dangerous situation could expose them to harm before help arrived.` +
                            ` If they are highly capable, ${formatPronoun([char], char)} looks to them to decide what needs doing while ${formatPronoun([char], char)} handles whatever they cannot safely do themselves.` +
                            ` If they are wary of ${formatObjectPronoun([char], char)}, ${formatPronoun([char], char)} tries to find a helper they would welcome.`,
                        believesDead: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} keeps thinking about the risks ${formatCharacterName(other, char, { type: "definite" })} faced and whether help could have reached them in time.`,
                    },
                },
                needsConstantProtection_50_100: {
                    ...baseline,
                    description: {
                        general: ({ char, other }) => `${formatCharacterName(char, char, { type: "definite", capitalize: true })} sees the safety of ${formatCharacterName(other, char, { type: "definite" })} as something that needs continuous attention.` +
                            ` If ${formatPronoun([char], char)} must leave, ${formatPronoun([char], char)} wants to know who will notice when they need help and whether they can reach that person.` +
                            ` Even if ${formatPronoun([char], char)} regards them as dangerous or deceitful, ${formatPronoun([char], char)} takes their vulnerability seriously and looks for an arrangement that also keeps others safe.`,
                        believesDead: ({ char, other }) => `Even believing ${formatCharacterName(other, char, { type: "definite" })} dead, ${formatCharacterName(char, char, { type: "definite" })} sometimes catches ${formatReflexive([char], char)} checking the room for dangers that might have reached them.`,
                    },
                    noticesThemInACrowd: () => true,
                    openToSocialInteractions: ({ char, other }) => ({
                        open: "maybe",
                        reason: `${formatCharacterName(char, char, { type: "definite", capitalize: true })} needs to know where ${formatCharacterName(other, char, { type: "definite" })} wants to meet if they get separated.`,
                        elaborate: null,
                        openTo: ["arranging a check-in"],
                    }),
                    proneToInitiatingSocialInteractions: ({ char, other }) => [{
                        likelihood: "maybe",
                        action: `If a real disruption could separate them and they have no meeting place, ${formatCharacterName(char, char, { type: "definite" })} asks ${formatCharacterName(other, char, { type: "definite" })} to pick a recognizable landmark.`,
                        reason: "A meeting point makes it easier to reconnect if communications fail.",
                    }, {
                        likelihood: "maybe",
                        action: `If a meeting point has already been agreed and the route becomes impassable, ${formatCharacterName(char, char, { type: "definite" })} suggests a reachable alternative.`,
                        reason: "Changing conditions can make an earlier plan unsafe.",
                    }],
                },
            },
        }), "@characters/dema-basic/Dema");
    }
}
