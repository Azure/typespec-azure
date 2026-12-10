/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as go from "../../codemodel/index.js";
import { AzcorePackageNames, GeneratedHelperNames, ReservedWords } from "../../naming/mappings.js";
import { CodegenError } from "./errors.js";

const packageScopes = new WeakMap<go.PackageContent, Scope>();

/**
 * tracks the identifiers visible within a Go block so that
 * emitted locals never collide with or shadow an existing name.
 */
export class Scope {
  private readonly names = new Set<string>();
  private readonly bindings = new Map<object, string>();

  private constructor(private readonly parent?: Scope) {}

  /**
   * creates the scope for a Go function's body.
   *
   * @param pkg the package that contains the function
   * @param names the function's receiver and parameter names
   * @returns the function's scope
   */
  static forFunction(pkg: go.PackageContent, names: Iterable<string>): Scope {
    let pkgScope = packageScopes.get(pkg);
    if (!pkgScope) {
      pkgScope = new Scope();
      for (const name of [
        ...ReservedWords,
        ...AzcorePackageNames,
        ...GeneratedHelperNames,
        ...go.getPackageSymbols(pkg),
      ]) {
        pkgScope.names.add(name);
      }
      packageScopes.set(pkg, pkgScope);
    }
    const scope = new Scope(pkgScope);
    for (const name of names) {
      scope.names.add(name);
    }
    return scope;
  }

  /** creates the scope for a block nested within this one */
  child(): Scope {
    return new Scope(this);
  }

  /** returns true if name is declared in this scope or any enclosing scope */
  isVisible(name: string): boolean {
    return this.names.has(name) || (this.parent?.isVisible(name) ?? false);
  }

  /**
   * declares a local in this scope.
   * returns the first candidate that's not visible. if all
   * candidates are visible, the last one is suffixed with a number.
   *
   * @param candidates the preferred names in order of preference
   * @returns the declared name
   */
  declare(...candidates: [string, ...string[]]): string {
    let name = candidates.find((candidate) => !this.isVisible(candidate));
    if (!name) {
      const last = candidates[candidates.length - 1];
      let suffix = 1;
      do {
        name = `${last}${suffix++}`;
      } while (this.isVisible(name));
    }
    this.names.add(name);
    return name;
  }

  /**
   * declares a local in this scope for key so it can be retrieved with lookup.
   *
   * @param key the entity for which the local is declared
   * @param candidates the preferred names in order of preference
   * @returns the declared name
   */
  declareFor(key: object, ...candidates: [string, ...string[]]): string {
    const name = this.declare(...candidates);
    this.bindings.set(key, name);
    return name;
  }

  /**
   * returns name for reuse on the left-hand side of a := statement.
   * a := only reuses a variable declared in the same scope, in any other
   * scope it declares a new variable that shadows the existing one.
   *
   * @param name a name declared in this scope
   * @returns name
   */
  reuse(name: string): string {
    if (!this.names.has(name)) {
      throw new CodegenError(
        "InternalError",
        `:= would shadow ${name} as it isn't declared in the current scope`,
      );
    }
    return name;
  }

  /** returns the local declared for key in this scope or any enclosing scope */
  lookup(key: object): string | undefined {
    return this.bindings.get(key) ?? this.parent?.lookup(key);
  }
}
