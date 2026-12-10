// Node needs a type attribute on JSON imports; Cloudflare's bundler rejects it on older versions.
// Tests add it here so the shipped code can leave it out.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    const result = next(specifier, context);
    return result.url.endsWith('.json') ? { ...result, importAttributes: { type: 'json' } } : result;
  },
});
