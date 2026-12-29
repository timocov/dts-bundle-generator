// @ts-ignore the module is not resolvable on purpose
import * as Opt from 'optional-module';
import * as Existing from './existing';

export interface Options {
	// @ts-ignore
	[Opt.key]: string;
	// @ts-expect-error the member does not exist on purpose
	[Existing.DoesNotExist]: string;
}
