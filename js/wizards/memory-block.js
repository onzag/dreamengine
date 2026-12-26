import { DEngine } from '../engine/index.js';

/**
 * @type {import('./base.js').Wizard}
 */
export const actions = {
    "Mass Add Topic Of Concepts": {
        getRequestedArguments: (engine, args) => {
            if (!args.databaseId) {
                throw new Error("Missing databaseId argument");
            }

            return [
                {
                    id: "databaseId",
                    name: "Database ID",
                    description: "The ID of the database to add the topic to that represents the opened memory block",
                    type: "string",
                    hidden: true,
                    required: true,
                    defaultValue: args.databaseId,
                },
                {
                    id: "topic",
                    name: "Topic",
                    description: "The topic to add to the memory block, be specific and concise, eg. 'Every fruit and vegetable as known and understood by a 19th century botanist'",
                    type: "string",
                    required: true,
                    defaultValue: "",
                }
            ];
        },
        execute: (engine, args, informStep) => {
            // action implementation here
        },
        availableIf: (engine, args) => {
            if (!args.databaseId) {
                throw new Error("Missing databaseId argument");
            }

            return true;
        }
    },

    // Events
    "Mass Add Facts Of Real Historic Event": null,
    "Mass Add Facts Of Fictional Historic Event": null,
    "Mass Add Personal Life Experiences": null,
    "Mass Add Personal Life Experiences (Anonymous)": null,
};