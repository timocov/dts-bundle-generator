// @ts-ignore
import * as Peer from 'optional-module';
// @ts-ignore
import * as Default from 'default-optional-module';
// @ts-ignore
import * as Unused from 'unused-optional-module';
import { Other } from './other';

export interface Options {
	peer: Peer.Options;
	other: Other;
}

export { Peer as RenamedPeer };
export default Default;

// @ts-ignore
export * as Direct from 'another-optional-module';
export * as Local from './local';
export { Chained } from './chained';
