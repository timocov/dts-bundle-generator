import ts from 'typescript';

import { warnLog } from '../logger.ts';

const namedDeclarationKinds = [
	ts.SyntaxKind.InterfaceDeclaration,
	ts.SyntaxKind.ClassDeclaration,
	ts.SyntaxKind.EnumDeclaration,
	ts.SyntaxKind.TypeAliasDeclaration,
	ts.SyntaxKind.ModuleDeclaration,
	ts.SyntaxKind.FunctionDeclaration,
	ts.SyntaxKind.VariableDeclaration,
	ts.SyntaxKind.PropertySignature,
	ts.SyntaxKind.NamespaceExport,
	ts.SyntaxKind.NamespaceImport,
	ts.SyntaxKind.ExportSpecifier,
	ts.SyntaxKind.BindingElement,
];

export type NodeName = ts.DeclarationName | ts.DefaultKeyword | ts.QualifiedName | ts.PropertyAccessExpression | ts.BindingPattern;

/**
 * Narrows a module export/import name (an identifier, or a string literal for arbitrary module namespace identifiers) to an identifier.
 * String-literal names (e.g. `export { x as "a-b" }`) aren't supported yet.
 */
export function getModuleExportNameIdentifier(name: ts.ExportSpecifier['name']): ts.Identifier {
	if (!ts.isIdentifier(name)) {
		throw new Error(`Arbitrary module namespace identifiers are not supported (found ${(name as ts.Node).getText()})`);
	}

	return name;
}

export function isNodeNamedDeclaration(node: ts.Node): node is ts.NamedDeclaration {
	return namedDeclarationKinds.indexOf(node.kind) !== -1;
}

export function hasNodeModifier(node: ts.Node, modifier: ts.SyntaxKind): boolean {
	const modifiers = getModifiers(node);
	return Boolean(modifiers && modifiers.some((nodeModifier: ts.Modifier) => nodeModifier.kind === modifier));
}

export function getNodeName(node: ts.Node): NodeName | undefined {
	const nodeName = (node as unknown as ts.NamedDeclaration).name;
	if (nodeName === undefined) {
		const modifiers = getModifiers(node);
		const defaultModifier = modifiers?.find((mod: ts.Modifier) => mod.kind === ts.SyntaxKind.DefaultKeyword);
		if (defaultModifier !== undefined) {
			return defaultModifier as NodeName;
		}
	}

	return nodeName;
}

export function getActualSymbol(symbol: ts.Symbol, typeChecker: ts.TypeChecker): ts.Symbol {
	if (symbol.flags & ts.SymbolFlags.Alias) {
		const aliasedSymbol = typeChecker.getAliasedSymbol(symbol);
		symbol = typeChecker.isUnknownSymbol(aliasedSymbol)
			? findUnresolvedNamespaceSymbol(symbol, typeChecker) ?? aliasedSymbol
			: aliasedSymbol;
	}

	symbol = typeChecker.getMergedSymbol(symbol);

	return getOriginalModuleSymbol(symbol, typeChecker);
}

/**
 * The compiler uses the same "unknown" symbol for everything that cannot be resolved so it is impossible to track its usage.
 * For namespaces of unresolved modules (e.g. `import * as ns from 'unresolved-module'`) we can use a symbol of the namespace itself instead.
 */
function findUnresolvedNamespaceSymbol(symbol: ts.Symbol, typeChecker: ts.TypeChecker): ts.Symbol | null {
	const visitedSymbols = new Set<ts.Symbol>();
	let current: ts.Symbol | undefined = symbol;
	while (current !== undefined && !visitedSymbols.has(current)) {
		if (isUnresolvedNamespaceSymbol(current, typeChecker)) {
			return current;
		}

		visitedSymbols.add(current);
		current = current.flags & ts.SymbolFlags.Alias ? typeChecker.getImmediateAliasedSymbol(current) : undefined;
	}

	return null;
}

/**
 * Returns whether {@link symbol} is declared by `import * as ns from 'module'` or `export * as ns from 'module'` where the module cannot be resolved.
 */
