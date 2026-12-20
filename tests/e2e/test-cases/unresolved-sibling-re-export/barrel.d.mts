// @ts-expect-error The deprecated runtime export has no declaration.
export { legacy, Ticket } from './lib.js';

// @ts-expect-error The unused default export also lacks a declaration.
export default missing;
