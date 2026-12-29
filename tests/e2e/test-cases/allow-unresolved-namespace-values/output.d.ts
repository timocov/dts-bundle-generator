// @ts-ignore
import * as Chained from 'chained-optional-module';
// @ts-ignore
import * as Nested from 'nested-optional-module';
// @ts-ignore
import * as Peer from 'optional-module';
// @ts-ignore
import * as Peer$1 from 'optional-module';

interface Other {
	window: typeof Peer.Window;
	// @ts-ignore
	[Peer.key]: typeof Peer.a.b;
}
export interface Options {
	window: typeof Peer$1.Window;
	nested: typeof Peer$1.a.b.c;
	generic: typeof Peer$1.Class<string>;
	same: typeof Peer$1.Peer;
	// @ts-ignore
	[Peer$1.key]: Peer$1.Value;
	// @ts-ignore
	[Peer$1.symbols.key](): void;
	other: Other;
	chained: typeof Chained.a.b;
	local: typeof Nested.value;
}
export declare class Derived extends Peer$1.classes.Base<typeof Peer$1.value> {
	// @ts-ignore
	[Peer$1.key]: string;
}
export declare namespace Wrapper {
	const value: typeof Peer$1.value;
}

export {};