export function isUnresolvedNamespaceSymbol(symbol: ts.Symbol, typeChecker: ts.TypeChecker): boolean {
	return getDeclarationsForSymbol(symbol).some((declaration: ts.Declaration) => {
		if (ts.isNamespaceImport(declaration)) {
			// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
			return isUnresolvedModuleSpecifier((declaration.parent.parent as ts.ImportDeclaration).moduleSpecifier, typeChecker);
		}

		return ts.isNamespaceExport(declaration) && isUnresolvedModuleSpecifier(declaration.parent.moduleSpecifier, typeChecker);
	});
}

/**
 * Returns whether {@link identifier} is a member of an unresolved namespace (see {@link isUnresolvedNamespaceSymbol}) that doesn't have a symbol,
 * e.g. `Name` in `typeof ns.Name` or both `Nested` and `Name` in `[ns.Nested.Name]: string`.
 * Note that the compiler provides symbols for members that are used as types (e.g. `ns.Name`).
 */
export function isUnresolvedNamespaceMember(identifier: ts.Identifier, typeChecker: ts.TypeChecker): boolean {
	let current: ts.Node = identifier;
	while (typeChecker.getSymbolAtLocation(current) === undefined) {
		const parent: ts.Node = current.parent;
		let qualifier: ts.Node;
		if (ts.isQualifiedName(parent) && parent.right === current) {
			qualifier = parent.left;
		} else if (ts.isPropertyAccessExpression(parent) && parent.name === current) {
			qualifier = parent.expression;
		} else {
			return false;
		}

		current = ts.isQualifiedName(qualifier) ? qualifier.right : ts.isPropertyAccessExpression(qualifier) ? qualifier.name : qualifier;
	}

	return current !== identifier && isUnresolvedNamespaceSymbol(getActualSymbol(getNodeOwnSymbol(current, typeChecker), typeChecker), typeChecker);
}

export function isUnresolvedModuleSpecifier(moduleSpecifier: ts.Expression | undefined, typeChecker: ts.TypeChecker): boolean {
	return moduleSpecifier !== undefined && typeChecker.getSymbolAtLocation(moduleSpecifier) === undefined;
}

/**
 * Returns whether {@link statement} declares bindings that cannot be resolved and aren't namespaces of unresolved modules (see {@link getActualSymbol}),
 * e.g. `import Default, { Named } from 'unresolved-module'`, `import Name = unresolvedNs.Name` or `export * from 'unresolved-module'`.
 */
export function hasUntrackableUnresolvedBindings(statement: ts.Statement, typeChecker: ts.TypeChecker): boolean {
	if (ts.isExportDeclaration(statement) && statement.exportClause === undefined) {
		return isUnresolvedModuleSpecifier(statement.moduleSpecifier, typeChecker);
	}

	return getImportExportBindings(statement).some((binding: ts.NamedDeclaration) => {
		return typeChecker.isUnknownSymbol(getActualSymbol(getNodeOwnSymbol(binding.name as ts.Node, typeChecker), typeChecker));
	});
}

/**
 * Returns all aliases declared in {@link statement}'s namespaces (including nested ones) via `import Q = P` or `export { P as Q }`.
 */
export function getNestedAliases(statement: ts.Statement): (ts.ImportEqualsDeclaration | ts.ExportSpecifier)[] {
	if (!ts.isModuleDeclaration(statement) || statement.body === undefined) {
		return [];
	}

	if (!ts.isModuleBlock(statement.body)) {
		// i.e. `namespace A.B {}`
		return getNestedAliases(statement.body as ts.NamespaceDeclaration);
	}

	return statement.body.statements.flatMap((child: ts.Statement) => {
		if (ts.isImportEqualsDeclaration(child)) {
			return [child];
		}

		if (ts.isExportDeclaration(child)) {
			return child.moduleSpecifier === undefined && child.exportClause !== undefined && ts.isNamedExports(child.exportClause)
				? Array.from(child.exportClause.elements)
				: [];
		}

		return getNestedAliases(child);
	});
}

