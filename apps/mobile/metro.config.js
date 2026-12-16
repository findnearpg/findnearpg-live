const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');
const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
config.resolver.disableHierarchicalLookup = false;

// Defer module factories until first use on the production website. Keep
// native and development startup order exactly as selected by Expo.
const transformOptions = config.transformer.getTransformOptions;
config.transformer.getTransformOptions = async (entries, options, dependencies) => {
  const result = await transformOptions(entries, options, dependencies);
  if (options.platform !== 'web' || options.dev) return result;
  return { ...result, transform: { ...result.transform, inlineRequires: true } };
};

// The UI uses English validation messages. Metro otherwise bundles Zod's
// entire locale table on every platform, even when no other locales are used.
const resolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (
    /^\.\.\/locales\/index\.c?js$/.test(name) &&
    /[/\\]zod[/\\]v4[/\\](core|classic)[/\\]/.test(context.originModulePath)
  ) {
    return { type: 'sourceFile', filePath: path.join(projectRoot, 'src', 'validation-locales.js') };
  }
  return (resolve || context.resolveRequest)(context, name, platform);
};

module.exports = config;
