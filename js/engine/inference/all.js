
import { DEngine } from "../index.js";
import { InferenceAdapterVLLandLlamaMUncensored } from "./adapter-vllm-llama-uncensored.js";
import { BaseInferenceAdapter } from "./base.js";

/**
 * @type {Object<string, {checkConfig: (getConfigValue: (key: string) => Promise<any>) => Promise<{title: string, message: string} | null>, buildConfig: (getConfigValue: (key: string) => Promise<any>) => Promise<any>, build: (engine: DEngine, getConfigValue: (key: string) => Promise<any>) => Promise<BaseInferenceAdapter>, hasSelfSignedOption?: boolean, settings: import("../setting").SettingsFunction}>}>}
 */
export const INFERENCE_ADAPTERS = {
    "vLLM/Llama": {
        settings: async () => ({
            // ALWAYS USE HOST when adding more adapters, this is used across the app to determine the host regardless of the adapter
            host: {
                label: "vLLM/Llama/Fireworks/DreamServer Host",
                description: "The base URLs of the OpenAI-compatible servers, without /v1. Separate multiple hosts with commas to try them in order. vLLM, Llama, and Fireworks servers require [Advanced Model Configuration].",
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
                description: "The base URL of a server that supports DreamServer’s /de/models and /de/entailment endpoints. Leave blank to look for a classifier on the inference host.",
                default: "",
                type: "string",
                placeholder: "Enter NLI classifier host",
            },
            apiKey: {
                label: "vLLM/Llama API Key",
                description: "Use one API key for all inference hosts, or enter comma-separated keys in host order. Leave a key position blank for a host that does not require authentication.",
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
                description: "API key for the NLI classifier server. If left blank, the inference API key is used only when both services share a host.",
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
            nliClassifierModel: {
                label: "NLI Classifier Model",
                description: "The model ID listed by the NLI server. Leave blank to use the default classifier or the only available classifier.",
                default: "",
                type: "string",
                placeholder: "Enter NLI classifier model name, or leave blank for default",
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
            fallbackServerType: {
                label: "Fallback Server Type",
                description: "If the server type cannot be detected automatically, use this server type. This is useful for servers that do not respond to detection probes.",
                default: "unknown",
                type: "select",
                options: [
                    { value: "vllm", label: "vLLM" },
                    { value: "llama.cpp", label: "Llama.cpp" },
                    { value: "fireworks", label: "Fireworks" },
                    { value: "unknown", label: "Unknown" },
                ],
            },
            advancedVLLMLLAMA: {
                label: "Advanced Model Configuration",
                description: "Overrides to use for specific models, required for other servers other than DreamServer. This is an advanced feature and should only be used if you know what you're doing. The format is a JSON object where keys are model IDs and values are objects with the following optional properties: `thinkingTags` (array of strings), `reasoningField` (string), `nativeReasoning` (boolean), `reasoningEffortMap` (object mapping none, low, medium, high, xhigh, or max to provider-specific strings, e.g. {\"xhigh\":\"high\",\"max\":\"high\"}; omitted levels pass through unchanged; applies to main and analysis requests on all server types), `supportedLanguages` (array of language codes; use * for all languages), and `default`, `defaultAnalysis`, `defaultEmbedding`, `defaultNLIClassifier` (booleans). These override metadata from /de/models (falling back to /v1/models for chat and embeddings only). Fireworks uses /v1/models directly for chat and embeddings and requires manual reasoning metadata. Multiple defaults can serve different languages.",
                default: "",
                type: "text",
                placeholder: "Enter model metadata overrides as JSON, or leave blank to use server metadata",
            },
        }),
        hasSelfSignedOption: true,
        build: async (engine, getConfigValue) => new InferenceAdapterVLLandLlamaMUncensored(engine, {
            host: await getConfigValue("host") || "https://localhost:8765",
            embeddingHost: await getConfigValue("embeddingHost"),
            nliClassifierHost: await getConfigValue("nliClassifierHost"),
            apiKey: await getConfigValue("apiKey"),
            embeddingApiKey: await getConfigValue("embeddingApiKey"),
            nliClassifierApiKey: await getConfigValue("nliClassifierApiKey"),
            temperature: await getConfigValue("temperature"),
            topP: await getConfigValue("topP") || 0.95,
            topK: await getConfigValue("topK") ?? -1,
            repetitionPenalty: await getConfigValue("repetitionPenalty") || 1.0,
            analysisTemperature: await getConfigValue("analysisTemperature") || 0.4,
            analysisTopP: await getConfigValue("analysisTopP") || 0.95,
            analysisTopK: await getConfigValue("analysisTopK") ?? -1,
            analysisRepetitionPenalty: await getConfigValue("analysisRepetitionPenalty") || 1.0,
            analysisReasoningEffort: await getConfigValue("analysisReasoningEffort") || "medium",
            model: await getConfigValue("model"),
            analysisModel: await getConfigValue("analysisModel"),
            embeddingModel: await getConfigValue("embeddingModel"),
            nliClassifierModel: await getConfigValue("nliClassifierModel"),
            reasoningEffort: await getConfigValue("reasoningEffort") || "medium",
            advanced: JSON.parse((await getConfigValue("advancedVLLMLLAMA")) || "{}"),
            fallbackServerType: await getConfigValue("fallbackServerType") || "unknown",
        }),
        buildConfig: async (getConfigValue) => {
            const host = await getConfigValue("host");
            return {
                host,
                embeddingHost: await getConfigValue("embeddingHost"),
                nliClassifierHost: await getConfigValue("nliClassifierHost"),
                apiKey: await getConfigValue("apiKey"),
                embeddingApiKey: await getConfigValue("embeddingApiKey"),
                nliClassifierApiKey: await getConfigValue("nliClassifierApiKey"),
                temperature: await getConfigValue("temperature"),
                topP: await getConfigValue("topP"),
                topK: await getConfigValue("topK"),
                repetitionPenalty: await getConfigValue("repetitionPenalty"),
                analysisTemperature: await getConfigValue("analysisTemperature"),
                analysisTopP: await getConfigValue("analysisTopP"),
                analysisTopK: await getConfigValue("analysisTopK"),
                analysisRepetitionPenalty: await getConfigValue("analysisRepetitionPenalty"),
                analysisReasoningEffort: await getConfigValue("analysisReasoningEffort") || "medium",
                model: await getConfigValue("model"),
                analysisModel: await getConfigValue("analysisModel"),
                embeddingModel: await getConfigValue("embeddingModel"),
                nliClassifierModel: await getConfigValue("nliClassifierModel"),
                reasoningEffort: await getConfigValue("reasoningEffort") || "medium",
                advancedVLLMLLAMA: await getConfigValue("advancedVLLMLLAMA"),
                fallbackServerType: await getConfigValue("fallbackServerType") || "unknown",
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