function getImportExportBindings(statement: ts.Statement): readonly ts.NamedDeclaration[] {
	if (ts.isImportEqualsDeclaration(statement)) {
		return [statement];
	}

	if (ts.isExportDeclaration(statement)) {
		return statement.exportClause !== undefined && ts.isNamedExports(statement.exportClause) ? statement.exportClause.elements : [];
	}

	if (!ts.isImportDeclaration(statement) || statement.importClause === undefined) {
		return [];
	}

	const { name, namedBindings } = statement.importClause;
	return [
		...(name !== undefined ? [statement.importClause] : []),
		...(namedBindings !== undefined && ts.isNamedImports(namedBindings) ? namedBindings.elements : []),
	];
}

/**
 * With `esModuleInterop` enabled, TypeScript creates a synthetic copy of a module symbol (a new "Transient" symbol with the same declarations)
 * for every `import * as ns from 'module'` statement if the module has a `default` export.
 * Because of that the same module is represented by different symbols and none of them are known for us (e.g. in the usage map),
 * so we have to get back to the original module symbol.
 *
 * @see `cloneTypeAsModuleType` in the TypeScript's checker
 */
function getOriginalModuleSymbol(symbol: ts.Symbol, typeChecker: ts.TypeChecker): ts.Symbol {
	if ((symbol.flags & ts.SymbolFlags.Transient) === 0 || (symbol.flags & ts.SymbolFlags.ValueModule) === 0) {
		return symbol;
	}

	const sourceFile = getDeclarationsForSymbol(symbol).find(ts.isSourceFile);
	if (sourceFile === undefined) {
		return symbol;
	}

	return typeChecker.getSymbolAtLocation(sourceFile) ?? symbol;
}

export function getDeclarationNameSymbol(name: NodeName, typeChecker: ts.TypeChecker): ts.Symbol | null {
	const symbol = typeChecker.getSymbolAtLocation(name);
	if (symbol === undefined) {
		return null;
	}

	return getActualSymbol(symbol, typeChecker);
}

export function splitTransientSymbol(symbol: ts.Symbol, typeChecker: ts.TypeChecker): Set<ts.Symbol> {
	// actually I think we even don't need to operate/use "Transient" symbols anywhere
	// it's kind of aliased symbol, but just merged
	// but it's hard to refractor everything to use array of symbols instead of just symbol
	// so let's fix it for some places
	if ((symbol.flags & ts.SymbolFlags.Transient) === 0) {
		return new Set([symbol]);
	}

	// "Transient" symbol is kinda "merged" symbol
	// I don't really know is this way to "split" is correct
	// but it seems that it works for now ¯\_(ツ)_/¯
	const declarations = getDeclarationsForSymbol(symbol);
	const result = new Set<ts.Symbol>();
	for (const declaration of declarations) {
		const declarationName = ts.getNameOfDeclaration(declaration);
		if (declarationName === undefined) {
			continue;
		}

		const sym = typeChecker.getSymbolAtLocation(declarationName);
		if (sym === undefined) {
			continue;
		}

		result.add(getActualSymbol(sym, typeChecker));
	}

	return result;
}

/**
 * @see https://github.com/Microsoft/TypeScript/blob/f7c4fefeb62416c311077a699cc15beb211c25c9/src/compiler/utilities.ts#L626-L628
 */
function isGlobalScopeAugmentation(module: ts.ModuleDeclaration): boolean {
	return Boolean(module.flags & ts.NodeFlags.GlobalAugmentation);
}

/**
 * Returns whether node is ambient module declaration (declare module "name" or declare global)
 * @see https://github.com/Microsoft/TypeScript/blob/f7c4fefeb62416c311077a699cc15beb211c25c9/src/compiler/utilities.ts#L588-L590
 */
export function isAmbientModule(node: ts.Node): boolean {
	return ts.isModuleDeclaration(node) && (node.name.kind === ts.SyntaxKind.StringLiteral || isGlobalScopeAugmentation(node));
}

/**
 * Returns whether node is `declare module "name"` ModuleDeclaration (not `declare global` or `namespace`)
 */
