// @ts-ignore
import * as Peer from 'optional-module';
// @ts-ignore
import * as Unused from 'unused-optional-module';
import { Other } from './other';
import { Chained } from './chained';
import * as Local from './local';

export interface Options {
	window: typeof Peer.Window;
	nested: typeof Peer.a.b.c;
	generic: typeof Peer.Class<string>;
	same: typeof Peer.Peer;
	// @ts-ignore
	[Peer.key]: Peer.Value;
	// @ts-ignore
	[Peer.symbols.key](): void;
	other: Other;
	chained: typeof Chained.a.b;
	local: typeof Local.Nested.value;
}

export declare class Derived extends Peer.classes.Base<typeof Peer.value> {
	// @ts-ignore
	[Peer.key]: string;
}

export declare namespace Wrapper {
	const value: typeof Peer.value;
}

interface NotExported {
	window: typeof Unused.Window;
	// @ts-ignore
	[Unused.symbols.key]: string;
}

export {};
