// @ts-ignore the module is not resolvable on purpose
import D = require('optional-module');
// @ts-ignore the module is not resolvable on purpose
import * as Opt from 'optional-module';

export interface Options {
	value: D.Type;
	optional: Opt.Type;
}