export function isDeclareModule(node: ts.Node): node is ts.ModuleDeclaration & { name: ts.StringLiteral } {
	// `declare module ""`, `declare global`, `namespace Name {}` and `module Name {}` are ModuleDeclaration
	// but here we need to check only `declare module ""` statements
	// note that `module Name {}` is just a deprecated syntax of `namespace Name {}` so it is not a module
	return ts.isModuleDeclaration(node) && ts.isStringLiteral(node.name);
}

/**
 * Returns whether node is a namespace declared via deprecated `module` keyword (e.g. `module Name {}` instead of `namespace Name {}`)
 */
export function isModuleKeywordNamespace(node: ts.Node): node is ts.ModuleDeclaration {
	return ts.isModuleDeclaration(node)
		&& ts.isIdentifier(node.name)
		&& !(node.flags & (ts.NodeFlags.Namespace | ts.NodeFlags.NestedNamespace))
		&& !isGlobalScopeAugmentation(node);
}

/**
 * Returns flags for a module declaration that should be used to print it,
 * so namespaces declared via deprecated `module` keyword are printed with `namespace` keyword instead.
 */
export function getModuleDeclarationOutputFlags(node: ts.ModuleDeclaration): ts.NodeFlags {
	const flags = node.flags;
	return isModuleKeywordNamespace(node) ? flags | ts.NodeFlags.Namespace : flags;
}

/**
 * Returns whether statement is `declare global` ModuleDeclaration
 */
export function isDeclareGlobalStatement(statement: ts.Statement): statement is ts.ModuleDeclaration {
	return ts.isModuleDeclaration(statement) && isGlobalScopeAugmentation(statement);
}

export function getDeclarationsForSymbol(symbol: ts.Symbol): ts.Declaration[] {
	const result: ts.Declaration[] = [];

	if (symbol.declarations !== undefined) {
		result.push(...symbol.declarations);
	}

	if (symbol.valueDeclaration !== undefined) {
		// push valueDeclaration might be already in declarations array
		// so let's check first to avoid duplication nodes
		if (!result.includes(symbol.valueDeclaration)) {
			result.push(symbol.valueDeclaration);
		}
	}

	return result;
}

/* eslint-disable @typescript-eslint/naming-convention */
export const ExportType = {
	CommonJS: 0,
	ES6Named: 1,
	ES6Default: 2,
} as const;
/* eslint-enable @typescript-eslint/naming-convention */

export type ExportType = typeof ExportType[keyof typeof ExportType];

export interface SourceFileExport {
	exportedName: string;
	symbol: ts.Symbol;
	originalSymbol: ts.Symbol;
	type: ExportType;
}

export function getExportsForSourceFile(typeChecker: ts.TypeChecker, sourceFileSymbol: ts.Symbol): SourceFileExport[] {
	if (sourceFileSymbol.exports !== undefined) {
		const commonJsExport = sourceFileSymbol.exports.get(ts.InternalSymbolName.ExportEquals);
		if (commonJsExport !== undefined) {
			const symbol = getActualSymbol(commonJsExport, typeChecker);
			return [
				{
					symbol,
					originalSymbol: commonJsExport,
					type: ExportType.CommonJS,
					exportedName: '',
				},
			];
		}
	}

	const result = typeChecker
		.getExportsOfModule(sourceFileSymbol)
		.map<SourceFileExport>((symbol: ts.Symbol) => ({ symbol, originalSymbol: symbol, exportedName: symbol.name, type: ExportType.ES6Named }));

	if (sourceFileSymbol.exports !== undefined) {
		const defaultExportSymbol = sourceFileSymbol.exports.get(ts.InternalSymbolName.Default);
		if (defaultExportSymbol !== undefined) {
			const defaultExport = result.find((exp: SourceFileExport) => exp.symbol === defaultExportSymbol);
			if (defaultExport !== undefined) {
				defaultExport.type = ExportType.ES6Default;
			} else {
				// it seems that default export is always returned by getExportsOfModule
				// but let's add it to be sure add if there is no such export
				result.push({
					symbol: defaultExportSymbol,
					originalSymbol: defaultExportSymbol,
					type: ExportType.ES6Default,
					exportedName: 'default',
				});
			}
		}
	}

	const symbolsMergingResolvedExports: SourceFileExport[] = [];

	result.forEach((exp: SourceFileExport) => {
		exp.symbol = getActualSymbol(exp.symbol, typeChecker);

		const symbolsDeclarations = getDeclarationsForSymbol(exp.symbol);
		const importSpecifierDeclaration = symbolsDeclarations.find(ts.isImportSpecifier);
		if (symbolsDeclarations.length > 1 && importSpecifierDeclaration !== undefined) {
			// most likely this export is part of the symbol merging situation
			// where one of the declarations is the imported value but the other is declared locally
			// in this case we need to add an extra export to the exports list to make sure that it is marked as "exported"
			// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
			const referencedModule = resolveReferencedModule(importSpecifierDeclaration.parent.parent.parent as ts.ImportDeclaration, typeChecker);
			if (referencedModule !== null) {
				const referencedModuleSymbol = getNodeSymbol(referencedModule, typeChecker);
				if (referencedModuleSymbol !== null) {
					const importedName = (importSpecifierDeclaration.propertyName ?? importSpecifierDeclaration.name).getText();
					const exportedItemSymbol = typeChecker.getExportsOfModule(referencedModuleSymbol).find((exportSymbol: ts.Symbol) => exportSymbol.getName() === importedName);
					if (exportedItemSymbol !== undefined) {
						symbolsMergingResolvedExports.push({
							...exp,
							symbol: getActualSymbol(exportedItemSymbol, typeChecker),
						});
					}
				}
			}
		}
	});

	return [...result, ...symbolsMergingResolvedExports];
}

