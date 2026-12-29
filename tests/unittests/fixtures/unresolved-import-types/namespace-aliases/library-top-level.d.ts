import * as Lib from '../../../../e2e/test-cases/node_modules/package-with-unresolved-namespace-values';
import Q = Lib.OptionalModule;

export type Alias = typeof Q.X;
