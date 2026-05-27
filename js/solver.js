/**
 * ODE Solver - Dormand-Prince RK4(5) with adaptive step size
 */
const Solver = (() => {

  // Dormand-Prince coefficients (RK45)
  const a2 = 1/5, a3 = 3/10, a4 = 4/5, a5 = 8/9, a6 = 1, a7 = 1;

  const b21 = 1/5;
  const b31 = 3/40, b32 = 9/40;
  const b41 = 44/45, b42 = -56/15, b43 = 32/9;
  const b51 = 19372/6561, b52 = -25360/2187, b53 = 64448/6561, b54 = -212/729;
  const b61 = 9017/3168, b62 = -355/33, b63 = 46732/5247, b64 = 49/176, b65 = -5103/18656;
  const b71 = 35/384, b73 = 500/1113, b74 = 125/192, b75 = -2187/6784, b76 = 11/84;

  // 5th order solution (for error estimation)
  const e1 = 71/57600, e3 = -71/16695, e4 = 71/1920, e5 = -17253/339200, e6 = 22/525, e7 = -1/40;

  /**
   * Single Dormand-Prince step
   * Returns {y4: 4th order, y5: 5th order, err: error estimate}
   */
  function dp45Step(f, t, y, h) {
    const n = y.length;

    const k1 = f(t, y);

    const yt = new Array(n);

    for (let i = 0; i < n; i++) yt[i] = y[i] + h * b21 * k1[i];
    const k2 = f(t + a2*h, yt);

    for (let i = 0; i < n; i++) yt[i] = y[i] + h * (b31*k1[i] + b32*k2[i]);
    const k3 = f(t + a3*h, yt);

    for (let i = 0; i < n; i++) yt[i] = y[i] + h * (b41*k1[i] + b42*k2[i] + b43*k3[i]);
    const k4 = f(t + a4*h, yt);

    for (let i = 0; i < n; i++) yt[i] = y[i] + h * (b51*k1[i] + b52*k2[i] + b53*k3[i] + b54*k4[i]);
    const k5 = f(t + a5*h, yt);

    for (let i = 0; i < n; i++) yt[i] = y[i] + h * (b61*k1[i] + b62*k2[i] + b63*k3[i] + b64*k4[i] + b65*k5[i]);
    const k6 = f(t + a6*h, yt);

    // 4th order solution (used as the result)
    const y4 = new Array(n);
    for (let i = 0; i < n; i++) {
      y4[i] = y[i] + h * (b71*k1[i] + b73*k3[i] + b74*k4[i] + b75*k5[i] + b76*k6[i]);
    }

    const k7 = f(t + h, y4);

    // Error estimate (difference between 4th and 5th order)
    let err = 0;
    for (let i = 0; i < n; i++) {
      const ei = h * (e1*k1[i] + e3*k3[i] + e4*k4[i] + e5*k5[i] + e6*k6[i] + e7*k7[i]);
      const scale = Math.max(Math.abs(y[i]), Math.abs(y4[i]), 1e-10);
      err = Math.max(err, Math.abs(ei) / scale);
    }

    return { yNew: y4, err, k1, k7 };
  }

  /**
   * Solve ODE system using Dormand-Prince RK4(5) with adaptive stepping,
   * then interpolate onto a uniform output grid.
   *
   * @param {Function} f - derivative function f(t, y) => dy array
   * @param {number[]} y0 - initial state
   * @param {number} tStart - start time
   * @param {number} tEnd - end time
   * @param {number} dtOutput - output time step (uniform grid for plotting)
   * @param {object} [opts] - options
   * @param {number} [opts.atol=1e-8] - absolute tolerance
   * @param {number} [opts.rtol=1e-6] - relative tolerance
   * @param {number} [opts.maxSteps=500000] - max internal steps
   * @returns {{t: Float64Array, y: Float64Array[], blowup: boolean, blowupTime?: number, internalSteps: number}}
   */
  function solve(f, y0, tStart, tEnd, dtOutput, opts = {}) {
    const atol = opts.atol || 1e-8;
    const rtol = opts.rtol || 1e-6;
    const maxSteps = opts.maxSteps || 500000;
    const n = y0.length;

    // Output grid
    const outputSteps = Math.ceil((tEnd - tStart) / dtOutput);
    const tOut = new Float64Array(outputSteps + 1);
    const yOut = [];
    for (let i = 0; i < n; i++) yOut.push(new Float64Array(outputSteps + 1));

    for (let i = 0; i <= outputSteps; i++) {
      tOut[i] = tStart + i * dtOutput;
    }
    tOut[outputSteps] = tEnd; // ensure exact end

    // Set initial conditions
    for (let i = 0; i < n; i++) yOut[i][0] = y0[i];

    // Adaptive integration
    let t = tStart;
    let y = y0.slice();
    let h = dtOutput; // initial step size
    let outIdx = 1; // next output index to fill
    let internalSteps = 0;

    // Dense output buffer: store accepted steps for interpolation
    // We integrate forward and fill output points as we pass them
    while (t < tEnd - 1e-15 && outIdx <= outputSteps && internalSteps < maxSteps) {
      // Don't step past tEnd
      if (t + h > tEnd) h = tEnd - t;
      // Don't step past next output point by too much (but allow overshooting for interpolation)
      // Actually, we just step and fill all passed output points via interpolation

      const { yNew, err } = dp45Step(f, t, y, h);
      internalSteps++;

      // Check for blowup
      let blowup = false;
      for (let i = 0; i < n; i++) {
        if (!isFinite(yNew[i])) { blowup = true; break; }
      }
      if (blowup) {
        // Fill remaining with last known values
        for (let oi = outIdx; oi <= outputSteps; oi++) {
          for (let i = 0; i < n; i++) yOut[i][oi] = NaN;
        }
        return { t: tOut, y: yOut, blowup: true, blowupTime: t, internalSteps };
      }

      // Step size control
      const tol = atol + rtol * 1;
      if (err > tol && h > dtOutput * 0.01) {
        // Reject step, reduce h
        const factor = Math.max(0.2, 0.9 * Math.pow(tol / (err + 1e-30), 0.2));
        h *= factor;
        continue; // retry
      }

      // Accept step
      const tNew = t + h;

      // Fill output points between t and tNew using linear interpolation
      while (outIdx <= outputSteps && tOut[outIdx] <= tNew + 1e-15) {
        const tTarget = tOut[outIdx];
        if (Math.abs(tTarget - tNew) < 1e-15) {
          // Exact match
          for (let i = 0; i < n; i++) yOut[i][outIdx] = yNew[i];
        } else {
          // Hermite interpolation using f evaluations at endpoints
          const theta = (tTarget - t) / h;
          // Simple linear interpolation (good enough for dense output grid)
          for (let i = 0; i < n; i++) {
            yOut[i][outIdx] = y[i] + theta * (yNew[i] - y[i]);
          }
        }
        outIdx++;
      }

      t = tNew;
      y = yNew;

      // Adjust step size for next step
      if (err < 1e-30) {
        h = Math.min(h * 5, tEnd - t);
      } else {
        const factor = Math.min(5.0, Math.max(0.2, 0.9 * Math.pow(tol / err, 0.2)));
        h *= factor;
      }

      // Clamp h to reasonable bounds
      h = Math.max(h, 1e-12);
      h = Math.min(h, (tEnd - tStart) / 10);
    }

    // Fill any remaining output points
    for (let oi = outIdx; oi <= outputSteps; oi++) {
      for (let i = 0; i < n; i++) yOut[i][oi] = y[i];
    }

    return { t: tOut, y: yOut, blowup: false, internalSteps };
  }

  /**
   * Evaluate derivatives at a single point (for vector field plots)
   */
  function evalDerivatives(f, t, y) {
    return f(t, y);
  }

  /**
   * Newton's method to find fixed points (where f(0, y*) = 0)
   */
  function findFixedPoint(f, guess, tol = 1e-10, maxIter = 100) {
    const n = guess.length;
    let y = guess.slice();
    const eps = 1e-8;

    for (let iter = 0; iter < maxIter; iter++) {
      const fVal = f(0, y);

      let maxF = 0;
      for (let i = 0; i < n; i++) maxF = Math.max(maxF, Math.abs(fVal[i]));
      if (maxF < tol) return { point: y, converged: true };

      // Numerical Jacobian
      const J = [];
      for (let i = 0; i < n; i++) J.push(new Array(n));
      for (let j = 0; j < n; j++) {
        const yp = y.slice();
        yp[j] += eps;
        const fp = f(0, yp);
        for (let i = 0; i < n; i++) J[i][j] = (fp[i] - fVal[i]) / eps;
      }

      // Gaussian elimination: solve J * delta = -fVal
      const aug = [];
      for (let i = 0; i < n; i++) aug.push([...J[i], -fVal[i]]);

      for (let col = 0; col < n; col++) {
        let maxRow = col;
        for (let row = col + 1; row < n; row++) {
          if (Math.abs(aug[row][col]) > Math.abs(aug[maxRow][col])) maxRow = row;
        }
        [aug[col], aug[maxRow]] = [aug[maxRow], aug[col]];
        if (Math.abs(aug[col][col]) < 1e-14) break;
        for (let row = col + 1; row < n; row++) {
          const factor = aug[row][col] / aug[col][col];
          for (let k = col; k <= n; k++) aug[row][k] -= factor * aug[col][k];
        }
      }

      const delta = new Array(n).fill(0);
      for (let row = n - 1; row >= 0; row--) {
        if (Math.abs(aug[row][row]) < 1e-14) continue;
        delta[row] = aug[row][n];
        for (let col = row + 1; col < n; col++) delta[row] -= aug[row][col] * delta[col];
        delta[row] /= aug[row][row];
      }

      for (let i = 0; i < n; i++) y[i] += delta[i];
    }

    return { point: y, converged: false };
  }

  /**
   * Compute Jacobian numerically at a point
   */
  function computeJacobian(f, y, eps = 1e-8) {
    const n = y.length;
    const fVal = f(0, y);
    const J = [];
    for (let i = 0; i < n; i++) J.push(new Array(n));
    for (let j = 0; j < n; j++) {
      const yp = y.slice();
      yp[j] += eps;
      const fp = f(0, yp);
      for (let i = 0; i < n; i++) J[i][j] = (fp[i] - fVal[i]) / eps;
    }
    return J;
  }

  /**
   * Compute eigenvalues of a matrix
   */
  function eigenvalues(M) {
    const n = M.length;
    if (n === 1) return [{ re: M[0][0], im: 0 }];

    if (n === 2) {
      const tr = M[0][0] + M[1][1];
      const det = M[0][0]*M[1][1] - M[0][1]*M[1][0];
      const disc = tr*tr - 4*det;
      if (disc >= 0) {
        return [
          { re: (tr + Math.sqrt(disc)) / 2, im: 0 },
          { re: (tr - Math.sqrt(disc)) / 2, im: 0 }
        ];
      } else {
        return [
          { re: tr / 2, im: Math.sqrt(-disc) / 2 },
          { re: tr / 2, im: -Math.sqrt(-disc) / 2 }
        ];
      }
    }

    // For larger matrices use math.js
    try {
      const result = math.eigs(M);
      return result.values.map(v => {
        if (typeof v === 'number') return { re: v, im: 0 };
        if (v.re !== undefined) return { re: v.re, im: v.im };
        return { re: v, im: 0 };
      });
    } catch (e) {
      return null;
    }
  }

  return { solve, evalDerivatives, findFixedPoint, computeJacobian, eigenvalues };
})();