export function resolveIdentifier(typeChecker: ts.TypeChecker, identifier: ts.Identifier): ts.NamedDeclaration | undefined {
	const symbol = getDeclarationNameSymbol(identifier, typeChecker);
	if (symbol === null) {
		return undefined;
	}

	return resolveDeclarationByIdentifierSymbol(symbol);
}

function resolveDeclarationByIdentifierSymbol(identifierSymbol: ts.Symbol): ts.NamedDeclaration | undefined {
	const declarations = getDeclarationsForSymbol(identifierSymbol);
	if (declarations.length === 0) {
		return undefined;
	}

	const decl = declarations[0];
	if (!isNodeNamedDeclaration(decl)) {
		return undefined;
	}

	return decl;
}

export function getExportsForStatement(
	exportedSymbols: readonly SourceFileExport[],
	typeChecker: ts.TypeChecker,
	statement: ts.Statement | ts.NamedDeclaration
): SourceFileExport[] {
	if (ts.isVariableStatement(statement)) {
		if (statement.declarationList.declarations.length === 0) {
			return [];
		}

		const firstDeclarationExports = getExportsForName(
			exportedSymbols,
			typeChecker,
			statement.declarationList.declarations[0].name
		);

		const allDeclarationsHaveSameExportType = statement.declarationList.declarations.every((variableDecl: ts.VariableDeclaration) => {
			// all declaration should have the same export type
			// TODO: for now it's not supported to have different type of exports
			return getExportsForName(exportedSymbols, typeChecker, variableDecl.name)[0]?.type === firstDeclarationExports[0]?.type;
		});

		if (!allDeclarationsHaveSameExportType) {
			// log warn?
			return [];
		}

		return firstDeclarationExports;
	}

	const nodeName = getNodeName(statement);
	if (nodeName === undefined) {
		return [];
	}

	return getExportsForName(exportedSymbols, typeChecker, nodeName);
}

function getExportsForName(
	exportedSymbols: readonly SourceFileExport[],
	typeChecker: ts.TypeChecker,
	name: NodeName
): SourceFileExport[] {
	if (ts.isArrayBindingPattern(name) || ts.isObjectBindingPattern(name)) {
		// TODO: binding patterns in variable declarations are not supported for now
		// see https://github.com/microsoft/TypeScript/issues/30598 also
		return [];
	}

	const declarationSymbol = typeChecker.getSymbolAtLocation(name);
	return exportedSymbols.filter((rootExport: SourceFileExport) => rootExport.symbol === declarationSymbol);
}

export type ModifiersMap = Record<ts.ModifierSyntaxKind, boolean>;

