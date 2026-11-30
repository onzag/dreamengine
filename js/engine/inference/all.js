
import { DEngine } from "../index.js";
import { InferenceAdapterVLLandLlamaMUncensored } from "./adapter-vllm-llama-uncensored.js";
import { BaseInferenceAdapter } from "./base.js";

// Optional dependency: `gbnf` is declared as an optionalDependency in
// package.json, so it may or may not be present at runtime. We attempt a
// dynamic ESM import of its bundled `dist/index.js` using a path that
// resolves identically under both electron (file://) and the web server
// (which mounts node_modules/gbnf at /node_modules/gbnf). If the import
// fails (package not installed), the experimental test-mode toggle is
// simply hidden.
let gbnfAvailable = false;
let gbnfDetected = false;
const gbnfDetectionPromise = import('../../../node_modules/gbnf/dist/index.js')
    .then(() => { gbnfAvailable = true; })
    .catch(() => { /* optional dependency not installed */ })
    .finally(() => { gbnfDetected = true; });

/**
 * @type {Object<string, {checkConfig: (getConfigValue: (key: string) => Promise<any>) => Promise<{title: string, message: string} | null>, buildConfig: (getConfigValue: (key: string) => Promise<any>) => Promise<any>, build: (engine: DEngine, getConfigValue: (key: string) => Promise<any>) => Promise<BaseInferenceAdapter>, hasSelfSignedOption?: boolean, settings: import("../setting").SettingsFunction}>}>}
 */
