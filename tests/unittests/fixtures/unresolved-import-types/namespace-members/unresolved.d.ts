// @ts-ignore the module is not resolvable on purpose
import * as Opt from 'optional-module';

export interface Options {
	value: typeof Opt.Value;
	nested: typeof Opt.a.b;
	// @ts-ignore
	[Opt.symbols.key]: string;
}
