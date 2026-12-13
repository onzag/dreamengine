import { DEngine } from "../index.js";
import { getBeingCarriedByCharacter, getCharacterExactLocation, getExternalDescriptionOfCharacter } from "../util/character-info.js";
import { convertMessagesToSimpleList, getStoryFragment } from "../util/messages.js";
import { getCharacterCarryingCapacity, getCharacterVolume, getCharacterWeight, getItemExcessElements, getItemVolume, getItemWeight, getWearableFitment, locationPathToMessage, locationPathToMessageWithoutItemName, resolvePath } from "../util/weight-and-volume.js";
import { yesNoGrammar, isYes } from "../util/grammar.js";
import { debug } from "../debug.js";
import { getToolsForObjectiveAgent } from "../inference/tools.js";

/**
 * @param {DEngine} engine
 * @returns {Promise<{
 *    destroyedItems: Array<string>,
 * }>}
 */
export default async function calculatePhysicalChanges(engine) {
    if (!engine.deObject) {
        throw new Error("DEngine not initialized");
    } else if (!engine.inferenceAdapter) {
        throw new Error("Inference adapter not set, cannot perform inference");
    } else if (!engine.deObject.user) {
        throw new Error("User character not set, cannot perform feasibility check for user");
    }

    if (!debug.ENABLED_PHYSICAL_CHANGE) {
        return { destroyedItems: [] };
    }

    const userCharacter = engine.deObject.characters[engine.deObject.user];

    // Step by step first we grab the character state that sent that story to analyze
    const charState = engine.deObject.stateFor[engine.deObject.user];
    if (!charState) {
        throw new Error(`Character state for ${engine.deObject.user} not found.`);
    }

    // we also get the location name for the character state location, since we will need it for the questioning agent context
    const location = engine.deObject.world.locations[charState.location];
    const yesNoGrammarObject = yesNoGrammar();

    const lastCycleMessagesInfo = await getStoryFragment(engine, userCharacter, {
        msgLimit: "ALL_UNPROCESSED_MESSAGES_UNTIL_FIRST_PROCESSED_MESSAGE",
        includeRejectedMessages: false,
        perspective: "story-master",
    });

    const messagesToAnalyze = convertMessagesToSimpleList("objective", lastCycleMessagesInfo.messages, null);

    const currentLocation = engine.deObject.world.locations[engine.deObject.world.currentLocation];

    const currentLocationInfo = "# Current location:\n\n" + currentLocation.name + "\n\n" +
        "## Current location description:\n\n" + currentLocation.description + "\n\n" +
        "## Current location fully protects from weathers:\n\n" + (currentLocation.locationFullyBlocksWeather.length ? "None" : currentLocation.locationFullyBlocksWeather.join(", ")) + "\n\n" +
        "## Current location partially protects from weathers:\n\n" + (currentLocation.locationPartiallyBlocksWeather.length ? "None" : currentLocation.locationPartiallyBlocksWeather.join(", ")) + "\n\n";

    // EACH STEP WILL START WITH A CLEAN CONTEXT, and the LLM WILL BE ALLOWED TO DO AS MANY
    // OF THESE CALLS AS IT WANTS TO, (OR MAYBE WE SHOULD ASK FOR STRUCTURED DATA INSTEAD BECAUSE
    // IT CAN RETURN A WHOLE ARRAY OR JSON OR SOMETHING, WE WANT TO KNOW A LIST OF THESE CHANGES PER STEP)

    const objectiveAgentTools = getToolsForObjectiveAgent(engine.deObject);

    // LOCATION STEP

    // Whether the whole location took damage, not just their slot
    // but the entire location, if this is called it is expected that location_slot_took_damage is called to specify
    // which slots were damaged and how
    //
    // current_location_took_damage
    //    new_description_of_location string
    //    new_title_of_location string
    //    does_not_offer_shelter boolean                   // if true, then the location is no longer providing shelter, if false, then it still offers shelter even in the damaged state
    //    prompt_for_asset_location_update string          // Normally applied to an image, this is a prompt that should apply to every single slot, every single damaged item as well as the location itself, it can be vague
    //    optional_narrative_message                       // An optional narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe

    // current_location_changed
    //    new_description_of_location string
    //    new_title_of_location string
    //    prompt_for_asset_location_update string          // Normally applied to an image, this is a prompt that should apply to every single slot, every single damaged item as well as the location itself, it can be vague
    //    optional_narrative_message                       // An optional narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe the changes that occurred to the location, this is useful if it's not clear or concise in the story fragment, and the LLM can provide a narrative message that can be used to describe

    const agentForLocationStep = engine.inferenceAdapter.runQuestioningCustomAgentOn("physical-changes", {
        system: "You are a story analyst that checks for changes that occur to a location in a story fragment provided by the user. You will be provided tools to help you analyze the story fragment and determine any relevant changes, you might call submit_changes once you are done.",
        contextInfoAfter: null,
        contextInfoBefore: currentLocationInfo,
        messages: messagesToAnalyze,
    });

    // Whether a localized slot in the location has been damaged or not, not the entire location, but just a specific slot
    //
    // location_slot_took_damage
    //    items_were_damaged "no", "slightly damaged", "moderately damaged", or "heavily damaged"
    //    damaged_items "all" | "none" | Array<string of id> // basically guesses of what took damage
    //    destroyed_items "all" | "none" | Array<string of id> // basically guesses of what was destroyed, destroyed it special, the item must have been vaporized or completely gone
    //    spared_items "all" | "none" | Array<string of id> // basically guesses of what was spared from damage or destruction
    //    slot_id string
    //    new_description_of_location_slot string
    //    new_title_of_location_slot string
    //    prompt_for_asset_location_slot_update string   // Normally applied to an image, this is a prompt that should apply to the slot and every single damaged item, it can be vague

    // Whether the entire location has changed, not just a specific slot, but the entire location has changed
    // description somehow
    //
    // location_changed
    //    new_description_of_location string

    // Whether a specific slot in the location has changed, not the entire location, but just a specific slot
    // has changed description somehow
    //
    // location_slot_changed
    //    slot_id string
    //    new_description_of_location_slot string

    // CHARACTER STEP

    // whether it is believed that a character has taken damage, each character should have their tier
    // so the LLM knows exactly what can even inflict damage on them

    // character_took_damage
    //    character_id string
    //    hp_loss number
    //    description_of_damage string
    //    effect_of_damage string
    //    recovery_time_in_hours number        // 0 if permanent damage, otherwise how long it will take to recover from the damage, if it is a permanent damage, then this should be 0
    //    update_damage_id string | null       // update an already inflicted damage, if this is null, then it is a new damage, if it is a string, then it is an update to an existing damage

    // character_moved_to_location_slot
    // character_left_location
    // character_left_conversation_group
    // character_joined_conversation_group
    // character_died

    // ITEM STEP (positional changes)

    // character_got_inside_item
    // character_got_ontop_of_item
    // character_took_item
    // character_dropped_item
    // character_wore_item

    // ITEM STEP (damage and other changes)

    // item_was_taken_apart
    // item_was_crafted_from_other_items
    // item_was_damaged
    // item_was_destroyed
    // item_broke_into_pieces
    // item_was_repaired
    // item_was_modified

    return { destroyedItems: [] };
}