/**
 * Plot Manager - handles creating and updating all plot types
 */
const PlotManager = (() => {
  const COLORS = [
    '#e94560', '#4ecca3', '#f0a500', '#3498db', '#9b59b6',
    '#1abc9c', '#e67e22', '#e74c3c', '#2ecc71', '#f39c12',
    '#00b894', '#fd79a8', '#6c5ce7', '#00cec9', '#fab1a0'
  ];

  const plotInstances = {};
  let resizeObserver = null;

  function getColor(index) {
    return COLORS[index % COLORS.length];
  }

  /**
   * Create or update a time-dependent plot
   */
  function renderTimeDependentPlot(plotId, config, solutions, stateNames, stateMap, currentTimeIndex, totalSteps) {
    const container = document.getElementById(`plot-area-${plotId}`);
    if (!container) return;

    const plotType = config.type; // '1d', '2d', '3d'
    const vars = config.variables || [];
    const traceICs = config.traces || [];
    const showFullTrace = config.showFullTrace || false;
    const showFadingTrace = config.showFadingTrace !== false;
    const traceLength = config.traceLength || 200;

    if (vars.length === 0 || traceICs.length === 0) {
      renderEmptyPlot(container, 'Select variables and initial conditions');
      return;
    }

    const data = [];
    const tIdx = currentTimeIndex;

    if (plotType === '1d') {
      render1DPlot(container, plotId, config, solutions, stateNames, stateMap, tIdx, totalSteps);
      return;
    }

    if (plotType === '2d') {
      render2DPlot(container, plotId, config, solutions, stateNames, stateMap, tIdx, totalSteps);
      return;
    }

    if (plotType === '3d') {
      render3DPlot(container, plotId, config, solutions, stateNames, stateMap, tIdx, totalSteps);
      return;
    }
  }

  function getVarData(varSpec, solution, stateNames) {
    if (varSpec === 't') return solution.t;
    const idx = stateNames.indexOf(varSpec);
    if (idx >= 0 && solution.y[idx]) return solution.y[idx];
    return null;
  }

  function render1DPlot(container, plotId, config, solutions, stateNames, stateMap, tIdx, totalSteps) {
    const vars = config.variables || [];
    const traceICs = config.traces || [];
    const showFullTrace = config.showFullTrace || false;
    const showFadingTrace = config.showFadingTrace !== false;
    const traceLength = config.traceLength || 200;
    const data = [];

    let yPos = 0;
    for (let vi = 0; vi < vars.length; vi++) {
      const varSpec = vars[vi];
      const scale = varSpec.scale || 1;
      const varName = varSpec.name;

      for (let ti = 0; ti < traceICs.length; ti++) {
        const icId = traceICs[ti];
        const sol = solutions[icId];
        if (!sol) continue;

        const varData = getVarData(varName, sol, stateNames);
        if (!varData) continue;

        const color = getColor(vi * traceICs.length + ti);

        // Full dotted trace
        if (showFullTrace) {
          const xAll = [];
          const yAll = [];
          for (let i = 0; i < varData.length; i++) {
            xAll.push(varData[i] * scale);
            yAll.push(yPos);
          }
          data.push({
            x: xAll, y: yAll,
            mode: 'lines',
            line: { color: color, width: 1, dash: 'dot' },
            opacity: 0.3,
            showlegend: false,
            hoverinfo: 'skip'
          });
        }

        // Fading trace
        if (showFadingTrace && tIdx > 0) {
          const start = Math.max(0, tIdx - traceLength);
          const xTrace = [];
          const yTrace = [];
          for (let i = start; i <= tIdx; i++) {
            xTrace.push(varData[i] * scale);
            yTrace.push(yPos);
          }
          data.push({
            x: xTrace, y: yTrace,
            mode: 'lines',
            line: { color: color, width: 2 },
            opacity: 0.6,
            showlegend: false,
            hoverinfo: 'skip'
          });
        }

        // Current point
        if (tIdx < varData.length) {
          data.push({
            x: [varData[tIdx] * scale],
            y: [yPos],
            mode: 'markers',
            marker: { size: 12, color: color, symbol: 'circle' },
            name: `${varName} (IC ${ti + 1})`,
            hovertemplate: `${varName}=%{x:.4f}<extra></extra>`
          });
        }
      }
      yPos++;
    }

    const layout = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(22,33,62,0.5)',
      font: { color: '#eee', size: 11 },
      margin: { l: 50, r: 20, t: 10, b: 40 },
      xaxis: { gridcolor: 'rgba(255,255,255,0.1)', zeroline: true, zerolinecolor: 'rgba(255,255,255,0.3)' },
      yaxis: {
        gridcolor: 'rgba(255,255,255,0.1)',
        tickvals: vars.map((_, i) => i),
        ticktext: vars.map(v => v.name),
        range: [-0.5, vars.length - 0.5]
      },
      showlegend: true,
      legend: { font: { size: 10 }, bgcolor: 'rgba(0,0,0,0.3)' }
    };

    plotOrUpdate(container, plotId, data, layout);
  }

  function render2DPlot(container, plotId, config, solutions, stateNames, stateMap, tIdx, totalSteps) {
    const vars = config.variables || [];
    const traceICs = config.traces || [];
    const showFullTrace = config.showFullTrace || false;
    const showFadingTrace = config.showFadingTrace !== false;
    const traceLength = config.traceLength || 200;
    const data = [];

    if (vars.length < 2) {
      renderEmptyPlot(container, 'Select at least 2 variables for 2D plot');
      return;
    }

    const xVar = vars[0].name;
    const yVar = vars[1].name;
    const xScale = vars[0].scale || 1;
    const yScale = vars[1].scale || 1;

    for (let ti = 0; ti < traceICs.length; ti++) {
      const icId = traceICs[ti];
      const sol = solutions[icId];
      if (!sol) continue;

      const xData = getVarData(xVar, sol, stateNames);
      const yData = getVarData(yVar, sol, stateNames);
      if (!xData || !yData) continue;

      const color = getColor(ti);

      // Full dotted trace
      if (showFullTrace) {
        const xAll = [], yAll = [];
        for (let i = 0; i < xData.length; i++) {
          xAll.push(xData[i] * xScale);
          yAll.push(yData[i] * yScale);
        }
        data.push({
          x: xAll, y: yAll,
          mode: 'lines',
          line: { color, width: 1, dash: 'dot' },
          opacity: 0.3,
          showlegend: false,
          hoverinfo: 'skip'
        });
      }

      // Fading trace
      if (showFadingTrace && tIdx > 0) {
        const start = Math.max(0, tIdx - traceLength);
        const xTrace = [], yTrace = [];
        const opacities = [];
        for (let i = start; i <= Math.min(tIdx, xData.length - 1); i++) {
          xTrace.push(xData[i] * xScale);
          yTrace.push(yData[i] * yScale);
          opacities.push(0.1 + 0.9 * (i - start) / (tIdx - start + 1));
        }
        data.push({
          x: xTrace, y: yTrace,
          mode: 'lines',
          line: { color, width: 2 },
          opacity: 0.7,
          showlegend: false,
          hoverinfo: 'skip'
        });
      }

      // Current point
      if (tIdx < xData.length) {
        data.push({
          x: [xData[tIdx] * xScale],
          y: [yData[tIdx] * yScale],
          mode: 'markers',
          marker: { size: 10, color, symbol: 'circle',
            line: { color: 'white', width: 2 } },
          name: `IC ${ti + 1}`,
          hovertemplate: `${xVar}=%{x:.4f}<br>${yVar}=%{y:.4f}<extra></extra>`
        });
      }
    }

    const layout = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(22,33,62,0.5)',
      font: { color: '#eee', size: 11 },
      margin: { l: 50, r: 20, t: 10, b: 40 },
      xaxis: {
        title: xVar,
        gridcolor: 'rgba(255,255,255,0.1)',
        zeroline: true,
        zerolinecolor: 'rgba(255,255,255,0.3)'
      },
      yaxis: {
        title: yVar,
        gridcolor: 'rgba(255,255,255,0.1)',
        zeroline: true,
        zerolinecolor: 'rgba(255,255,255,0.3)'
      },
      showlegend: traceICs.length > 1,
      legend: { font: { size: 10 }, bgcolor: 'rgba(0,0,0,0.3)' }
    };

    plotOrUpdate(container, plotId, data, layout);
  }

  function render3DPlot(container, plotId, config, solutions, stateNames, stateMap, tIdx, totalSteps) {
    const vars = config.variables || [];
    const traceICs = config.traces || [];
    const showFullTrace = config.showFullTrace || false;
    const showFadingTrace = config.showFadingTrace !== false;
    const traceLength = config.traceLength || 200;
    const data = [];

    if (vars.length < 3) {
      renderEmptyPlot(container, 'Select at least 3 variables for 3D plot');
      return;
    }

    const xVar = vars[0].name;
    const yVar = vars[1].name;
    const zVar = vars[2].name;
    const xScale = vars[0].scale || 1;
    const yScale = vars[1].scale || 1;
    const zScale = vars[2].scale || 1;

    for (let ti = 0; ti < traceICs.length; ti++) {
      const icId = traceICs[ti];
      const sol = solutions[icId];
      if (!sol) continue;

      const xData = getVarData(xVar, sol, stateNames);
      const yData = getVarData(yVar, sol, stateNames);
      const zData = getVarData(zVar, sol, stateNames);
      if (!xData || !yData || !zData) continue;

      const color = getColor(ti);

      // Full dotted trace
      if (showFullTrace) {
        const xAll = [], yAll = [], zAll = [];
        for (let i = 0; i < xData.length; i++) {
          xAll.push(xData[i] * xScale);
          yAll.push(yData[i] * yScale);
          zAll.push(zData[i] * zScale);
        }
        data.push({
          x: xAll, y: yAll, z: zAll,
          type: 'scatter3d',
          mode: 'lines',
          line: { color, width: 1, dash: 'dot' },
          opacity: 0.3,
          showlegend: false,
          hoverinfo: 'skip'
        });
      }

      // Fading trace
      if (showFadingTrace && tIdx > 0) {
        const start = Math.max(0, tIdx - traceLength);
        const xTrace = [], yTrace = [], zTrace = [];
        for (let i = start; i <= Math.min(tIdx, xData.length - 1); i++) {
          xTrace.push(xData[i] * xScale);
          yTrace.push(yData[i] * yScale);
          zTrace.push(zData[i] * zScale);
        }
        data.push({
          x: xTrace, y: yTrace, z: zTrace,
          type: 'scatter3d',
          mode: 'lines',
          line: { color, width: 3 },
          opacity: 0.8,
          showlegend: false,
          hoverinfo: 'skip'
        });
      }

      // Current point
      if (tIdx < xData.length) {
        data.push({
          x: [xData[tIdx] * xScale],
          y: [yData[tIdx] * yScale],
          z: [zData[tIdx] * zScale],
          type: 'scatter3d',
          mode: 'markers',
          marker: { size: 6, color, symbol: 'circle',
            line: { color: 'white', width: 1 } },
          name: `IC ${ti + 1}`,
          hovertemplate: `${xVar}=%{x:.4f}<br>${yVar}=%{y:.4f}<br>${zVar}=%{z:.4f}<extra></extra>`
        });
      }
    }

    const layout = {
      paper_bgcolor: '#16213e',
      font: { color: '#eee', size: 11 },
      margin: { l: 0, r: 0, t: 0, b: 0 },
      scene: {
        xaxis: { title: xVar, gridcolor: 'rgba(255,255,255,0.15)', backgroundcolor: '#1a1a2e', color: '#eee' },
        yaxis: { title: yVar, gridcolor: 'rgba(255,255,255,0.15)', backgroundcolor: '#1a1a2e', color: '#eee' },
        zaxis: { title: zVar, gridcolor: 'rgba(255,255,255,0.15)', backgroundcolor: '#1a1a2e', color: '#eee' },
        bgcolor: '#1a1a2e'
      },
      showlegend: traceICs.length > 1,
      legend: { font: { size: 10 }, bgcolor: 'rgba(0,0,0,0.3)' }
    };

    plotOrUpdate(container, plotId, data, layout, true);
  }

  /**
   * Render a time-independent (phase/vector field) plot
   */
  function renderPhasePlot(plotId, config, systemFn, stateNames, stateMap, constants) {
    const container = document.getElementById(`plot-area-${plotId}`);
    if (!container) return;

    const xAxis = config.xAxis; // e.g., 'x' or "x'"
    const yAxis = config.yAxis;
    const zAxis = config.zAxis; // optional for 3D
    const fixedVals = config.fixedVals || {};
    const gridRes = config.gridRes || 20;
    const xRange = config.xRange || [-10, 10];
    const yRange = config.yRange || [-10, 10];
    const zRange = config.zRange || [-10, 10];
    const is3D = !!zAxis;

    if (!systemFn || !xAxis || !yAxis) {
      renderEmptyPlot(container, 'Configure axes and solve first');
      return;
    }

    // Determine if axes are variables or derivatives
    const xIsDerivative = xAxis.includes("'");
    const yIsDerivative = yAxis.includes("'");

    const data = [];

    if (!is3D) {
      // 2D vector field
      const xVals = [], yVals = [], uVals = [], vVals = [];
      const dx = (xRange[1] - xRange[0]) / gridRes;
      const dy = (yRange[1] - yRange[0]) / gridRes;

      for (let i = 0; i <= gridRes; i++) {
        for (let j = 0; j <= gridRes; j++) {
          const xv = xRange[0] + i * dx;
          const yv = yRange[0] + j * dy;

          // Build state vector
          const state = new Array(stateNames.length).fill(0);
          // Set fixed values
          for (const [name, val] of Object.entries(fixedVals)) {
            const idx = stateNames.indexOf(name);
            if (idx >= 0) state[idx] = parseFloat(val);
          }

          // Set the axis variables
          const xBaseVar = xAxis.replace(/'/g, '');
          const yBaseVar = yAxis.replace(/'/g, '');
          const xIdx = stateNames.indexOf(xIsDerivative ? xAxis : xBaseVar);
          const yIdx = stateNames.indexOf(yIsDerivative ? yAxis : yBaseVar);

          if (xIdx >= 0) state[xIdx] = xv;
          if (yIdx >= 0) state[yIdx] = yv;

          const deriv = systemFn(0, state);

          // Get the derivative components
          let u, v;
          if (xIsDerivative) {
            // x-axis is a derivative, so we plot dx'/dt vs something
            u = deriv[xIdx] || 0;
          } else {
            u = deriv[stateNames.indexOf(xBaseVar)] || 0;
          }
          if (yIsDerivative) {
            v = deriv[yIdx] || 0;
          } else {
            v = deriv[stateNames.indexOf(yBaseVar)] || 0;
          }

          if (!isFinite(u) || !isFinite(v)) continue;

          // Normalize arrow length for visibility
          const mag = Math.sqrt(u*u + v*v);
          if (mag > 0) {
            const scale = Math.min(dx * 0.4, mag) / mag;
            u *= scale;
            v *= scale;
          }

          xVals.push(xv);
          yVals.push(yv);
          uVals.push(u);
          vVals.push(v);
        }
      }

      // Draw arrows as annotations (Plotly doesn't have native quiver)
      // Instead, use cone/line approach
      // Use scatter + custom arrows via shapes
      // Simpler: use scatter traces for arrow tails and heads
      const arrowX = [], arrowY = [];
      for (let k = 0; k < xVals.length; k++) {
        arrowX.push(xVals[k], xVals[k] + uVals[k], null);
        arrowY.push(yVals[k], yVals[k] + vVals[k], null);
      }

      // Color by magnitude
      const mags = xVals.map((_, k) => Math.sqrt(uVals[k]**2 + vVals[k]**2));
      const maxMag = Math.max(...mags, 1e-10);

      data.push({
        x: arrowX,
        y: arrowY,
        mode: 'lines',
        line: { color: 'rgba(78, 204, 163, 0.6)', width: 1.5 },
        showlegend: false,
        hoverinfo: 'skip'
      });

      // Arrow heads as markers at arrow tips
      const headX = [], headY = [];
      for (let k = 0; k < xVals.length; k++) {
        headX.push(xVals[k] + uVals[k]);
        headY.push(yVals[k] + vVals[k]);
      }
      data.push({
        x: headX,
        y: headY,
        mode: 'markers',
        marker: { size: 3, color: 'rgba(78, 204, 163, 0.8)', symbol: 'circle' },
        showlegend: false,
        hoverinfo: 'skip'
      });

      // Nullclines
      if (config.showNullclines) {
        // x-nullcline: where dx/dt = 0
        // y-nullcline: where dy/dt = 0
        // Compute on a finer grid
        const fineRes = gridRes * 3;
        const fdx = (xRange[1] - xRange[0]) / fineRes;
        const fdy = (yRange[1] - yRange[0]) / fineRes;

        const xNull = { x: [], y: [] };
        const yNull = { x: [], y: [] };

        for (let i = 0; i <= fineRes; i++) {
          for (let j = 0; j <= fineRes; j++) {
            const xv = xRange[0] + i * fdx;
            const yv = yRange[0] + j * fdy;

            const state = new Array(stateNames.length).fill(0);
            for (const [name, val] of Object.entries(fixedVals)) {
              const idx = stateNames.indexOf(name);
              if (idx >= 0) state[idx] = parseFloat(val);
            }

            const xBaseVar = xAxis.replace(/'/g, '');
            const yBaseVar = yAxis.replace(/'/g, '');
            const xi = stateNames.indexOf(xIsDerivative ? xAxis : xBaseVar);
            const yi = stateNames.indexOf(yIsDerivative ? yAxis : yBaseVar);
            if (xi >= 0) state[xi] = xv;
            if (yi >= 0) state[yi] = yv;

            const deriv = systemFn(0, state);
            const u = xIsDerivative ? deriv[xi] : deriv[stateNames.indexOf(xBaseVar)];
            const v = yIsDerivative ? deriv[yi] : deriv[stateNames.indexOf(yBaseVar)];

            if (Math.abs(u) < fdx * 0.5) {
              xNull.x.push(xv);
              xNull.y.push(yv);
            }
            if (Math.abs(v) < fdy * 0.5) {
              yNull.x.push(xv);
              yNull.y.push(yv);
            }
          }
        }

        if (xNull.x.length > 0) {
          data.push({
            x: xNull.x, y: xNull.y,
            mode: 'markers',
            marker: { size: 2, color: '#e94560', opacity: 0.5 },
            name: `${xAxis}' = 0`,
            hoverinfo: 'skip'
          });
        }
        if (yNull.x.length > 0) {
          data.push({
            x: yNull.x, y: yNull.y,
            mode: 'markers',
            marker: { size: 2, color: '#f0a500', opacity: 0.5 },
            name: `${yAxis}' = 0`,
            hoverinfo: 'skip'
          });
        }
      }

      const layout = {
        paper_bgcolor: 'rgba(0,0,0,0)',
        plot_bgcolor: 'rgba(22,33,62,0.5)',
        font: { color: '#eee', size: 11 },
        margin: { l: 50, r: 20, t: 10, b: 40 },
        xaxis: {
          title: xAxis,
          range: xRange,
          gridcolor: 'rgba(255,255,255,0.1)',
          zeroline: true,
          zerolinecolor: 'rgba(255,255,255,0.3)'
        },
        yaxis: {
          title: yAxis,
          range: yRange,
          gridcolor: 'rgba(255,255,255,0.1)',
          zeroline: true,
          zerolinecolor: 'rgba(255,255,255,0.3)'
        },
        showlegend: !!config.showNullclines,
        legend: { font: { size: 10 }, bgcolor: 'rgba(0,0,0,0.3)' }
      };

      plotOrUpdate(container, plotId, data, layout);

    } else {
      // 3D vector field / phase portrait
      const xVals = [], yVals = [], zVals = [];
      const uVals = [], vVals = [], wVals = [];
      const dx = (xRange[1] - xRange[0]) / gridRes;
      const dy = (yRange[1] - yRange[0]) / gridRes;
      const dz = (zRange[1] - zRange[0]) / gridRes;

      for (let i = 0; i <= gridRes; i++) {
        for (let j = 0; j <= gridRes; j++) {
          for (let k = 0; k <= gridRes; k++) {
            const xv = xRange[0] + i * dx;
            const yv = yRange[0] + j * dy;
            const zv = zRange[0] + k * dz;

            const state = new Array(stateNames.length).fill(0);
            for (const [name, val] of Object.entries(fixedVals)) {
              const idx = stateNames.indexOf(name);
              if (idx >= 0) state[idx] = parseFloat(val);
            }

            const xBaseVar = xAxis.replace(/'/g, '');
            const yBaseVar = yAxis.replace(/'/g, '');
            const zBaseVar = zAxis.replace(/'/g, '');
            const xi = stateNames.indexOf(xBaseVar);
            const yi = stateNames.indexOf(yBaseVar);
            const zi = stateNames.indexOf(zBaseVar);
            if (xi >= 0) state[xi] = xv;
            if (yi >= 0) state[yi] = yv;
            if (zi >= 0) state[zi] = zv;

            const deriv = systemFn(0, state);
            let u = deriv[xi] || 0, v = deriv[yi] || 0, w = deriv[zi] || 0;

            if (!isFinite(u) || !isFinite(v) || !isFinite(w)) continue;

            xVals.push(xv); yVals.push(yv); zVals.push(zv);
            uVals.push(u); vVals.push(v); wVals.push(w);
          }
        }
      }

      data.push({
        type: 'cone',
        x: xVals, y: yVals, z: zVals,
        u: uVals, v: vVals, w: wVals,
        colorscale: [[0, '#4ecca3'], [1, '#e94560']],
        sizemode: 'absolute',
        sizeref: dx * 0.5,
        anchor: 'tail',
        showscale: false,
        opacity: 0.6
      });

      const layout = {
        paper_bgcolor: '#16213e',
        font: { color: '#eee', size: 11 },
        margin: { l: 0, r: 0, t: 0, b: 0 },
        scene: {
          xaxis: { title: xAxis, range: xRange, gridcolor: 'rgba(255,255,255,0.15)', backgroundcolor: '#1a1a2e', color: '#eee' },
          yaxis: { title: yAxis, range: yRange, gridcolor: 'rgba(255,255,255,0.15)', backgroundcolor: '#1a1a2e', color: '#eee' },
          zaxis: { title: zAxis, range: zRange, gridcolor: 'rgba(255,255,255,0.15)', backgroundcolor: '#1a1a2e', color: '#eee' },
          bgcolor: '#1a1a2e'
        },
        showlegend: false
      };

      plotOrUpdate(container, plotId, data, layout, true);
    }
  }

  function plotOrUpdate(container, plotId, data, layout, is3D = false) {
    const config = {
      responsive: true,
      displayModeBar: true,
      modeBarButtonsToRemove: ['sendDataToCloud'],
      displaylogo: false
    };

    // Preserve camera for 3D plots
    const existing = plotInstances[plotId];
    if (existing && is3D) {
      const currentLayout = container._fullLayout;
      if (currentLayout && currentLayout.scene && currentLayout.scene._scene) {
        const camera = currentLayout.scene._scene.getCamera();
        if (camera && layout.scene) {
          layout.scene.camera = camera;
        }
      }
    }

    if (existing) {
      Plotly.react(container, data, layout, config);
    } else {
      Plotly.newPlot(container, data, layout, config);
      plotInstances[plotId] = true;
    }
  }

  function renderEmptyPlot(container, message) {
    container.innerHTML = `<div class="empty-state"><p>${message}</p></div>`;
  }

  function destroyPlot(plotId) {
    const container = document.getElementById(`plot-area-${plotId}`);
    if (container) {
      try { Plotly.purge(container); } catch(e) {}
    }
    delete plotInstances[plotId];
  }

  function resizePlot(plotId) {
    const container = document.getElementById(`plot-area-${plotId}`);
    if (container && plotInstances[plotId]) {
      try { Plotly.Plots.resize(container); } catch(e) {}
    }
  }

  function resizeAll() {
    for (const plotId of Object.keys(plotInstances)) {
      resizePlot(plotId);
    }
  }

  return {
    renderTimeDependentPlot,
    renderPhasePlot,
    destroyPlot,
    resizePlot,
    resizeAll,
    getColor
  };
})();