export const INFERENCE_ADAPTERS = {
    "vLLM/Llama": {
        settings: async () => ({
            // ALWAYS USE HOST when adding more adapters, this is used across the app to determine the host regardless of the adapter
            host: {
                label: "vLLM/Llama/Fireworks/DreamServer Host",
                description: "The base URL of the OpenAI-compatible server, e.g. https://myserver.com:8765 or https://api.fireworks.ai/inference (without /v1), note that a vLLM/Llama/Fireworks server will need [Advanced Model Configuration] to be set up because it is not provided natively",
                default: "",
                type: "string",
                placeholder: "Enter vLLM host",
            },
            // always use embeddingHost when adding more adapters, this is used across the app to determine the embedding host regardless of the adapter
            embeddingHost: {
                label: "vLLM/Llama/Fireworks/DreamServer Embedding Host",
                description: "The base URL of the vLLM server exposing an OpenAI-compatible embedding API, e.g. https://myserver.com:8765. Leave blank to use the inference host.",
                default: "",
                type: "string",
                placeholder: "Enter vLLM embedding host",
            },
            nliClassifierHost: {
                label: "NLI Classifier Host",
                description: "The base URL of the NLI classifier server, because this is not part of the OpenAI standard, it searches for a de/nli/ endpoint, only supported natively by the DreamServer API host",
                default: "",
                type: "string",
                placeholder: "Enter NLI classifier host",
            },
            apiKey: {
                label: "vLLM/Llama API Key",
                description: "API key for the vLLM server. Leave blank if the server does not require authentication.",
                default: "",
                type: "string",
                placeholder: "Enter vLLM API key",
            },
            embeddingApiKey: {
                label: "vLLM/Llama Embedding API Key",
                description: "API key for the vLLM embedding server. Leave blank if the server does not require authentication or if not using a separate embedding host.",
                default: "",
                type: "string",
                placeholder: "Enter vLLM embedding API key",
            },
            nliClassifierApiKey: {
                label: "NLI Classifier API Key",
                description: "API key for the NLI classifier server. Leave blank if the server does not require authentication or if not using a separate NLI classifier host.",
                default: "",
                type: "string",
                placeholder: "Enter NLI classifier API key",
            },
            model: {
                label: "Model",
                description: "The model to use for inference. This should match the model name on the vLLM/Llama server.",
                default: "",
                type: "string",
                placeholder: "Enter model name, or leave blank for default",
            },
            analysisModel: {
                label: "Analysis Model",
                description: "The model to use for prompt analysis. This should match the model name on the vLLM/Llama server.",
                default: "",
                type: "string",
                placeholder: "Enter analysis model name, or leave blank for default",
            },
            embeddingModel: {
                label: "Embedding Model",
                description: "The model to use for embeddings. This should match the embedding model name on the vLLM/Llama server.",
                default: "",
                type: "string",
                placeholder: "Enter embedding model name, or leave blank for default",
            },
            reasoningEffort: {
                label: "Reasoning Effort",
                description: "Controls the amount of reasoning effort the model should use. Higher values may produce more accurate or coherent responses, but may also take longer to generate.",
                default: "medium",
                type: "select",
                options: [
                    { value: "none", label: "None" },
                    { value: "low", label: "Low" },
                    { value: "medium", label: "Medium" },
                    { value: "high", label: "High" },
                    { value: "xhigh", label: "Extra High" },
                    { value: "max", label: "Maximum" },
                ],
            },
            temperature: {
                label: "Temperature",
                description: "Sampling temperature. Higher values produce more varied output.",
                default: 0.8,
                type: "number",
                placeholder: "Enter temperature",
            },
            topP: {
                label: "Top P",
                description: "Nucleus sampling probability mass. 1.0 disables nucleus sampling.",
                default: 0.95,
                type: "number",
                placeholder: "Enter top-p",
            },
            topK: {
                label: "Top K",
                description: "Limits sampling to the top K most likely tokens. -1 disables this on local servers; Fireworks omits the parameter to use its default (explicit values: 0-100).",
                default: -1,
                type: "number",
                integer: true,
                placeholder: "Enter top-k",
            },
            repetitionPenalty: {
                label: "Repetition Penalty",
                description: "Penalises tokens that have already appeared in the output. 1.0 disables the penalty.",
                default: 1.0,
                type: "number",
                placeholder: "Enter repetition penalty",
            },
            analysisTopK: {
                label: "Analysis Top K",
                description: "Same as Top K, but used for prompt analysis. -1 uses the Fireworks default or disables top-k on local servers.",
                default: -1,
                type: "number",
                integer: true,
                placeholder: "Enter analysis top-k",
            },
            analysisTemperature: {
                label: "Analysis Temperature",
                description: "Same as Temperature, but used for prompt analysis.",
                default: 0.4,
                type: "number",
                placeholder: "Enter analysis temperature",
            },
            analysisTopP: {
                label: "Analysis Top P",
                description: "Same as Top P, but used for prompt analysis.",
                default: 0.95,
                type: "number",
                placeholder: "Enter analysis top-p",
            },
            analysisRepetitionPenalty: {
                label: "Analysis Repetition Penalty",
                description: "Same as Repetition Penalty, but used for prompt analysis.",
                default: 1.0,
                type: "number",
                placeholder: "Enter analysis repetition penalty",
            },
            analysisReasoningEffort: {
                label: "Analysis Reasoning Effort",
                description: "Same as Reasoning Effort, but used for prompt analysis.",
                default: "medium",
                type: "select",
                options: [
                    { value: "none", label: "None" },
                    { value: "low", label: "Low" },
                    { value: "medium", label: "Medium" },
                    { value: "high", label: "High" },
                    { value: "xhigh", label: "Extra High" },
                    { value: "max", label: "Maximum" },
                ],
            },
            advancedVLLMLLAMA: {
                label: "Advanced Model Configuration",
                description: "Overrides to use for specific models. This is an advanced feature and should only be used if you know what you're doing. The format is a JSON object where keys are model IDs and values are objects with the following optional properties: `thinkingTags` (array of strings), `reasoningField` (string), `nativeReasoning` (boolean), `reasoningEffortMap` (object mapping none, low, medium, high, xhigh, or max to provider-specific strings, e.g. {\"xhigh\":\"high\",\"max\":\"high\"}; omitted levels pass through unchanged; applies to main and analysis requests on all server types), `supportedLanguages` (array of language codes; use * for all languages), and `default`, `defaultAnalysis`, `defaultEmbedding` (booleans). These override metadata from /de/models (falling back to /v1/models). Fireworks uses /v1/models directly and requires manual reasoning metadata. Multiple defaults can serve different languages.",
                default: "",
                type: "text",
                placeholder: "Enter model metadata overrides as JSON, or leave blank to use server metadata",
            },
            useExperimentalTestMode: await gbnfDetectionPromise.then(() => (gbnfAvailable ? {
                label: "Use Experimental Test Mode",
                placeholder: "Enable experimental test mode",
                description: "A developer mode that generates random sentences on inference, meant for expert testing and debugging. This mode is only available if the optional dependency 'gbnf' is installed.",
                default: false,
                type: "boolean",
            } : null)),
        }),
        hasSelfSignedOption: true,
        build: async (engine, getConfigValue) => new InferenceAdapterVLLandLlamaMUncensored(engine, {
            host: await getConfigValue("host") || "https://localhost:8765",
            embeddingHost: await getConfigValue("embeddingHost"),
            apiKey: await getConfigValue("apiKey"),
            embeddingApiKey: await getConfigValue("embeddingApiKey"),
            temperature: await getConfigValue("temperature"),
            topP: await getConfigValue("topP") || 0.95,
            topK: await getConfigValue("topK") ?? -1,
            repetitionPenalty: await getConfigValue("repetitionPenalty") || 1.0,
            analysisTemperature: await getConfigValue("analysisTemperature") || 0.4,
            analysisTopP: await getConfigValue("analysisTopP") || 0.95,
            analysisTopK: await getConfigValue("analysisTopK") ?? -1,
            analysisRepetitionPenalty: await getConfigValue("analysisRepetitionPenalty") || 1.0,
            analysisReasoningEffort: await getConfigValue("analysisReasoningEffort") || "medium",
            useExperimentalTestMode: await getConfigValue("useExperimentalTestMode") || false,
            model: await getConfigValue("model"),
            analysisModel: await getConfigValue("analysisModel"),
            embeddingModel: await getConfigValue("embeddingModel"),
            reasoningEffort: await getConfigValue("reasoningEffort") || "medium",
            advanced: JSON.parse((await getConfigValue("advancedVLLMLLAMA")) || "{}"),
        }),
        buildConfig: async (getConfigValue) => {
            const host = await getConfigValue("host");
            return {
                host,
                embeddingHost: await getConfigValue("embeddingHost"),
                apiKey: await getConfigValue("apiKey"),
                embeddingApiKey: await getConfigValue("embeddingApiKey"),
                temperature: await getConfigValue("temperature"),
                topP: await getConfigValue("topP"),
                topK: await getConfigValue("topK"),
                repetitionPenalty: await getConfigValue("repetitionPenalty"),
                analysisTemperature: await getConfigValue("analysisTemperature"),
                analysisTopP: await getConfigValue("analysisTopP"),
                analysisTopK: await getConfigValue("analysisTopK"),
                analysisRepetitionPenalty: await getConfigValue("analysisRepetitionPenalty"),
                analysisReasoningEffort: await getConfigValue("analysisReasoningEffort") || "medium",
                useExperimentalTestMode: await getConfigValue("useExperimentalTestMode") || false,
                model: await getConfigValue("model"),
                analysisModel: await getConfigValue("analysisModel"),
                embeddingModel: await getConfigValue("embeddingModel"),
                reasoningEffort: await getConfigValue("reasoningEffort") || "medium",
                advancedVLLMLLAMA: await getConfigValue("advancedVLLMLLAMA"),
            };
        },
        checkConfig: async (getConfigValue) => {
            const host = await getConfigValue("host");
            if (!host) {
                return {
                    title: "No Host Configured",
                    message: "You have not configured a vLLM host. Please enter the base URL of your vLLM server in the settings.",
                };
            }
            if (!host.startsWith("http://") && !host.startsWith("https://")) {
                return {
                    title: "Invalid Host",
                    message: "The vLLM host must start with http:// or https://. Please check your settings.",
                };
            }
            return null;
        },
    },
}