const modifiersPriority: Partial<Record<ts.ModifierSyntaxKind, number>> = {
	[ts.SyntaxKind.ExportKeyword]: 4,
	[ts.SyntaxKind.DefaultKeyword]: 3,
	[ts.SyntaxKind.DeclareKeyword]: 2,

	[ts.SyntaxKind.AsyncKeyword]: 1,
	[ts.SyntaxKind.ConstKeyword]: 1,
};

export function modifiersToMap(modifiers: (readonly ts.Modifier[]) | undefined | null): ModifiersMap {
	modifiers = modifiers || [];

	return modifiers.reduce(
		(result: ModifiersMap, modifier: ts.Modifier) => {
			result[modifier.kind] = true;
			return result;
		},
		// eslint-disable-next-line @typescript-eslint/consistent-type-assertions
		{} as Record<ts.ModifierSyntaxKind, boolean>
	);
}

export function modifiersMapToArray(modifiersMap: ModifiersMap): ts.Modifier[] {
	return Object.entries(modifiersMap)
		.filter(([kind, include]) => include)
		.map(([kind]) => {
			// we don't care about decorators here as it is not possible to have them in declaration files
			return ts.factory.createModifier(Number(kind));
		})
		.sort((a: ts.Modifier, b: ts.Modifier) => {
			// note `|| 0` is here as a fallback in the case if the compiler adds a new modifier
			// but the tool isn't updated yet
			const aValue = modifiersPriority[a.kind as ts.ModifierSyntaxKind] || 0;
			const bValue = modifiersPriority[b.kind as ts.ModifierSyntaxKind] || 0;
			return bValue - aValue;
		});
}

export function recreateRootLevelNodeWithModifiers(node: ts.Node, modifiersMap: ModifiersMap, newName?: string, keepComments: boolean = true): ts.Node {
	const newNode = recreateRootLevelNodeWithModifiersImpl(node, modifiersMap, newName);

	if (keepComments) {
		ts.setCommentRange(newNode, ts.getCommentRange(node));
	}

	return newNode;
}

// eslint-disable-next-line complexity
function recreateRootLevelNodeWithModifiersImpl(node: ts.Node, modifiersMap: ModifiersMap, newName?: string): ts.Node {
	const modifiers = modifiersMapToArray(modifiersMap);

	if (ts.isArrowFunction(node)) {
		return ts.factory.createArrowFunction(
			modifiers,
			node.typeParameters,
			node.parameters,
			node.type,
			node.equalsGreaterThanToken,
			node.body
		);
	}

	if (ts.isClassDeclaration(node)) {
		return ts.factory.createClassDeclaration(
			modifiers,
			newName || node.name,
			node.typeParameters,
			node.heritageClauses,
			node.members
		);
	}

	if (ts.isClassExpression(node)) {
		return ts.factory.createClassExpression(
			modifiers,
			newName || node.name,
			node.typeParameters,
			node.heritageClauses,
			node.members
		);
	}

	if (ts.isEnumDeclaration(node)) {
		return ts.factory.createEnumDeclaration(
			modifiers,
			newName || node.name,
			node.members
		);
	}

	if (ts.isExportAssignment(node)) {
		return ts.factory.createExportAssignment(
			modifiers,
			node.isExportEquals,
			node.expression
		);
	}

	if (ts.isExportDeclaration(node)) {
		return ts.factory.createExportDeclaration(
			modifiers,
			node.isTypeOnly,
			node.exportClause,
			node.moduleSpecifier,
			node.attributes
		);
	}

	if (ts.isFunctionDeclaration(node)) {
		return ts.factory.createFunctionDeclaration(
			modifiers,
			node.asteriskToken,
			newName || node.name,
			node.typeParameters,
			node.parameters,
			node.type,
			node.body
		);
	}

	if (ts.isFunctionExpression(node)) {
		return ts.factory.createFunctionExpression(
			modifiers,
			node.asteriskToken,
			newName || node.name,
			node.typeParameters,
			node.parameters,
			node.type,
			node.body
		);
	}

	if (ts.isImportDeclaration(node)) {
		return ts.factory.createImportDeclaration(
			modifiers,
			node.importClause,
			node.moduleSpecifier,
			node.attributes
		);
	}

	if (ts.isImportEqualsDeclaration(node)) {
		return ts.factory.createImportEqualsDeclaration(
			modifiers,
			node.isTypeOnly,
			newName || node.name,
			node.moduleReference
		);
	}

	if (ts.isInterfaceDeclaration(node)) {
		return ts.factory.createInterfaceDeclaration(
			modifiers,
			newName || node.name,
			node.typeParameters,
			node.heritageClauses,
			node.members
		);
	}

	if (ts.isModuleDeclaration(node)) {
		return ts.factory.createModuleDeclaration(
			modifiers,
			node.name,
			node.body,
			getModuleDeclarationOutputFlags(node)
		);
	}

	if (ts.isTypeAliasDeclaration(node)) {
		return ts.factory.createTypeAliasDeclaration(
			modifiers,
			newName || node.name,
			node.typeParameters,
			node.type
		);
	}

	if (ts.isVariableStatement(node)) {
		return ts.factory.createVariableStatement(
			modifiers,
			node.declarationList
		);
	}

	throw new Error(`Unknown top-level node kind (with modifiers): ${ts.SyntaxKind[node.kind]}.
If you're seeing this error, please report a bug on https://github.com/timocov/dts-bundle-generator/issues`);
}

