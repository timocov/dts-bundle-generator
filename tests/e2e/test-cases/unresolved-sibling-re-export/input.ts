import type { Ticket } from './barrel.mjs';

export interface Queue {
	current: Ticket;
}
