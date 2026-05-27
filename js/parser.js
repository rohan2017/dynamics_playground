/**
 * Equation Parser - builds derivative functions from user equations
 * Uses math.js for parsing and evaluation
 */
const Parser = (() => {

  /**
   * Build a compiled derivative function from the app state.
   *
   * For each first-order equation like  x' = sigma*(y - x)
   * we compile the RHS into a function of the state variables and constants.
   *
   * Supports higher-order derivatives by introducing auxiliary variables:
   *   x'' = ... becomes  x' = v_x,  v_x' = ...
   *
   * @param {Array} variables - [{name, id}, ...]
   * @param {Array} constants - [{name, value, id}, ...]
   * @param {Array} equations - [{varName, order, rhs, id}, ...]
   * @returns {{fn: Function, stateNames: string[], error: string|null}}
   *   fn(t, y) => dy/dt array
   *   stateNames maps index to variable name
   */
  function buildSystem(variables, constants, equations) {
    try {
      const varNames = variables.map(v => v.name);

      // Determine the system: collect all state variables
      // For each variable, find the highest derivative order in equations
      const maxOrder = {};
      for (const v of varNames) maxOrder[v] = 0;

      for (const eq of equations) {
        if (!eq.varName || !eq.rhs) continue;
        const order = eq.order || 1;
        if (order > (maxOrder[eq.varName] || 0)) {
          maxOrder[eq.varName] = order;
        }
      }

      // Build state vector: for variable x with max order n,
      // state includes x, x', x'', ..., x^(n-1)
      const stateNames = [];
      const stateMap = {}; // varName -> index of base variable

      for (const v of varNames) {
        const order = maxOrder[v] || 0;
        stateMap[v] = stateNames.length;
        stateNames.push(v); // x
        for (let d = 1; d < order; d++) {
          stateNames.push(v + "'".repeat(d)); // x', x'', etc.
        }
      }

      const n = stateNames.length;

      // Build constant scope
      const constScope = {};
      for (const c of constants) {
        constScope[c.name] = parseFloat(c.value);
      }

      // Add standard functions/constants
      constScope.pi = Math.PI;
      constScope.e = Math.E;

      // Compile each equation RHS
      const compiledEqs = [];
      for (const eq of equations) {
        if (!eq.varName || !eq.rhs || eq.rhs.trim() === '') continue;
        const order = eq.order || 1;

        // Parse the RHS expression
        let exprStr = eq.rhs.trim();

        // Replace common notations
        exprStr = exprStr.replace(/\^/g, '^');

        let compiled;
        try {
          compiled = math.compile(exprStr);
        } catch (e) {
          return { fn: null, stateNames, error: `Equation for ${eq.varName}${"'".repeat(order)}: ${e.message}` };
        }

        compiledEqs.push({
          varName: eq.varName,
          order: order,
          compiled: compiled,
          targetIndex: stateMap[eq.varName] + order - 1 // index of the derivative being defined
        });
      }

      // Build the derivative function
      const fn = (t, y) => {
        const dy = new Array(n).fill(0);

        // Build scope from current state
        const scope = { ...constScope, t: t };
        for (let i = 0; i < n; i++) {
          scope[stateNames[i]] = y[i];
        }
        // Also map base var names
        for (const v of varNames) {
          scope[v] = y[stateMap[v]];
        }

        // For higher-order vars, the lower derivatives are chain-linked:
        // d(x)/dt = x', d(x')/dt = x'', etc.
        for (const v of varNames) {
          const order = maxOrder[v] || 0;
          for (let d = 0; d < order - 1; d++) {
            const fromIdx = stateMap[v] + d;
            const toIdx = stateMap[v] + d + 1;
            dy[fromIdx] = y[toIdx]; // dx/dt = x', dx'/dt = x'', etc.
          }
        }

        // Evaluate each equation
        for (const eq of compiledEqs) {
          try {
            const val = eq.compiled.evaluate(scope);
            dy[eq.targetIndex] = val;
          } catch (e) {
            dy[eq.targetIndex] = NaN;
          }
        }

        return dy;
      };

      return { fn, stateNames, stateMap, maxOrder, error: null };

    } catch (e) {
      return { fn: null, stateNames: [], error: e.message };
    }
  }

  /**
   * Evaluate a derivative field for phase portrait / vector field
   * Given axis assignments and fixed values for other variables
   */
  function buildFieldFunction(variables, constants, equations, axisVars, fixedVals) {
    const result = buildSystem(variables, constants, equations);
    if (result.error) return result;

    return result;
  }

  /**
   * Get all available quantities for plotting:
   * variables, their derivatives, t
   */
  function getPlottableQuantities(variables, equations) {
    const quantities = ['t'];
    const maxOrder = {};
    for (const v of variables) maxOrder[v.name] = 0;

    for (const eq of equations) {
      if (!eq.varName) continue;
      const order = eq.order || 1;
      if (order > (maxOrder[eq.varName] || 0)) {
        maxOrder[eq.varName] = order;
      }
    }

    for (const v of variables) {
      quantities.push(v.name);
      const order = maxOrder[v.name] || 0;
      for (let d = 1; d <= order; d++) {
        quantities.push(v.name + "'".repeat(d));
      }
    }

    return quantities;
  }

  return { buildSystem, buildFieldFunction, getPlottableQuantities };
})();