export function getModifiers(node: ts.Node): readonly ts.Modifier[] | undefined {
	if (!ts.canHaveModifiers(node)) {
		return undefined;
	}

	return ts.getModifiers(node);
}

export function getRootSourceFile(program: ts.Program, rootFileName: string): ts.SourceFile {
	if (program.getRootFileNames().indexOf(rootFileName) === -1) {
		throw new Error(`There is no such root file ${rootFileName}`);
	}

	const sourceFile = program.getSourceFile(rootFileName);
	if (sourceFile === undefined) {
		throw new Error(`Cannot get source file for root file ${rootFileName}`);
	}

	return sourceFile;
}

export function getNodeOwnSymbol(node: ts.Node, typeChecker: ts.TypeChecker): ts.Symbol {
	const nodeSymbol = typeChecker.getSymbolAtLocation(node);
	if (nodeSymbol === undefined) {
		throw new Error(`Cannot find symbol for node "${node.getText()}" in "${node.parent.getText()}" from "${node.getSourceFile().fileName}"`);
	}

	return nodeSymbol;
}

export function getNodeSymbol(node: ts.Node, typeChecker: ts.TypeChecker): ts.Symbol | null {
	if (ts.isSourceFile(node)) {
		const fileSymbol = typeChecker.getSymbolAtLocation(node);
		// a source file might not have a symbol in case of no exports in that file
		if (fileSymbol === undefined) {
			return null;
		}

		return getActualSymbol(fileSymbol, typeChecker);
	}

	const nodeName = getNodeName(node);
	if (nodeName === undefined) {
		return null;
	}

	return getDeclarationNameSymbol(nodeName, typeChecker);
}

export function getClosestModuleLikeNode(node: ts.Node): ts.SourceFile | ts.ModuleDeclaration {
	// we need to find a module block and return its module declaration
	// we don't need to handle empty modules/modules with jsdoc/etc
	while (!ts.isModuleBlock(node) && !ts.isSourceFile(node)) {
		node = node.parent;
	}

	return ts.isSourceFile(node) ? node : node.parent;
}

export function getClosestSourceFileLikeNode(node: ts.Node): ts.SourceFile | ts.ModuleDeclaration {
	// we need to find a module block and return its module declaration
	// we don't need to handle empty modules/modules with jsdoc/etc
	while (!(ts.isModuleBlock(node) && ts.isStringLiteral(node.parent.name)) && !ts.isSourceFile(node)) {
		node = node.parent;
	}

	return ts.isSourceFile(node) ? node : node.parent;
}

export type NodeWithReferencedModule =
	| ts.ExportDeclaration
	| ts.ImportDeclaration
	| ts.ImportEqualsDeclaration
	| ts.ImportTypeNode
	| ts.ModuleDeclaration
;

