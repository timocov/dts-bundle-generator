# Config file

Config file might be either JSON file or JS file with either CommonJS export (`module.exports = config`) or ES module default export (`export default config`) of the config.

Note that the config file is loaded synchronously, so ES module configs cannot use top-level `await`.

## Schema

```js
{
    compilationOptions: {
        /**
         * EXPERIMENTAL!
         * Allows disable resolving of symlinks to the original path.
         * By default following is enabled.
         * @see https://github.com/timocov/dts-bundle-generator/issues/39
         * Optional. Default value is `true`.
         */
        followSymlinks: true,

        /**
         * Path to the tsconfig file that will be used for the compilation.
         * Must be set if entries count more than 1.
         */
        preferredConfigPath: './tsconfig.json',

        /**
         * If enabled, `import()` types whose module cannot be resolved (e.g. `import('optional-module').Type`)
         * are kept as is in the output and a warning is printed.
         * Namespace imports and exports of such modules (e.g. `import * as ns from 'optional-module'`)
         * are allowed as well and added to the output if they are used,
         * but generation fails if they are mixed with other imports or exports of unresolved modules
         * (e.g. `import Default, { Named } from 'optional-module'`)
         * or if a used namespace has a relative module path (e.g. `import * as ns from './optional-module'`) in inlined files.
         * Useful for libraries that intentionally check for optional modules in their typings.
         * By default generation fails in such case.
         * Optional. Default value is `false`.
         */
        allowUnresolvedImportTypes: false,
    },

    // non-empty array of entries
    entries: [
        {
            /**
             * Path to input file (absolute or relative to config file).
             * Required.
             */
            filePath: './src/index.ts',

            /**
             * Path of generated d.ts.
             * If not specified - the path will be input file with replaced extension to `.d.ts`.
             */
            outFile: './out/index.d.ts',

            /**
             * Fail if generated dts contains class declaration.
             * Optional. Default value is `false`.
             */
            failOnClass: false,

            /**
             * Skip validation of generated d.ts file.
             * Optional. Default value is `false`.
             */
            noCheck: false,

            /**
             * Path to the tsconfig file that will be used for the validation of the generated d.ts file (absolute or relative to config file).
             * If not specified, `compilationOptions.preferredConfigPath` is used.
             * Only compiler options are used - `files`/`include`/`exclude` are ignored.
             * Can be used e.g. to validate output with stricter options (`strict: true`) than the ones used for the compilation.
             * Cannot be used together with `noCheck`.
             * Optional.
             */
            checkConfigPath: './tsconfig.check.json',

            libraries: {
                /**
                 * Array of package names from @types to import typings from via the triple-slash reference directive.
                 * By default all packages are allowed and will be used according to their usages.
                 * Optional. Default value is `undefined`.
                 */
                allowedTypesLibraries: ['jquery', 'react'],

                /**
                 * Array of package names from node_modules to import typings from.
                 * Used types will be imported using `import { First, Second } from 'library-name';`.
                 * By default all libraries will be imported (except inlined libraries and libraries from @types).
                 * Optional. Default value is `undefined`.
                 */
                importedLibraries: ['rxjs', 'typescript'],

                /**
                 * Array of package names from node_modules to inline typings from.
                 * Used types will be inlined into the output file.
                 * Optional. Default value is `[]`.
                 */
                inlinedLibraries: ['@my-company/package'],
            },

            output: {
                /**
                 * Enables inlining of `declare global` statements contained in files which should be inlined (all local files and packages from inlined libraries).
                 * Optional. Default value is `false`.
                 */
                inlineDeclareGlobals: false,

                /**
                 * Sort output nodes in ascendant order.
                 * Optional. Default value is `false`.
                 */
                sortNodes: false,

                /**
                 * Name of the UMD module.
                 * If specified then `export as namespace ModuleName;` will be emitted.
                 * Optional. Default value is `undefined`.
                 */
                umdModuleName: 'MyModuleName',

                /**
                 * Enables inlining of `declare module` statements of the global modules
                 * (e.g. `declare module 'external-module' {}`, but NOT `declare module './internal-module' {}`)
                 * contained in files which should be inlined (all local files and packages from inlined libraries)
                 */
                inlineDeclareExternals: false,

                /**
                 * Allows remove "Generated by dts-bundle-generator" comment from the output
                 */
                noBanner: false,

                /**
                 * Enables stripping the `const` keyword from every direct-exported (or re-exported) from entry file `const enum`.
                 * This allows you "avoid" the issue described in https://github.com/microsoft/TypeScript/issues/37774.
                 */
                respectPreserveConstEnum: false,

                /**
                 * If enabled, all interfaces, types and const enums are marked as exported even if they aren't exported directly.
                 * By default a node is exported only if it is exported from the root source file.
                 * Fails if a referenced type cannot be exported because it was renamed due to name collisions.
                 */
                exportReferencedTypes: false,
            },
        },
    ],
}
```

## Tips

1. You can use `@ts-check` for your JS config-file to check that your config has correct schema.
1. Also you can write your config in TS and before run dts-bundle-generator compile it in JS.

## Examples

*JSON file*:

```json
{
    "compilationOptions": {
        "preferredConfigPath": "./tsconfig.json"
    },

    "entries": [
        {
            "filePath": "./src/index.ts",
            "outFile": "./out/index.d.ts",
            "libraries": {
                "inlinedLibraries": ["@my-company/package"]
            },
            "output": {
                "inlineDeclareGlobals": false,
                "sortNodes": true,
                "umdModuleName": "MyModuleName"
            }
        },
        {
            "filePath": "./src/second.ts",
            "outFile": "./out/second.d.ts",
            "failOnClass": true,
            "libraries": {
                "allowedTypesLibraries": [],
                "importedLibraries": [],
                "inlinedLibraries": []
            }
        },
        {
            "filePath": "./src/third.ts"
        }
    ]
}
```

*JS file*:

```js
// @ts-check

// If won't use `@ts-check` - just remove that comments (with `@type` JSDoc below).

/** @type import('dts-bundle-generator/config-schema').OutputOptions */
const commonOutputParams = {
    inlineDeclareGlobals: false,
    sortNodes: true,
};

/** @type import('dts-bundle-generator/config-schema').BundlerConfig */
const config = {
    compilationOptions: {
        preferredConfigPath: './tsconfig.json',
    },

    entries: [
        {
            filePath: './src/index.ts',
            outFile: './out/index.d.ts',
            noCheck: false,

            output: commonOutputParams,
        },

        {
            filePath: './src/second.ts',
            outFile: './out/second.d.ts',
            failOnClass: true,

            libraries: {
                inlinedLibraries: ['@my-company/package'],
            },

            output: commonOutputParams,
        },
    ],
};

module.exports = config;
```
