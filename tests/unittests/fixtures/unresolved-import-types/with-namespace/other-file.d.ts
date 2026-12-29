// @ts-ignore the module is not resolvable on purpose
import * as Opt from 'optional-module';
import { Value } from './default-import';

export interface Options {
	value: Value;
	optional: Opt.Type;
}
