// @ts-ignore
import * as Peer from 'optional-module';

export interface Other {
	window: typeof Peer.Window;
	// @ts-ignore
	[Peer.key]: typeof Peer.a.b;
}
