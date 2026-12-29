// @ts-ignore the module is not resolvable on purpose
import * as Opt from 'optional-module';

export interface Options {
	optional: typeof Opt.Value;
}

export declare namespace Local {
	namespace Opt {
		const value: number;
	}

	// @ts-expect-error the member does not exist on purpose
	const missing: typeof Opt.DoesNotExist;
}
