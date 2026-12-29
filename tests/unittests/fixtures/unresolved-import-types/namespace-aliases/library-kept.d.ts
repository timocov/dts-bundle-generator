import * as Lib from '../../../../e2e/test-cases/node_modules/package-with-unresolved-namespace-values';

export declare namespace N {
	export import Q = Lib.OptionalModule;
}

export type Alias = typeof N.Q.X;
