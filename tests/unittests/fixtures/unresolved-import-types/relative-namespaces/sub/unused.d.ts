// @ts-ignore the module is not resolvable on purpose
import * as Opt from './missing';

interface Unused {
	optional: Opt.Type;
}

export type Used = string;