export function resolveReferencedModule(node: NodeWithReferencedModule, typeChecker: ts.TypeChecker): ts.SourceFile | ts.ModuleDeclaration | null {
	let moduleName: ts.Expression | ts.LiteralTypeNode | undefined;

	if (ts.isExportDeclaration(node) || ts.isImportDeclaration(node)) {
		moduleName = node.moduleSpecifier;
	} else if (ts.isModuleDeclaration(node)) {
		moduleName = node.name;
	} else if (ts.isImportEqualsDeclaration(node)) {
		if (ts.isExternalModuleReference(node.moduleReference)) {
			moduleName = node.moduleReference.expression;
		}
	} else if (ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
		moduleName = node.argument.literal;
	}

	if (moduleName === undefined) {
		return null;
	}

	const moduleSymbol = typeChecker.getSymbolAtLocation(moduleName);
	if (moduleSymbol === undefined) {
		return null;
	}

	const symbol = getActualSymbol(moduleSymbol, typeChecker);
	if (symbol.valueDeclaration === undefined) {
		return null;
	}

	return ts.isSourceFile(symbol.valueDeclaration) || ts.isModuleDeclaration(symbol.valueDeclaration)
		? symbol.valueDeclaration
		: null;
}

export function getImportModuleName(imp: ts.ImportEqualsDeclaration | ts.ImportDeclaration | ts.ExportDeclaration): string | null {
	if (ts.isImportDeclaration(imp)) {
		return imp.importClause === undefined
			? null
			: (imp.moduleSpecifier as ts.StringLiteral).text
		;
	}

	if (ts.isExportDeclaration(imp)) {
		return imp.moduleSpecifier === undefined
			? null
			: (imp.moduleSpecifier as ts.StringLiteral).text
		;
	}

	if (ts.isExternalModuleReference(imp.moduleReference)) {
		if (!ts.isStringLiteral(imp.moduleReference.expression)) {
			warnLog(`Cannot handle non string-literal-like import expression: ${imp.moduleReference.expression.getText()}`);
			return null;
		}

		return imp.moduleReference.expression.text;
	}

	return null;
}

/**
 * Returns a symbol that an {@link importExportSpecifier} node references to.
 *
 * For example, for given `export { Value }` it returns a declaration of `Value` whatever it is (import statement, interface declaration, etc).
 */
export function getImportExportReferencedSymbol(importExportSpecifier: ts.ExportSpecifier | ts.ImportSpecifier, typeChecker: ts.TypeChecker): ts.Symbol {
	return importExportSpecifier.propertyName !== undefined
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		? typeChecker.getSymbolAtLocation(importExportSpecifier.propertyName)!
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		: typeChecker.getImmediateAliasedSymbol(typeChecker.getSymbolAtLocation(importExportSpecifier.name)!)!
	;
}

export function getSymbolExportStarDeclarations(symbol: ts.Symbol): ts.ExportDeclaration[] {
	if (symbol.escapedName !== ts.InternalSymbolName.ExportStar) {
		throw new Error(`Only ExportStar symbol can have export star declaration, but got ${symbol.escapedName}`);
	}

	// this means that an export contains `export * from 'module'` statement
	return getDeclarationsForSymbol(symbol).filter((decl: ts.Declaration): decl is ts.ExportDeclaration => ts.isExportDeclaration(decl) && decl.moduleSpecifier !== undefined);
}

export function getDeclarationsForExportedValues(exp: ts.ExportAssignment | ts.ExportDeclaration, typeChecker: ts.TypeChecker): ts.Declaration[] {
	const nodeForSymbol = ts.isExportAssignment(exp) ? exp.expression : exp.moduleSpecifier;
	if (nodeForSymbol === undefined) {
		return [];
	}

	const symbolForExpression = typeChecker.getSymbolAtLocation(nodeForSymbol);
	if (symbolForExpression === undefined) {
		return [];
	}

	const symbol = getActualSymbol(symbolForExpression, typeChecker);
	return getDeclarationsForSymbol(symbol);
}

export function resolveGlobalName(typeChecker: ts.TypeChecker, name: string): ts.Symbol | undefined {
	return typeChecker.resolveName(name, undefined, ts.SymbolFlags.All, false);
}
