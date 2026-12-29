// @ts-ignore the module is not resolvable on purpose
import D from 'another-optional-module';
// @ts-ignore the module is not resolvable on purpose
import * as Opt from 'optional-module';

export interface Options {
	value: D;
	optional: Opt.Type;
}
