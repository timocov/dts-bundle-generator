// @ts-ignore the module is not resolvable on purpose
import * as P from 'optional-module';
import TopLevel = P;

export declare namespace N {
	export import Member = P.X;
	const direct: typeof P.X;
	const nested: typeof P.a.b;
}

export type Direct = typeof P.X;
export type Nested = typeof P.a.b;
export type Member = typeof N.Member;
export type TopLevelAlias = typeof TopLevel.X;
