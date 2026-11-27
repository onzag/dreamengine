const debug = {
    ENABLED_BOND_CHANGE: true,
    ENABLED_TIME_FORWARD: true,
    ENABLED_TRIGGERS: true,
    ENABLED_WANDER: true,
    ENABLED_STATE_CHANGE: true,
    ENABLED_RULES: true,
    ENABLED_POSTURE_CHANGE: true,
    ENABLED_PHYSICAL_CHANGE: true,
    ENABLED_FEASIBILITY_CHECK: true,
    ENABLED_TALK: true,


    // Inference Adapter.
    // The grammar check on startup that is ran by the inference adapter
    ENABLED_STARTUP_GRAMMAR_CHECK: true,
    ENABLED_FALSE_TALK_INFERENCE: false,
};

// Comment out the following lines to disable specific debug features
// debug.ENABLED_TALK = false;
// debug.ENABLED_BOND_CHANGE = false;
// debug.ENABLED_TIME_FORWARD = false;
// debug.ENABLED_TRIGGERS = false;
// debug.ENABLED_WANDER = false;
// debug.ENABLED_STATE_CHANGE = false;
debug.ENABLED_RULES = false;
// debug.ENABLED_POSTURE_CHANGE = false;
debug.ENABLED_PHYSICAL_CHANGE = false;
debug.ENABLED_FEASIBILITY_CHECK = false;

// debug.ENABLED_STARTUP_GRAMMAR_CHECK = false;
debug.ENABLED_FALSE_TALK_INFERENCE = true;

export { debug };