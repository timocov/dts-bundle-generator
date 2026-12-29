// @ts-ignore the module is not resolvable on purpose
import * as Opt from 'optional-module';
import * as Existing from './existing';

export interface Options {
	optional: typeof Opt.Value;
	// @ts-expect-error the member does not exist on purpose
	missing: typeof Existing.value.DoesNotExist.Nested;
}
