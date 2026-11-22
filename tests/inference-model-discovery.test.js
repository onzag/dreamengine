import assert from 'node:assert/strict';
import test from 'node:test';
import { InferenceServerOpenAICompatible } from '../js/engine/inference/adapter-openai-compatible.js';

class DiscoveryAdapter extends InferenceServerOpenAICompatible {
    async _detectServerType() { return 'unknown'; }
}

function adapter(options = {}) {
    return new DiscoveryAdapter({ setInferenceAdapter() {} }, {
        host: 'http://inference.test', advanced: {}, ...options,
    });
}

const models = [
    { id: 'universal', default: true, supportedLanguages: ['*'] },
    { id: 'english', default: true, supportedLanguages: ['en'] },
    {
        id: 'finnish', default: true, supportedLanguages: ['fi'],
        nativeReasoning: false, thinkingTags: ['<think>', '</think>'],
    },
    {
        id: 'analysis-fi', defaultAnalysis: true, supportedLanguages: ['fi'],
        nativeReasoning: true, reasoningField: 'reasoning',
    },
    { id: 'embedding-en', defaultEmbedding: true, supportedLanguages: ['en'] },
    { id: 'embedding-fi', defaultEmbedding: true, supportedLanguages: ['fi'] },
];

test('de-models supplies metadata and selects all three defaults by language', async t => {
    const requests = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        requests.push(url);
        assert.equal(options.headers.Authorization, 'Bearer secret');
        return Response.json({ data: models });
    });
    const instance = adapter({ apiKey: 'secret' });
    instance.setLanguage('fi');
    await instance.ensureInitialized();
    assert.deepEqual(requests, ['http://inference.test/de-models']);
    assert.equal(instance.selectedModel.id, 'finnish');
    assert.equal(instance.analysisModel.id, 'analysis-fi');
    assert.equal(instance.embeddingModel.id, 'embedding-fi');
    assert.equal(instance.analysisModel.reasoningField, 'reasoning');
    assert.deepEqual(instance.selectedModel.thinkingTags, ['<think>', '</think>']);

    instance.setLanguage('en');
    await instance.ensureInitialized();
    assert.equal(instance.selectedModel.id, 'english');
    assert.equal(instance.analysisModel.id, 'english');
    assert.equal(instance.embeddingModel.id, 'embedding-en');
    instance.setLanguage('en');
    await instance.ensureInitialized();
    assert.equal(requests.length, 2);
});

test('v1/models fallback uses advanced metadata and boolean false overrides', async t => {
    const requests = [];
    t.mock.method(globalThis, 'fetch', async url => {
        requests.push(url);
        return url.endsWith('/de-models')
            ? new Response(null, { status: 404 })
            : Response.json({ data: [{ id: 'one', default: true }, { id: 'two' }] });
    });
    const instance = adapter({ advanced: {
        one: { default: false },
        two: {
            default: true, defaultAnalysis: true, defaultEmbedding: true,
            supportedLanguages: ['fi'], nativeReasoning: true, reasoningField: 'reasoning_content',
        },
    } });
    instance.setLanguage('fi');
    await instance.ensureInitialized();
    assert.deepEqual(requests, ['http://inference.test/de-models', 'http://inference.test/v1/models']);
    assert.equal(instance.availableModels[0].default, false);
    assert.equal(instance.selectedModel.id, 'two');
    assert.equal(instance.analysisModel.id, 'two');
    assert.equal(instance.embeddingModel.id, 'two');
    assert.equal(instance.selectedModel.nativeReasoning, true);
    assert.deepEqual(instance.getSupportedLanguages(), ['fi']);
});

test('separate embedding host uses de-models and its own authentication', async t => {
    const requests = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        requests.push(url);
        if (url.startsWith('http://embeddings.test')) {
            assert.equal(options.headers.Authorization, 'Bearer embedding-key');
            return Response.json([{ id: 'embed', defaultEmbedding: true, supportedLanguages: ['fi'] }]);
        }
        return Response.json(models);
    });
    const instance = adapter({ embeddingHost: 'http://embeddings.test/', embeddingApiKey: 'embedding-key' });
    instance.setLanguage('fi');
    await instance.ensureInitialized();
    assert.equal(instance.embeddingModel.id, 'embed');
    assert.deepEqual(requests, ['http://inference.test/de-models', 'http://embeddings.test/de-models']);
});

test('explicit choices override defaults and limit reported languages', async t => {
    t.mock.method(globalThis, 'fetch', async () => Response.json(models));
    const instance = adapter({ model: 'english', analysisModel: 'finnish' });
    instance.setLanguage('fi');
    await instance.ensureInitialized();
    assert.equal(instance.selectedModel.id, 'english');
    assert.equal(instance.analysisModel.id, 'finnish');
    assert.deepEqual(instance.getSupportedLanguages(), []);
});

test('language defaults report their combined coverage and reject unavailable defaults', async t => {
    t.mock.method(globalThis, 'fetch', async () => Response.json(models.filter(model => model.id !== 'universal')));
    const instance = adapter();
    instance.setLanguage('fi');
    await instance.ensureInitialized();
    assert.deepEqual(instance.getSupportedLanguages().sort(), ['en', 'fi']);
    instance.setLanguage('sv');
    await assert.rejects(instance.ensureInitialized(), /No default model found for language "sv"/);
});

test('single-model fallback and missing explicit model errors remain supported', async t => {
    t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [{ id: 'only' }] }));
    const instance = adapter();
    await instance.ensureInitialized();
    assert.equal(instance.selectedModel.id, 'only');
    assert.equal(instance.analysisModel.id, 'only');
    assert.equal(instance.embeddingModel, null);
    await assert.rejects(adapter({ model: 'missing' }).ensureInitialized(), /was not found/);
});
