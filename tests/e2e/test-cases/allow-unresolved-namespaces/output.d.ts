// @ts-ignore
import * as Direct from 'another-optional-module';
// @ts-ignore
import * as Chained from 'chained-optional-module';
// @ts-ignore
import * as Default from 'default-optional-module';
// @ts-ignore
import * as Nested from 'nested-optional-module';
// @ts-ignore
import * as Peer from 'optional-module';
// @ts-ignore
import * as Peer$1 from 'optional-module';

interface Other {
	peer: Peer.Other;
}
interface LocalInterface {
	field: string;
}
export interface Options {
	peer: Peer$1.Options;
	other: Other;
}

declare namespace Local {
	export { LocalInterface, Nested };
}

export {
	Chained,
	Default as default,
	Direct,
	Local,
	Peer$1 as RenamedPeer,
};

export {};
