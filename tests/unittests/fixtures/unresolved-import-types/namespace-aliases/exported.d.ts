// @ts-ignore the module is not resolvable on purpose
import * as P from 'optional-module';

export declare namespace N {
	export import Q = P;
}

export type Alias = typeof N.Q.X;
