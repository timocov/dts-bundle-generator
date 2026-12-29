import assert from 'assert';
import * as path from 'path';

import { generateDtsBundle } from '../../src/bundle-generator.ts';

describe('unresolved import types', () => {
	const fixturesDir = path.resolve(import.meta.dirname, 'fixtures', 'unresolved-import-types');
	const compilationOptions = { preferredConfigPath: path.resolve(import.meta.dirname, '../e2e/test-cases/tsconfig.json') };

	it('should fail by default and suggest the option when the module of an import type cannot be resolved', () => {
		const filePath = path.resolve(fixturesDir, 'unresolved-module.d.ts');
		assert.throws(
			() => generateDtsBundle([{ filePath, output: { noBanner: true } }], compilationOptions),
			/Cannot resolve module "optional-module".*--allow-unresolved-import-types/s
		);
	});

	it('should keep the import type as is with allowUnresolvedImportTypes', () => {
		const filePath = path.resolve(fixturesDir, 'unresolved-module.d.ts');
		const result = generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true })[0];
		assert.match(result, /export type Optional = import\("optional-module"\)\.Type;/);
	});

	for (const [name, fixture] of [['import', 'namespace-import.d.ts'], ['export', 'namespace-export.d.ts']]) {
		const filePath = path.resolve(fixturesDir, fixture);

		it(`should fail by default and suggest the option when the module of a namespace ${name} cannot be resolved`, () => {
			assert.throws(
				() => generateDtsBundle([{ filePath, output: { noBanner: true } }], compilationOptions),
				/Cannot resolve module "optional-module".*--allow-unresolved-import-types/s
			);
		});

		it(`should keep the namespace ${name} with allowUnresolvedImportTypes`, () => {
			const result = generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true })[0];
			assert.match(result, /\/\/ @ts-ignore\nimport \* as OptionalModule from 'optional-module';/);
		});
	}

	for (const name of [
		'combined-exported',
		'combined-used',
		'combined-global-name',
		'combined-unused-namespace',
		'separate-default',
		'separate-named',
		'separate-import-equals',
		'member-alias',
		'separate-export-star',
		'other-module',
		'other-file',
		'external-library-binding',
	]) {
		it(`should fail with allowUnresolvedImportTypes if other bindings of unresolved modules cannot be kept along with a namespace (${name})`, () => {
			const filePath = path.resolve(fixturesDir, 'with-namespace', `${name}.d.ts`);
			assert.throws(
				() => generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true }),
				/Cannot resolve "(import|export) .*only namespace imports and exports/s
			);
		});
	}

	for (const name of ['unresolved', 'unused']) {
		const filePath = path.resolve(fixturesDir, 'namespace-members', `${name}.d.ts`);

		it(`should fail by default and suggest the option when values of an unresolved namespace are referenced (${name})`, () => {
			assert.throws(
				() => generateDtsBundle([{ filePath, output: { noBanner: true } }], compilationOptions),
				/Cannot resolve module "optional-module".*--allow-unresolved-import-types/s
			);
		});

		it(`should not fail with allowUnresolvedImportTypes when values of an unresolved namespace are referenced (${name})`, () => {
			const result = generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true })[0];
			if (name === 'unused') {
				assert.doesNotMatch(result, /Opt\b|optional-module/);
				return;
			}

			assert.match(result, /\/\/ @ts-ignore\nimport \* as Opt from 'optional-module';/);
			assert.match(result, /value: typeof Opt\.Value;\n\tnested: typeof Opt\.a\.b;\n\t\/\/ @ts-ignore\n\t\[Opt\.symbols\.key\]: string;/);
		});
	}

	for (const name of ['resolved-value', 'resolved-nested', 'resolved-computed', 'shadowed', 'default-import']) {
		it(`should still fail with allowUnresolvedImportTypes when a missing value isn't a member of an unresolved namespace (${name})`, () => {
			const filePath = path.resolve(fixturesDir, 'namespace-members', `${name}.d.ts`);
			assert.throws(
				() => generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true }),
				/Cannot find symbol for node "DoesNotExist"/
			);
		});
	}

	for (const name of [
		'exported',
		'exported-unused',
		'exported-type',
		'private',
		'nested',
		'dotted',
		'export-specifier',
		'other-file',
		'local-module',
		'local-module-same-name',
		'whole-local-module',
	]) {
		it(`should fail with allowUnresolvedImportTypes if an alias in a namespace cannot be kept (${name})`, () => {
			const filePath = path.resolve(fixturesDir, 'namespace-aliases', `${name}.d.ts`);
			assert.throws(
				() => generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true }),
				/Cannot keep the alias "[PQ]" declared by/
			);
		});
	}

	for (const name of ['library-top-level', 'library-top-level-exported']) {
		it(`should fail with allowUnresolvedImportTypes if an unresolved namespace of a library has no name in the output (${name})`, () => {
			const filePath = path.resolve(fixturesDir, 'namespace-aliases', `${name}.d.ts`);
			assert.throws(
				() => generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true }),
				/Cannot find a name for the unresolved namespace referenced by/
			);
		});
	}

	it('should keep direct and nested members of an unresolved namespace along with supported aliases', () => {
		const filePath = path.resolve(fixturesDir, 'namespace-aliases/kept.d.ts');
		const result = generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true })[0];
		assert.match(result, /\/\/ @ts-ignore\nimport \* as P from 'optional-module';/);
		assert.match(result, /export import Member = P\.X;\n\tconst direct: typeof P\.X;\n\tconst nested: typeof P\.a\.b;/);
		assert.match(result, /export type Direct = typeof P\.X;\nexport type Nested = typeof P\.a\.b;\nexport type Member = typeof N\.Member;\nexport type TopLevelAlias = typeof P\.X;/);
	});

	it('should keep an alias in a namespace that refers to an unresolved namespace of a library', () => {
		const filePath = path.resolve(fixturesDir, 'namespace-aliases/library-kept.d.ts');
		const result = generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true })[0];
		assert.match(result, /import \* as Lib from '.*package-with-unresolved-namespace-values';/);
		assert.match(result, /export import Q = Lib\.OptionalModule;\n}\nexport type Alias = typeof N\.Q\.X;/);
	});

	it('should keep a default import of an unresolved namespace of a library', () => {
		const filePath = path.resolve(fixturesDir, 'namespace-aliases/library-default.d.ts');
		const result = generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true })[0];
		assert.match(result, /import Lib from '.*package-with-unresolved-namespace-values';/);
		assert.match(result, /export type Alias = typeof Lib\.X;/);
	});

	for (const name of ['import', 'import-parent', 'export', 'entry', 'inlined-library']) {
		it(`should fail with allowUnresolvedImportTypes if a used unresolved namespace has a relative path (${name})`, () => {
			const filePath = path.resolve(fixturesDir, 'relative-namespaces', `${name}.d.ts`);
			assert.throws(
				() => generateDtsBundle(
					[{ filePath, libraries: { inlinedLibraries: ['package-with-relative-unresolved-namespace'] }, output: { noBanner: true } }],
					{ ...compilationOptions, allowUnresolvedImportTypes: true }
				),
				/Cannot keep the unresolved namespace declared by "(import|export) .*relative path/s
			);
		});
	}

	for (const [name, expected] of [
		['non-relative', /\/\/ @ts-ignore\nimport \* as Opt from 'missing';\n\nexport interface Options {\n\toptional: Opt\.Type;/],
		['unused', /^export type Used = string;\n\nexport {};\n$/],
		['imported-library', /import { OptionalModule } from '.*package-with-relative-unresolved-namespace';\n\nexport type Optional = OptionalModule\.Type;/],
		['import-type', /export type Optional = import\("\.\/missing"\)\.Type;/],
	] as const) {
		it(`should not fail with allowUnresolvedImportTypes if an unresolved relative namespace isn't added to the output (${name})`, () => {
			const filePath = path.resolve(fixturesDir, 'relative-namespaces', `${name}.d.ts`);
			const result = generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true })[0];
			assert.match(result, expected);
		});
	}

	it('should still fail when the module is resolved but the referenced member does not exist', () => {
		const filePath = path.resolve(fixturesDir, 'missing-member.d.ts');
		assert.throws(
			() => generateDtsBundle([{ filePath, output: { noBanner: true } }], { ...compilationOptions, allowUnresolvedImportTypes: true }),
			/Cannot find symbol for node "DoesNotExist"/
		);
	});
});
