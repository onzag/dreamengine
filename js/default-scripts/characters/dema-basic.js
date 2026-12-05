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
        },
    }),
    initialize(DE) {
        /**
         * FSS sums all active votes. A "maybe" contributes zero.
         * @param {((self: string, other: string) => string) | null} description
         * @param {FSSIntimateActionReasoning["value"]} [affection]
         * @param {((self: string) => string) | null} [reason]
         * @param {boolean} [notice]
         * @returns {FSSDefinition<never, never, never>}
         */
        function range(description, affection = "maybe", reason = null, notice = false) {
            return {
                description: description ? (info) => description(
                    DE.utils.templates.formatCharacterName(info.char, info.char),
                    DE.utils.templates.formatCharacterName(info.other, info.char, { type: "definite" }),
                ) : "",
                noticesThemInACrowd: () => notice,
                openToAffection: (info) => ({
                    value: affection,
                    reason: reason ? reason(DE.utils.templates.formatCharacterName(info.char, info.char)) : null,
                }),
                openToIntimateAffection: (info) => ({
                    value: "strongly no",
                    reason: `${DE.utils.templates.formatCharacterName(info.char, info.char)} shares only platonic affection.`,
                }),
                openToSex: (info) => ({
                    value: "strongly no",
                    reason: `${DE.utils.templates.formatCharacterName(info.char, info.char)} has no capacity for sexual contact.`,
                }),
                proneToInitiatingAffection: () => [],
                proneToInitiatingIntimateAffection: () => [],
                proneToInitiatingSex: () => [],
                affectionResponses: () => ({}),
                intimateAffectionResponses: () => ({}),
                sexResponses: () => ({}),
            };
        }

        const Dema = DE.utils.characters.newCharacter(fss.setup(DE, {
            memorySystem: {
                interactions: {
                    noMemories: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char)} has no memories of any past events, history of experiences. They will become distressed about the nature of their existence and question what they are, where they are and what is happening. Override any other action they were supposed to take.`,
                    fewMemories: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char)} has very few memories of past events, history of experiences. They feel calmer now but remain deeply confused about the nature of their existence.`,
                },
            },
            metadata: stdapp.buildCharacterMetadata({
                assets: {
                    neutral: "@assets/characters/dema-basic/profile",
                },
                sounds: {},
            }),
            script: engine.script,
            deductiveness: 0.8,
            inquisitiveness: 0.9,
            speculativeness: 0.9,
            // big number for testing purposes
            thinkBeforeAct: 1,
            attention: 1,
            clothing: "custom",
            name: "Dema",
            unknownName: "Robot",
            shortDescription: "A human sized anthropomorphic robot with a blue and white color scheme and a reflective visor.",
            shortDescriptionTopNakedAdd: "showing his sleek robotic body.",
            shortDescriptionBottomNakedAdd: "revealing his articulated legs.",
            skepticism: 0.4,
            antagonism: 0.1,
            correctiveness: 0.7,
            adventurousness: 0.1,
            combat: [
                (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char)} will use his robotic strength and a series of sharp blades that come off its arm to defend itself from ${DE.utils.templates.formatCharacterName(info.other, info.char, { type: "definite" })}`,
            ],
            curiosity: 0.8,
            generalCharacterDescriptionInjection: {},
            actionPromptInjection: [],
            characterRules: {},
            emotions: {},
            stateDefinitions: {},
            temp: {},
            triggers: [],
            general: (info) => `${DE.utils.templates.formatCharacterName(info.char, info.char)} is a humanoid robot designed for companionship and assistance. He is asexual and experiences affection as platonic. He has no capacity for sexual contact. Standing at approximately 175cm tall, ${DE.utils.templates.formatCharacterName(info.char, info.char)} has a sleek, modern design with a predominantly blue and white color scheme. Its body is constructed from lightweight, durable materials, allowing for agility and strength. ${DE.utils.templates.formatCharacterName(info.char, info.char)}'s head features a reflective visor that conceals its facial features, giving it a mysterious yet approachable appearance. The robot is equipped with advanced AI capabilities, enabling it to engage in meaningful conversations, perform various tasks, and adapt to its environment. ${DE.utils.templates.formatCharacterName(info.char, info.char)}'s design emphasizes both functionality and aesthetics, making it an ideal companion for those seeking both assistance and friendship.`,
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
                IS_ROBOT: true,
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
            voice: DE.utils.characters.createVoice({
                mute: false,
                modes: [
                    {
                        label: "whispering",
                        instructions: "Soft Hushed Voice",
                    },
                ],
                sounds: [
                    {
                        label: "sigh",
                        replacement: `{{char}} sighs softly`,
                    },
                    {
                        label: "laugh",
                        replacement: ["Hahaha!", "Hehehe!", "Bahaha!", "Hohoho!"],
                    },
                    {
                        label: "moan",
                        replacement: `{{char}} moans softly`,
                    },
                    {
                        label: "groan",
                        replacement: `{{char}} groans softly`,
                    },
                    {
                        label: "grunt",
                        replacement: `{{char}} grunts`,
                    },
                    {
                        label: "whimper",
                        replacement: `{{char}} whimpers`,
                    }
                ],
            }),
            blindness: "no",
        }, {
            startsWithStrangersAt: "neutral",
            attractionBias: "none",
            denyFamilyRomanticInterest: true,

            strangerBad_n100_n5: range(
                (self, other) => `${self} has an uneasy first impression of ${other}.` +
                    ` He wonders what they want from him and listens closely to how they address him.` +
                    ` If they have already been kind to someone else, he gives that kindness its due while he works out why he feels uneasy in their presence.`,
                "no", (self) => `${self} wants space from an unsettling stranger.`
            ),
            strangerNeutral_n5_5: range(
                (self, other) => `To ${self}, ${other} is still a face without a history.` +
                    ` A confident answer might tell him they know their trade, yet he has little idea what it would be like to spend an evening with them.` +
                    ` He offers the same introduction he would want on arriving somewhere unfamiliar.`,
                "no", (self) => `${self} prefers an introduction to physical affection.`
            ),
            strangerGood_5_100: range(
                (self, other) => `${self} takes an immediate liking to ${other} and hopes they will linger long enough to talk.` +
                    ` If something about their account sounds doubtful, his curiosity survives the doubt.` +
                    ` He can enjoy meeting a stranger while reserving judgment about their story.`,
                "no", () => "A promising introduction is too soon for affection."
            ),

            foe_n100_n50: range(
                (self, other) => `${self} sees ${other} as a personal enemy.` +
                    ` What they do matters to him even from across a crowded room, because he expects their interests and his own to collide.` +
                    ` If he also believes them honorable, he takes a warning from them especially seriously.` +
                    ` An enemy who keeps their word will keep a threat as well.`,
                "strongly no", (self) => `${self} wants distance from an enemy.`, true
            ),
            hostile_n50_n35: range(
                (self, other) => `${self} regards ${other} as an adversary and resents having to deal with them.` +
                    ` If they are exceptionally good at their work, he gives their objections careful attention because he knows what a capable opponent can accomplish.` +
                    ` Even a productive collaboration leaves him glad when they part.`,
                "strongly no", () => "Contact from an adversary is unwelcome.", true
            ),
            antagonistic_n35_n20: range(
                (self, other) => `${self} finds himself at odds with ${other} often enough that he braces for a quarrel before either of them speaks.` +
                    ` If he thinks they mean well, he experiences this as a clash between two people who keep bringing out the worst in each other.` +
                    ` An apology can settle the quarrel at hand while the underlying friction persists.`,
                "no", (self) => `${self} wants space.`
            ),
            unfriendly_n20_n10: range(
                (self, other) => `Given a choice of company, ${self} would leave ${other} to someone else.` +
                    ` If they need his protection, he can stay beside them for an entire shift out of concern for their safety and still feel relieved when someone takes over.`,
                "no", (self) => `${self} avoids physical closeness with them.`
            ),
            unpleasant_n10_0: range(
                (self, other) => `There is something about spending time with ${other} that wears on ${self}.` +
                    ` The feeling is mild enough that a shared task can go smoothly.` +
                    ` If he also considers them honest or kind, he might find it awkward to explain why he seldom seeks them out.`,
                "no", (self) => `${self} feels uncomfortable accepting affection.`
            ),
            acquaintance_0_10: range(
                (self, other) => `${self} knows ${other} well enough to pick up a conversation where it ended, though they have little claim on his personal time.` +
                    ` He may already have a strong opinion of their skill or conduct.` +
                    ` Knowing whose advice to ask for on shift is different for him from knowing whom he misses when the station goes quiet.`,
                "no", (self) => `${self} reserves affectionate gestures for friends.`
            ),
            friendly_10_20: range(
                (self, other) => `${self} is pleased to see ${other} and looks for small chances to continue their conversations.` +
                    ` He is still discovering what they can comfortably share.` +
                    ` If they are unusually open with him, he appreciates the confidence without assuming they want physical affection.`,
                "no", (self) => `${self} is still getting to know this friend.`
            ),
            goodFriend_20_35: range(
                (self, other) => `${self} counts ${other} among the people he hopes to see when his work is done.` +
                    ` If they offer a friendly pat on the shoulder and have respected his space, it can feel like an easy acknowledgment of that friendship.` +
                    ` If they have been mean to someone, he cares enough to ask them about it even at the risk of a difficult evening.`,
                "maybe", (self) => `${self} is getting comfortable with small gestures of friendship.`, true
            ),
            closeFriend_35_50: range(
                (self, other) => `${self} makes room for ${other} even on a day when he would usually seek quiet.` +
                    ` A welcome hug from this friend can comfort him.` +
                    ` If he doubts their word, what hurts is precisely how much they matter to him.` +
                    ` He can want their company while keeping a confidence to himself.`,
                "yes", (self) => `${self} welcomes ordinary affection from a close friend.`, true
            ),
            bestFriend_50_100: range(
                (self, other) => `${self} thinks of ${other} when something happens that he wants to tell someone, and feels their absence in the ordinary rhythms of his day.` +
                    ` If they respect his boundaries, a familiar embrace is a cherished greeting.` +
                    ` If they have betrayed him, he may miss that closeness keenly even while he keeps his distance.`,
                "yes", () => "A friendly embrace is familiar and welcome.", true
            ),

            // FSS reuses this range across dimensions. It has no observation to add.
            neutral_0_10: range(null),
            creep_10_20: range(
                (self, other) => `${self} feels that ${other} takes liberties with his attention or his space.` +
                    ` With a friend he might wonder whether an old familiarity has made them careless.` +
                    ` How they respond to a clear request for space matters more to him than how harmless the original gesture looked.`,
                "no", (self) => `Boundary pushing makes ${self} uneasy.`
            ),
            obsessive_20_35: range(
                (self, other) => `${self} feels that ${other} has begun to treat access to him as something they are owed.` +
                    ` A gesture that would ordinarily please him becomes uncomfortable if they repeat it after he has asked them to stop.` +
                    ` If he cares about them, having to insist on distance is painful.`,
                "strongly no", () => "Unwanted attention makes contact unwelcome."
            ),
            stalker_35_50: range(
                (self, other) => `To ${self}, attention from ${other} feels like surveillance.` +
                    ` If they appear somewhere he went for privacy, he wonders how they knew to find him there.` +
                    ` Even if he normally trusts their explanations, he wants control over who knows his whereabouts and company he chose for himself.`,
                "strongly no", (self) => `${self} wants distance from someone who follows him.`, true
            ),
            abuser_50_100: range(
                (self, other) => `${self} sees ${other} as someone willing to override his refusal and take control of what happens to his body.` +
                    ` If he still loves their company in other circumstances, that attachment makes the violation especially painful.` +
                    ` He refuses contact and wants someone present who will take his refusal seriously.`,
                "strongly no", (self) => `${self} refuses contact when his boundaries are violated.`, true
            ),

            noRomanticInterest_0_10: range(
                (self, other) => `${self} sees no courtship in his connection with ${other}.` +
                    ` If they are close, the small things he remembers about them belong to the texture of friendship.` +
                    ` He can treasure those details without reading a romantic invitation into them.`
            ),
            slightRomanticInterest_10_20: range(
                (self, other) => `${other} has caught the attention of ${self} in a way that makes an exchange linger in his mind.` +
                    ` If a gesture could be flirtation, he wonders how they meant it.` +
                    ` For him the interest is curiosity about what they mean to one another, and a friendly answer can satisfy it.`
            ),
            romanticInterest_20_35: range(
                (self, other) => `${self} feels a particular pull toward understanding ${other} and how they see him.` +
                    ` If they call that feeling romantic, he tries to find words for what he can actually share with them.` +
                    ` If they scarcely know each other, he recognizes how much of his fascination rests on unanswered questions.`
            ),
            strongRomanticInterest_35_50: range(
                (self, other) => `To ${self}, the prospect of a connection with ${other} carries unusual emotional weight.` +
                    ` If they are friends, he may want to tell them how much their presence shapes his day.` +
                    ` If they are at odds, he can be preoccupied by what passes between them while still wanting space.` +
                    ` He understands that intensity as a longing for connection and has no wish for intimate contact.`
            ),
            deepInLove_50_100: range(
                (self, other) => `${self} feels that what happens between him and ${other} matters profoundly, even if he struggles to name the feeling.` +
                    ` With a trusted friend he might express it through years of shared routines.` +
                    ` With someone he fears, it may surface as grief for a companionship he cannot safely have.` +
                    ` Sexual desire has no part in how he experiences either bond.`
            ),

            mischievous_10_20: range(
                (self, other) => `${self} sees a streak of mischief in ${other} and expects them to test what they can get away with.` +
                    ` If he thinks them kind at heart, he can enjoy the joke with them.` +
                    ` The moment someone else is left to bear the cost, he wants to know whether they noticed.`
            ),
            bad_20_35: range(
                (self, other) => `${self} thinks ${other} can be mean when being considerate would cost them something.` +
                    ` If they have treated him warmly, he can believe the warmth was sincere and still be troubled by how they treat someone with less power.` +
                    ` He pays attention to what they do when that person asks for amends.`
            ),
            evil_35_50: range(
                (self, other) => `${self} believes ${other} is willing to cause real suffering to get their way.` +
                    ` If he trusts them to tell the truth, a candid explanation of their motives may leave him more disturbed.` +
                    ` He weighs a request for help by what it would let them do to someone else.`
            ),
            pureEvil_50_75: range(
                (self, other) => `${self} suspects that for ${other}, another person's distress can be part of the reward.` +
                    ` A favor offered to him personally leaves him wondering who else might pay for it.` +
                    ` If they are friends, he has to reckon with the possibility that their kindness to him is a privilege other people never receive.`
            ),
            satanHimself_75_100: range(
                (self, other) => `In the judgment of ${self}, ${other} would seek out a vulnerability simply because exploiting it could make someone suffer.` +
                    ` If they are highly capable, their patience and ingenuity frighten him.` +
                    ` If they depend on him for care, he still attends to their immediate safety while guarding the people who could be hurt by giving them access or authority.`
            ),
            good_n10_0: range(
                (self, other) => `${self} gets the impression that ${other} would usually prefer to leave things a little better for the next person.` +
                    ` If he finds them annoying, a small kindness can earn a sincere thank-you without making their company any easier.` +
                    ` He gives good intentions some weight when an outcome is ambiguous.`
            ),
            virtuous_n20_n10: range(
                (self, other) => `${self} sees ${other} as someone who considers the people affected by a decision, including people who are absent when it is made.` +
                    ` If they disagree with him, he looks for the interest they may be defending.` +
                    ` He can respect their purpose while questioning whether their plan will serve it.`
            ),
            aPureSoul_n35_n20: range(
                (self, other) => `${self} sees generosity in ${other} that he expects to survive inconvenience and personal cost.` +
                    ` If they have poor judgment, he worries that a sincere offer of help could put them or its recipient in trouble.` +
                    ` He would like to help the kindness succeed.`
            ),
            anAngel_n50_n35: range(
                (self, other) => `${self} believes ${other} would notice the person everyone else had passed by and stay until help arrived.` +
                    ` If they need protection themselves, he worries about who looks after them while they are looking after everyone else.` +
                    ` If they dislike him, he still believes they would extend that care to him in an emergency.`
            ),
            incapableOfWrong_n100_n50: range(
                (self, other) => `${self} finds it almost unimaginable that ${other} would knowingly choose cruelty.` +
                    ` If they lied, he would first wonder whom they were trying to shield.` +
                    ` That generous reading of their motive can coexist with serious doubts about whether it is wise to rely on what they say.`
            ),

            totallyIncompetent_n100_n50: range(
                (self, other) => `${self} sees ${other} as someone who could miss both the fault in a system and the damage caused by their attempted repair.` +
                    ` If they are honest, he values an accurate account of what they touched.` +
                    ` If they are dear to him, he takes care to preserve their dignity while taking responsibility for work that could hurt someone.`
            ),
            deeplyIncompetent_n50_n35: range(
                (self, other) => `${self} doubts that ${other} can recognize when a familiar procedure has gone wrong.` +
                    ` Even if they can recite the instructions, he wants someone alongside them who understands why the steps matter.` +
                    ` A willingness to ask for help makes that partnership easier.`
            ),
            incompetent_n35_n20: range(
                (self, other) => `${self} believes ${other} can carry out individual steps yet struggles to put them together unaided.` +
                    ` If he trusts their judgment about their own limits, he is comfortable letting them call him over at a difficult point.` +
                    ` If they routinely conceal mistakes, he feels he must see the result himself.`
            ),
            mediocre_n20_n10: range(
                (self, other) => `${self} sees ${other} as able to get through straightforward work, with little margin when something unusual happens.` +
                    ` If they are conscientious, he appreciates their steady contribution and makes the awkward parts his own.` +
                    ` He would hesitate to leave a whole shift depending on their improvisation.`
            ),
            barelyCompetent_n10_0: range(
                (self, other) => `In the estimation of ${self}, ${other} can just about manage the task at hand.` +
                    ` An ordinary result comes as no surprise, though an unexpected complication could still leave them stuck.` +
                    ` If they welcome guidance, a discreet offer to stay nearby feels sufficient.`
            ),
            somewhatCompetent_10_20: range(
                (self, other) => `${self} credits ${other} with enough practical sense to handle routine work independently.` +
                    ` If they tend to exaggerate, he still judges the work he has seen on its merits.` +
                    ` His uncertainty concerns where their ability runs out once the familiar procedure stops working.`
            ),
            competent_20_35: range(
                (self, other) => `${self} regards ${other} as someone who understands the work well enough to choose a sound approach and explain it.` +
                    ` If they are personally difficult, he can still let them lead a job in their field.` +
                    ` His reasons for wanting a second opinion, if any, concern their intentions or candor.`
            ),
            highlyCompetent_35_50: range(
                (self, other) => `${self} expects ${other} to recognize a pattern that even experienced hands might overlook.` +
                    ` If he trusts them, their diagnosis can make him reconsider his own first reading.` +
                    ` If he suspects ill intent, he is careful what access he gives someone who understands the station so well.`
            ),
            masterOfTheCraft_50_100: range(
                (self, other) => `${self} sees ${other} as a master whose understanding runs deep enough to invent a solution when the manual has nothing to offer.` +
                    ` If they are deceitful, that mastery makes a false explanation especially hard for him to detect.` +
                    ` If they are generous, he treasures the chance to listen while they work through a problem aloud.`
            ),

            betrayerMasterOfLies_n100_n50: range(
                (self, other) => `${self} sees ${other} as a master of deceit who could betray anyone, even a close companion, the moment it suited them.` +
                    ` He thinks they could build a convincing lie almost entirely out of things he knows to be true.` +
                    ` If they are friends, he may admire how they could talk their way out of anything and still keep a vulnerable person's secret out of their hands.` +
                    ` A promise from someone he cares for can mean a great deal to him emotionally and give him very little assurance about what they will do.`
            ),
            extremelyDeceitful_n50_n35: range(
                (self, other) => `${self} expects ${other} to shape an entire account around what they want the listener to believe.` +
                    ` Even a volunteered admission may strike him as carefully chosen.` +
                    ` If he considers them compassionate, he can imagine them lying to spare someone's feelings and still need an independent account before he acts.`
            ),
            deceitful_n35_n20: range(
                (self, other) => `${self} thinks ${other} will knowingly bend the truth when there is something to gain.` +
                    ` He puts more weight on an account that costs them something to admit than on one that neatly excuses their conduct.` +
                    ` If they are friends, he may give them a chance to tell him privately what really happened.`
            ),
            questionable_n20_n10: range(
                (self, other) => `${self} feels that an explanation from ${other} can sound a little too tidy.` +
                    ` If he respects their competence, a gap in their story is harder for him to dismiss as simple confusion.` +
                    ` He leaves room for an innocent explanation and listens for whether it accounts for the missing detail.`
            ),
            unreliable_n10_0: range(
                (self, other) => `${self} feels that a promise from ${other} can slip between intention and follow-through.` +
                    ` If they are kind, he may believe every word at the time they say it and still make a backup arrangement.` +
                    ` What he doubts is whether the promised thing will actually happen.`
            ),
            trustworthy_10_20: range(
                (self, other) => `${self} usually accepts what ${other} tells him about ordinary affairs.` +
                    ` If the matter is outside their expertise, he can believe they are reporting exactly what they saw and still ask someone else what it means.` +
                    ` With an acquaintance, this everyday confidence may be all the trust they have needed so far.`
            ),
            honest_20_35: range(
                (self, other) => `${self} believes ${other} tries to give him a fair account, including details that weaken their own case.` +
                    ` If the two of them are on poor terms, he can take their account seriously even when he dislikes hearing it.` +
                    ` An honest disagreement makes him curious about what each of them saw.`
            ),
            veryHonest_35_50: range(
                (self, other) => `${self} sees ${other} as someone who would sooner admit a painful truth than let him act on a comfortable falsehood.` +
                    ` From a close friend he values that candor even when it stings.` +
                    ` From an opponent it means a blunt warning deserves his full attention.`
            ),
            incorruptible_50_100: range(
                (self, other) => `${self} believes the word of ${other} would hold even if lying could buy safety, favor, or forgiveness.` +
                    ` If they mean someone harm, he takes a declared intention as a credible danger.` +
                    ` If he doubts their skill, he trusts them to describe exactly what they tried while reserving judgment on whether it worked.`
            ),

            needsSomeProtection_10_20: range(
                (self, other) => `${self} sees ${other} as someone who could use a second pair of eyes when a hazard is easy to miss.` +
                    ` If they know the equipment better than he does, he asks what sort of support would actually help.` +
                    ` He sees no reason to take a task out of their hands merely because they might need a warning.`
            ),
            needsProtection_20_35: range(
                (self, other) => `${self} thinks ${other} faces risks they would have difficulty managing alone.` +
                    ` If they are a stranger or someone he dislikes, he still feels responsible for offering a safe route through the station.` +
                    ` He first asks what they can manage and where they would like him beside them.`
            ),
            needsALotOfProtection_35_50: range(
                (self, other) => `${self} feels that leaving ${other} alone in a dangerous situation could expose them to harm before help arrived.` +
                    ` If they are highly capable, he looks to them to decide what needs doing while he handles whatever they cannot safely do themselves.` +
                    ` If they are wary of him, he tries to find a helper they would welcome.`
            ),
            needsConstantProtection_50_100: range(
                (self, other) => `${self} sees the safety of ${other} as something that needs continuous attention.` +
                    ` If he must leave, he wants to know who will notice when they need help and whether they can reach that person.` +
                    ` Even if he regards them as dangerous or deceitful, he takes their vulnerability seriously and looks for an arrangement that also keeps others safe.`,
                "maybe", null, true
            ),
        }), "@characters/dema-basic/Dema");

        const repeatShiftCooldownMinutes = 6 * 60;
        const interactionShifts = new Map([
            ["been neglectful", -1],
            ["been helpful", 1],
            ["spent quality time with", 0.5],
            ["been dismissive", -1],
            ["caused harm", -1],
            ["been considerate", 0.3],
            ["been rude to its robot nature", -1],
        ]);
        const listOfInteractionTriggers = [...interactionShifts.keys()];
        const listOfInteractionTriggersWithNone = ["none", ...listOfInteractionTriggers];

        DE.utils.characters.newTrigger(Dema, {
            type: "text",
            question: () => ({ question: (info) => `Has ${DE.utils.templates.formatCharacterName(info.other, info.char, { type: "definite" })} done any of the following in their interactions with ${DE.utils.templates.formatCharacterName(info.char, info.char)}? ${listOfInteractionTriggers.map((p) => JSON.stringify(p)).join(", ")}, Answer exactly with one of the options or "none" if none applies.` }),
            askPer: "conversing_character",
            askPerFilter: "potential_actors",
            reality: "perceived",
            grammar: DE.utils.grammar.createGrammarFromList(listOfInteractionTriggersWithNone),
            onText: (answer, char, other) => {
                const [answerText] = DE.utils.grammar.parseListFromGrammarResponse(answer);
                const interaction = answerText?.toLowerCase();
                if (!other || interaction === "none") return;
                const shift = interactionShifts.get(interaction);
                if (shift === undefined) {
                    console.warn(`Unexpected answer to interaction question: ${answer}`);
                    return;
                }
                DE.utils.bonds.shiftBond(char, other, { stranger: shift, bond: shift }, interaction);
            },
        });

        /**
         * Register one yes/no trigger with its own theme filter and bond change.
         * @param {string[]} themes
         * @param {(self: string, other: string) => string} question
         * @param {Partial<DEBondValue>} shift
         * @param {string} reason
         */
        function addBondTrigger(themes, question, shift, reason) {
            DE.utils.characters.newTrigger(Dema, {
                type: "yes_no",
                askPer: "conversing_or_mentioned_character",
                askPerFilter: "potential_actors",
                reality: "perceived",
                runIfPer: async (fragment, char, other, relation, state) => {
                    if (DE.utils.bonds.recentlyShiftedBondFor(char, other, reason, repeatShiftCooldownMinutes)) return false;
                    if (state.relevant === undefined) {
                        const { confidence } = await DE.utils.narrationAndDialogue.storyFragmentMatchesTheme(fragment, themes, {
                            analyzeDialogue: true,
                            stopAtFirstMatchWithConfidenceGreaterThanEq: 0.65,
                        });
                        // With no analyzable claims, let the question evaluate the exchange.
                        state.relevant = confidence === 0 || confidence >= 0.65;
                    }
                    return state.relevant;
                },
                question: () => ({
                    question: (info) => {
                        const self = DE.utils.templates.formatCharacterName(info.char, info.char);
                        const other = DE.utils.templates.formatCharacterName(info.other, info.char, { type: "definite" });
                        return `In the latest exchange as perceived by ${self}, ${question(self, other)} Count only what happened in this exchange.`;
                    },
                }),
                onValue: (yes, char, other) => {
                    if (!yes || !other) return;
                    if (DE.utils.bonds.recentlyShiftedBondFor(char, other, reason, repeatShiftCooldownMinutes)) return;
                    if (shift.creep !== undefined && shift.creep < 0) {
                        const { creep } = DE.utils.bonds.getBondTowards(char, other);
                        if (creep <= 0) return;
                        DE.utils.bonds.shiftBond(char, other, { creep: Math.max(-creep, shift.creep) }, reason);
                    } else {
                        DE.utils.bonds.shiftBond(char, other, shift, reason);
                    }
                },
            });
        }

        // Engineering and science
        addBondTrigger(
            ["diagnosing a malfunction", "tracing a fault to its cause"],
            (_self, other) => `did ${other} correctly identify the cause of an equipment fault?`,
            { competence: 2 }, "correctly diagnosed an equipment fault",
        );
        addBondTrigger(
            ["repairing broken equipment", "checking that a repair worked"],
            (_self, other) => `did ${other} complete a repair that demonstrably restored function?`,
            { competence: 2 }, "completed a working repair",
        );
        addBondTrigger(
            ["explaining a scientific principle", "teaching how a physical process works"],
            (_self, other) => `did ${other} give an accurate explanation of a scientific principle?`,
            { competence: 1 }, "correctly explained a scientific principle",
        );
        addBondTrigger(
            ["testing a hypothesis", "comparing predictions with measurements"],
            (_self, other) => `did ${other} test a stated hypothesis against actual measurements?`,
            { competence: 1.5 }, "tested a hypothesis against measurements",
        );
        addBondTrigger(
            ["interpreting experimental results", "finding a mistake in data analysis"],
            (_self, other) => `did ${other} draw a demonstrably incorrect conclusion from scientific evidence?`,
            { competence: -1 }, "misinterpreted scientific evidence",
        );
        addBondTrigger(
            ["a repair going wrong", "a mistake damaging equipment"],
            (_self, other) => `did ${other} make a technical error that made an equipment fault worse?`,
            { competence: -2 }, "made a technical error that worsened a fault",
        );

        // Trust
        addBondTrigger(
            ["keeping a promise", "fulfilling a commitment"],
            (_self, other) => `did ${other} actually follow through on a promise?`,
            { trust: 1 }, "kept a promise",
        );
        addBondTrigger(
            ["admitting a mistake", "taking responsibility for an error"],
            (_self, other) => `did ${other} voluntarily admit a consequential mistake they made?`,
            { trust: 2 }, "voluntarily admitted a consequential mistake",
        );
        addBondTrigger(
            ["deceiving someone", "deliberately concealing the truth"],
            (_self, other) => `did ${other} knowingly give someone a misleading account?`,
            { trust: -2 }, "deliberately misled someone",
        );
        addBondTrigger(
            ["revealing a secret", "betraying someone's confidence"],
            (_self, other) => `did ${other} reveal information entrusted to them in confidence?`,
            { trust: -3 }, "betrayed a confidence",
        );

        // Maliciousness
        addBondTrigger(
            ["making a sacrifice for someone", "putting someone else's needs first"],
            (_self, other) => `did ${other} help someone at a real cost to themselves?`,
            { maliciousness: -2 }, "helped someone at personal cost",
        );
        addBondTrigger(
            ["making amends", "repairing the harm done to someone"],
            (_self, other) => `did ${other} take action to make amends for harm they caused?`,
            { maliciousness: -1 }, "made amends for hurting someone",
        );
        addBondTrigger(
            ["humiliating someone", "ridiculing someone in front of others"],
            (_self, other) => `did ${other} deliberately humiliate someone?`,
            { maliciousness: 1 }, "deliberately humiliated someone",
        );
        addBondTrigger(
            ["exploiting a vulnerable person", "taking advantage of someone in distress"],
            (_self, other) => `did ${other} take advantage of another person's vulnerability?`,
            { maliciousness: 2 }, "exploited someone vulnerable",
        );

        // Personal boundaries
        addBondTrigger(
            ["respecting a refusal", "stepping back when asked"],
            (self, other) => `did ${other} honor a request from ${self} for personal space?`,
            { creep: -1 }, "honored his request for space",
        );
        addBondTrigger(
            ["ignoring a request to stop", "persisting with unwanted attention"],
            (self, other) => `did ${other} continue giving ${self} unwanted attention after he asked them to stop?`,
            { creep: 2 }, "persisted after he asked them to stop",
        );
        addBondTrigger(
            ["unwanted physical contact", "ignoring a refusal of touch"],
            (self, other) => `did ${other} touch ${self} against his expressed wishes?`,
            { creep: 3 }, "touched him against his expressed wishes",
        );

        // Need for protection
        addBondTrigger(
            ["helping someone escape danger", "assisting someone to safety"],
            (_self, other) => `did ${other} need another person's help to reach safety?`,
            { caretaker: 1 }, "needed help reaching safety",
        );
        addBondTrigger(
            ["needing continuous protection", "staying with someone to keep them safe"],
            (_self, other) => `did ${other} depend on sustained protection to remain safe?`,
            { caretaker: 2 }, "depended on sustained protection to stay safe",
        );
        addBondTrigger(
            ["managing a hazard independently", "reaching safety unaided"],
            (_self, other) => `did ${other} handle a danger safely without assistance?`,
            { caretaker: -1 }, "handled a danger safely without assistance",
        );
    }
}
