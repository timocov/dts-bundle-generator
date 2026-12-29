// @ts-ignore the module is not resolvable on purpose
import * as P from 'optional-module';

declare namespace N {
	export { P as Q };
}

export type Alias = typeof N.Q.X;

export { N };
