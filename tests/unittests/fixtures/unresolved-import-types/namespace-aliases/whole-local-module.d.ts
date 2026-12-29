import * as Local from './local';

export declare namespace N {
	export import Q = Local;
}

export type Alias = typeof N.Q.P.X;
