import assert from 'assert';
import * as path from 'path';

import { generateDtsBundle } from '../../src/bundle-generator.ts';

describe('unresolved re-exports', () => {
	const dir = path.resolve(import.meta.dirname, '../e2e/test-cases/unresolved-sibling-re-export');

	it('should fail if the unresolved export is part of the public API', () => {
		const filePath = path.resolve(dir, 'barrel.d.mts');
		assert.throws(() => generateDtsBundle([{ filePath }]), /Cannot resolve export "legacy"/);
	});

	it('should fail if the unresolved member would disappear from a public namespace', () => {
		const filePath = path.resolve(dir, 'namespace.ts');
		assert.throws(() => generateDtsBundle([{ filePath }]), /Cannot resolve export "api"/);
	});

	it('should fail for a namespace exported through a default assignment', () => {
		const filePath = path.resolve(dir, 'default.ts');
		assert.throws(() => generateDtsBundle([{ filePath }]), /Cannot resolve export "default"/);
	});

	it('should preserve the default namespace when every member resolves', () => {
		const filePath = path.resolve(dir, 'valid.ts');
		const result = generateDtsBundle([{ filePath, output: { noBanner: true } }])[0];
		assert.match(result, /declare namespace api/);
		assert.match(result, /api as default/);
		assert.match(result, /export \{ Ticket \}/);
	});

	it('should fail if a public type needs the unresolved export', () => {
		const filePath = path.resolve(dir, 'used.ts');
		assert.throws(() => generateDtsBundle([{ filePath }]), /Cannot resolve export "PublicType"/);
	});
});
