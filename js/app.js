/**
 * Dynamics Playground - Main Application
 */
(() => {
  // ── State ──
  let nextId = 1;
  const uid = () => nextId++;

  const state = {
    variables: [],
    constants: [],
    equations: [],
    initialConditions: [],
    tdPlots: [],      // time-dependent plot configs
    tiPlots: [],      // time-independent plot configs
    solutions: {},    // icId -> solution data
    system: null,     // compiled system {fn, stateNames, stateMap, maxOrder}
    tStart: 0,
    tEnd: 50,
    dt: 0.01,
    currentTimeIndex: 0,
    totalSteps: 0,
    playing: false,
    speed: 50,
    tabs: ['main'],   // tab names
    activeTab: 'main',
    plotTabAssignment: {} // plotId -> tab name
  };

  const IC_COLORS = [
    '#e94560', '#4ecca3', '#f0a500', '#3498db', '#9b59b6',
    '#1abc9c', '#e67e22', '#e74c3c', '#2ecc71', '#f39c12',
    '#00b894', '#fd79a8', '#6c5ce7', '#00cec9', '#fab1a0'
  ];

  // ── DOM References ──
  const $variablesList = document.getElementById('variables-list');
  const $constantsList = document.getElementById('constants-list');
  const $equationsList = document.getElementById('equations-list');
  const $icsList = document.getElementById('ics-list');
  const $tdPlotsList = document.getElementById('td-plots-list');
  const $tiPlotsList = document.getElementById('ti-plots-list');
  const $solveStatus = document.getElementById('solve-status');
  const $plotGrid = document.getElementById('plot-grid');
  const $timeSlider = document.getElementById('time-slider');
  const $timeDisplay = document.getElementById('time-display');
  const $speedSlider = document.getElementById('speed-slider');
  const $modalOverlay = document.getElementById('modal-overlay');
  const $modalTitle = document.getElementById('modal-title');
  const $modalBody = document.getElementById('modal-body');
  const $modalOk = document.getElementById('modal-ok');
  const $modalCancel = document.getElementById('modal-cancel');
  const $tabBar = document.querySelector('.tab-bar');
  const $analysisResults = document.getElementById('analysis-results');

  // ── Panel Toggle ──
  document.querySelectorAll('.panel-header[data-toggle]').forEach(header => {
    header.addEventListener('click', e => {
      if (e.target.closest('.btn-add')) return;
      header.closest('.panel').classList.toggle('collapsed');
    });
  });

  // ── Sidebar Toggle ──
  document.getElementById('toggle-sidebar').addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    sidebar.classList.toggle('collapsed');
    setTimeout(() => PlotManager.resizeAll(), 350);
  });

  document.getElementById('expand-sidebar').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('collapsed');
    setTimeout(() => PlotManager.resizeAll(), 350);
  });

  // ── Add Buttons ──
  document.querySelectorAll('.btn-add').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const type = btn.dataset.add;
      switch (type) {
        case 'variable': addVariable(); break;
        case 'constant': addConstant(); break;
        case 'equation': addEquation(); break;
        case 'ic': addIC(); break;
        case 'td-plot': showTDPlotModal(); break;
        case 'ti-plot': showTIPlotModal(); break;
      }
    });
  });

  // ── Variables ──
  function addVariable(name = '') {
    const v = { id: uid(), name: name || `x${state.variables.length + 1}` };
    state.variables.push(v);
    renderVariables();
    renderEquations();
    renderICs();
    renderTDPlots();
  }

  function removeVariable(id) {
    state.variables = state.variables.filter(v => v.id !== id);
    state.equations = state.equations.filter(eq => {
      const v = state.variables.find(v => v.name === eq.varName);
      return v || !eq.varName;
    });
    renderVariables();
    renderEquations();
    renderICs();
    renderTDPlots();
  }

  function renderVariables() {
    $variablesList.innerHTML = '';
    state.variables.forEach(v => {
      const div = document.createElement('div');
      div.className = 'list-item';
      div.innerHTML = `
        <input type="text" value="${v.name}" placeholder="name" style="width:100px"
               data-id="${v.id}" class="var-name-input">
        <button class="btn-remove" data-remove-var="${v.id}" title="Remove">&times;</button>
      `;
      $variablesList.appendChild(div);
    });

    $variablesList.querySelectorAll('.var-name-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const id = parseInt(e.target.dataset.id);
        const v = state.variables.find(v => v.id === id);
        if (v) {
          const oldName = v.name;
          v.name = e.target.value.trim();
          // Update equations referencing old name
          state.equations.forEach(eq => {
            if (eq.varName === oldName) eq.varName = v.name;
          });
          renderEquations();
          renderICs();
          renderTDPlots();
        }
      });
    });

    $variablesList.querySelectorAll('[data-remove-var]').forEach(btn => {
      btn.addEventListener('click', () => removeVariable(parseInt(btn.dataset.removeVar)));
    });
  }

  // ── Constants ──
  function addConstant(name = '', value = 0) {
    const c = { id: uid(), name: name || `c${state.constants.length + 1}`, value: value };
    state.constants.push(c);
    renderConstants();
  }

  function removeConstant(id) {
    state.constants = state.constants.filter(c => c.id !== id);
    renderConstants();
  }

  function renderConstants() {
    $constantsList.innerHTML = '';
    state.constants.forEach(c => {
      const div = document.createElement('div');
      div.className = 'list-item';
      div.innerHTML = `
        <input type="text" value="${c.name}" placeholder="name" style="width:60px"
               data-id="${c.id}" class="const-name-input">
        <span style="color:var(--text-dim)">=</span>
        <input type="number" value="${c.value}" step="any"
               data-id="${c.id}" class="const-val-input" style="width:80px">
        <button class="btn-remove" data-remove-const="${c.id}" title="Remove">&times;</button>
      `;
      $constantsList.appendChild(div);
    });

    $constantsList.querySelectorAll('.const-name-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const c = state.constants.find(c => c.id === parseInt(e.target.dataset.id));
        if (c) c.name = e.target.value.trim();
      });
    });

    $constantsList.querySelectorAll('.const-val-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const c = state.constants.find(c => c.id === parseInt(e.target.dataset.id));
        if (c) c.value = parseFloat(e.target.value) || 0;
      });
    });

    $constantsList.querySelectorAll('[data-remove-const]').forEach(btn => {
      btn.addEventListener('click', () => removeConstant(parseInt(btn.dataset.removeConst)));
    });
  }

  // ── Equations ──
  function addEquation() {
    const eq = {
      id: uid(),
      varName: state.variables.length > 0 ? state.variables[0].name : '',
      order: 1,
      rhs: ''
    };
    state.equations.push(eq);
    renderEquations();
  }

  function removeEquation(id) {
    state.equations = state.equations.filter(e => e.id !== id);
    renderEquations();
  }

  function renderEquations() {
    $equationsList.innerHTML = '';
    state.equations.forEach(eq => {
      const div = document.createElement('div');
      div.className = 'eq-row';

      const varOptions = state.variables.map(v =>
        `<option value="${v.name}" ${v.name === eq.varName ? 'selected' : ''}>${v.name}</option>`
      ).join('');

      const orderOptions = [1,2,3].map(o =>
        `<option value="${o}" ${o === eq.order ? 'selected' : ''}>${"'".repeat(o)}</option>`
      ).join('');

      const derivLabel = eq.varName + "'".repeat(eq.order);

      div.innerHTML = `
        <div class="eq-lhs">
          <select data-id="${eq.id}" class="eq-var-select">${varOptions}</select>
          <select data-id="${eq.id}" class="eq-deriv-select">${orderOptions}</select>
          <span>=</span>
          <button class="btn-remove" data-remove-eq="${eq.id}" title="Remove">&times;</button>
        </div>
        <input type="text" class="eq-rhs" value="${escapeHtml(eq.rhs)}"
               data-id="${eq.id}" placeholder="e.g. sigma*(y - x)">
      `;
      $equationsList.appendChild(div);
    });

    $equationsList.querySelectorAll('.eq-var-select').forEach(sel => {
      sel.addEventListener('change', e => {
        const eq = state.equations.find(eq => eq.id === parseInt(e.target.dataset.id));
        if (eq) eq.varName = e.target.value;
      });
    });

    $equationsList.querySelectorAll('.eq-deriv-select').forEach(sel => {
      sel.addEventListener('change', e => {
        const eq = state.equations.find(eq => eq.id === parseInt(e.target.dataset.id));
        if (eq) eq.order = parseInt(e.target.value);
      });
    });

    $equationsList.querySelectorAll('.eq-rhs').forEach(inp => {
      inp.addEventListener('change', e => {
        const eq = state.equations.find(eq => eq.id === parseInt(e.target.dataset.id));
        if (eq) eq.rhs = e.target.value;
      });
    });

    $equationsList.querySelectorAll('[data-remove-eq]').forEach(btn => {
      btn.addEventListener('click', () => removeEquation(parseInt(btn.dataset.removeEq)));
    });
  }

  // ── Initial Conditions ──
  function addIC() {
    const ic = {
      id: uid(),
      name: `Point ${state.initialConditions.length + 1}`,
      color: IC_COLORS[state.initialConditions.length % IC_COLORS.length],
      values: {}
    };
    state.variables.forEach(v => ic.values[v.name] = 0);
    state.initialConditions.push(ic);
    renderICs();
    renderTDPlots();
  }

  function removeIC(id) {
    state.initialConditions = state.initialConditions.filter(ic => ic.id !== id);
    delete state.solutions[id];
    renderICs();
    renderTDPlots();
  }

  function renderICs() {
    $icsList.innerHTML = '';
    state.initialConditions.forEach(ic => {
      // Ensure all current variables have entries
      state.variables.forEach(v => {
        if (!(v.name in ic.values)) ic.values[v.name] = 0;
      });

      const div = document.createElement('div');
      div.className = 'ic-item';

      const valsHtml = state.variables.map(v => `
        <div class="ic-val">
          <label>${v.name}</label>
          <input type="number" value="${ic.values[v.name] || 0}" step="any"
                 data-ic="${ic.id}" data-var="${v.name}" class="ic-val-input">
        </div>
      `).join('');

      div.innerHTML = `
        <div class="ic-header">
          <input type="color" class="ic-color" value="${ic.color}" data-ic="${ic.id}">
          <input type="text" value="${escapeHtml(ic.name)}" data-ic="${ic.id}" class="ic-name-input">
          <button class="btn-remove" data-remove-ic="${ic.id}" title="Remove">&times;</button>
        </div>
        <div class="ic-values">${valsHtml}</div>
      `;
      $icsList.appendChild(div);
    });

    $icsList.querySelectorAll('.ic-name-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const ic = state.initialConditions.find(ic => ic.id === parseInt(e.target.dataset.ic));
        if (ic) ic.name = e.target.value;
        renderTDPlots();
      });
    });

    $icsList.querySelectorAll('.ic-color').forEach(inp => {
      inp.addEventListener('change', e => {
        const ic = state.initialConditions.find(ic => ic.id === parseInt(e.target.dataset.ic));
        if (ic) ic.color = e.target.value;
      });
    });

    $icsList.querySelectorAll('.ic-val-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const ic = state.initialConditions.find(ic => ic.id === parseInt(e.target.dataset.ic));
        if (ic) ic.values[e.target.dataset.var] = parseFloat(e.target.value) || 0;
      });
    });

    $icsList.querySelectorAll('[data-remove-ic]').forEach(btn => {
      btn.addEventListener('click', () => removeIC(parseInt(btn.dataset.removeIc)));
    });
  }

  // ── Solve ──
  document.getElementById('btn-solve').addEventListener('click', solve);

  document.getElementById('t-start').addEventListener('change', e => state.tStart = parseFloat(e.target.value));
  document.getElementById('t-end').addEventListener('change', e => state.tEnd = parseFloat(e.target.value));
  document.getElementById('dt').addEventListener('change', e => state.dt = parseFloat(e.target.value));

  function solve() {
    $solveStatus.textContent = 'Building system...';
    $solveStatus.className = '';

    const result = Parser.buildSystem(state.variables, state.constants, state.equations);
    if (result.error) {
      $solveStatus.textContent = 'Error: ' + result.error;
      $solveStatus.className = 'error';
      return;
    }

    state.system = result;
    state.solutions = {};

    const totalSteps = Math.ceil((state.tEnd - state.tStart) / state.dt);
    state.totalSteps = totalSteps;
    $timeSlider.max = totalSteps;

    let solveCount = 0;
    const totalICs = state.initialConditions.length;

    for (const ic of state.initialConditions) {
      // Build initial state vector
      const y0 = new Array(result.stateNames.length).fill(0);
      for (const [varName, val] of Object.entries(ic.values)) {
        const idx = result.stateNames.indexOf(varName);
        if (idx >= 0) y0[idx] = val;
      }

      $solveStatus.textContent = `Solving ${++solveCount}/${totalICs}: ${ic.name}...`;

      try {
        const sol = Solver.solve(result.fn, y0, state.tStart, state.tEnd, state.dt);
        state.solutions[ic.id] = sol;

        if (sol.blowup) {
          $solveStatus.textContent += ` (blowup at t=${sol.blowupTime.toFixed(3)})`;
        }
      } catch (e) {
        $solveStatus.textContent = `Error solving ${ic.name}: ${e.message}`;
        $solveStatus.className = 'error';
        return;
      }
    }

    const lastSol = Object.values(state.solutions).pop();
    const internalInfo = lastSol && lastSol.internalSteps ? ` [${lastSol.internalSteps} adaptive steps]` : '';
    $solveStatus.textContent = `Solved ${totalICs} trajectories (${totalSteps} output points)${internalInfo}`;
    $solveStatus.className = 'success';

    state.currentTimeIndex = 0;
    $timeSlider.value = 0;
    updateTimeDisplay();
    renderAllPlots();
  }

  // ── Animation ──
  let animFrame = null;
  let lastAnimTime = 0;

  document.getElementById('btn-play').addEventListener('click', () => {
    state.playing = !state.playing;
    document.getElementById('btn-play').innerHTML = state.playing ? '&#x23F8;' : '&#x25B6;';
    if (state.playing) {
      lastAnimTime = performance.now();
      animFrame = requestAnimationFrame(animLoop);
    } else if (animFrame) {
      cancelAnimationFrame(animFrame);
      animFrame = null;
    }
  });

  document.getElementById('btn-rewind').addEventListener('click', () => {
    state.currentTimeIndex = 0;
    $timeSlider.value = 0;
    updateTimeDisplay();
    renderAllPlots();
  });

  document.getElementById('btn-step-back').addEventListener('click', () => {
    if (state.currentTimeIndex > 0) {
      state.currentTimeIndex--;
      $timeSlider.value = state.currentTimeIndex;
      updateTimeDisplay();
      renderAllPlots();
    }
  });

  document.getElementById('btn-step-fwd').addEventListener('click', () => {
    if (state.currentTimeIndex < state.totalSteps) {
      state.currentTimeIndex++;
      $timeSlider.value = state.currentTimeIndex;
      updateTimeDisplay();
      renderAllPlots();
    }
  });

  $timeSlider.addEventListener('input', e => {
    state.currentTimeIndex = parseInt(e.target.value);
    updateTimeDisplay();
    renderAllPlots();
  });

  $speedSlider.addEventListener('input', e => {
    state.speed = parseInt(e.target.value);
  });

  function animLoop(now) {
    if (!state.playing) return;

    const elapsed = now - lastAnimTime;
    const stepsPerFrame = Math.max(1, Math.round(state.speed * elapsed / 100));

    state.currentTimeIndex = Math.min(state.currentTimeIndex + stepsPerFrame, state.totalSteps);
    $timeSlider.value = state.currentTimeIndex;
    updateTimeDisplay();
    renderAllPlots();

    if (state.currentTimeIndex >= state.totalSteps) {
      state.playing = false;
      document.getElementById('btn-play').innerHTML = '&#x25B6;';
      return;
    }

    lastAnimTime = now;
    animFrame = requestAnimationFrame(animLoop);
  }

  function updateTimeDisplay() {
    const t = state.tStart + state.currentTimeIndex * state.dt;
    $timeDisplay.textContent = `t = ${t.toFixed(3)}`;
  }

  // ── Time-Dependent Plots ──
  function showTDPlotModal() {
    $modalTitle.textContent = 'Create Time-Dependent Plot';

    const quantities = Parser.getPlottableQuantities(state.variables, state.equations);

    $modalBody.innerHTML = `
      <div class="form-row">
        <label>Name</label>
        <input type="text" id="modal-plot-name" value="Plot ${state.tdPlots.length + 1}">
      </div>
      <div class="form-row">
        <label>Type</label>
        <select id="modal-plot-type">
          <option value="1d">1D (Number Line)</option>
          <option value="2d" selected>2D</option>
          <option value="3d">3D</option>
        </select>
      </div>
      <div class="form-row">
        <label>Tab</label>
        <select id="modal-plot-tab">
          ${state.tabs.map(t => `<option value="${t}">${t}</option>`).join('')}
          <option value="__new__">New Tab...</option>
        </select>
      </div>
    `;

    $modalOverlay.classList.remove('hidden');

    $modalOk.onclick = () => {
      const name = document.getElementById('modal-plot-name').value || 'Plot';
      const type = document.getElementById('modal-plot-type').value;
      let tab = document.getElementById('modal-plot-tab').value;

      if (tab === '__new__') {
        tab = `Tab ${state.tabs.length + 1}`;
        state.tabs.push(tab);
        renderTabs();
      }

      // Auto-populate variables based on plot type (prefer base variables first)
      const baseVarNames = state.variables.map(v => v.name);
      const autoVars = [];
      const numVars = type === '1d' ? 1 : type === '2d' ? 2 : 3;
      for (let i = 0; i < Math.min(numVars, baseVarNames.length); i++) {
        autoVars.push({ name: baseVarNames[i], scale: 1 });
      }

      // Auto-select all initial conditions
      const autoTraces = state.initialConditions.map(ic => ic.id);

      const plot = {
        id: uid(),
        name: name,
        type: type,
        variables: autoVars,
        traces: autoTraces,
        showFullTrace: false,
        showFadingTrace: true,
        traceLength: 200,
        tab: tab
      };
      state.tdPlots.push(plot);
      state.plotTabAssignment[plot.id] = tab;
      $modalOverlay.classList.add('hidden');
      renderTDPlots();
      createPlotContainer(plot);
      switchTab(tab);
    };
    $modalCancel.onclick = () => $modalOverlay.classList.add('hidden');
  }

  function renderTDPlots() {
    $tdPlotsList.innerHTML = '';
    const quantities = Parser.getPlottableQuantities(state.variables, state.equations);

    state.tdPlots.forEach(plot => {
      const div = document.createElement('div');
      div.className = 'plot-config-item';

      // Variables section
      const varsHtml = plot.variables.map((v, vi) => `
        <div class="pc-var-item">
          <select data-plot="${plot.id}" data-vi="${vi}" class="pc-var-select">
            ${quantities.map(q => `<option value="${q}" ${q === v.name ? 'selected' : ''}>${q}</option>`).join('')}
          </select>
          <span class="scale-label">&times;</span>
          <input type="range" min="0.01" max="10" step="0.01" value="${v.scale || 1}"
                 data-plot="${plot.id}" data-vi="${vi}" class="pc-var-scale"
                 title="Scale: ${v.scale || 1}">
          <span class="scale-label pc-scale-display">${(v.scale || 1).toFixed(2)}</span>
          <button class="btn-remove" data-plot="${plot.id}" data-vi="${vi}" data-remove-var-plot>&times;</button>
        </div>
      `).join('');

      // Traces (ICs) section
      const tracesHtml = state.initialConditions.map(ic => `
        <div class="pc-trace-item">
          <input type="checkbox" data-plot="${plot.id}" data-ic="${ic.id}" class="pc-trace-check"
                 ${plot.traces.includes(ic.id) ? 'checked' : ''}>
          <span style="color:${ic.color}">${escapeHtml(ic.name)}</span>
        </div>
      `).join('');

      div.innerHTML = `
        <div class="pc-header">
          <input type="text" value="${escapeHtml(plot.name)}" data-plot="${plot.id}" class="pc-name-input">
          <span style="font-size:11px;color:var(--text-dim)">${plot.type.toUpperCase()}</span>
          <button class="btn-remove" data-remove-plot="${plot.id}" title="Remove plot">&times;</button>
        </div>

        <div style="font-size:11px;color:var(--text-dim);margin-bottom:4px">Variables:</div>
        ${varsHtml}
        <button class="btn-secondary" data-add-var-plot="${plot.id}" style="margin-top:2px;font-size:11px">+ Add Variable</button>

        <div class="pc-traces">
          <div class="pc-traces-label">Traces (Initial Conditions):</div>
          ${tracesHtml || '<div style="font-size:11px;color:var(--text-dim)">Add initial conditions first</div>'}
        </div>

        <div class="pc-options">
          <div class="pc-option-row">
            <input type="checkbox" data-plot="${plot.id}" class="pc-opt-full" ${plot.showFullTrace ? 'checked' : ''}>
            <label>Show full trace (dotted)</label>
          </div>
          <div class="pc-option-row">
            <input type="checkbox" data-plot="${plot.id}" class="pc-opt-fading" ${plot.showFadingTrace ? 'checked' : ''}>
            <label>Show fading trace</label>
          </div>
          <div class="pc-option-row">
            <label>Trace length:</label>
            <input type="number" value="${plot.traceLength}" min="10" max="5000" step="10"
                   data-plot="${plot.id}" class="pc-opt-tracelen" style="width:70px">
          </div>
        </div>
      `;
      $tdPlotsList.appendChild(div);
    });

    // Event listeners
    $tdPlotsList.querySelectorAll('.pc-name-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const plot = state.tdPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) {
          plot.name = e.target.value;
          updatePlotToolbar(plot);
        }
      });
    });

    $tdPlotsList.querySelectorAll('.pc-var-select').forEach(sel => {
      sel.addEventListener('change', e => {
        const plot = state.tdPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) {
          plot.variables[parseInt(e.target.dataset.vi)].name = e.target.value;
          renderAllPlots();
        }
      });
    });

    $tdPlotsList.querySelectorAll('.pc-var-scale').forEach(inp => {
      inp.addEventListener('input', e => {
        const plot = state.tdPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) {
          const scale = parseFloat(e.target.value);
          plot.variables[parseInt(e.target.dataset.vi)].scale = scale;
          const display = e.target.parentElement.querySelector('.pc-scale-display');
          if (display) display.textContent = scale.toFixed(2);
          renderAllPlots();
        }
      });
    });

    $tdPlotsList.querySelectorAll('[data-add-var-plot]').forEach(btn => {
      btn.addEventListener('click', e => {
        const plotId = parseInt(e.target.dataset.addVarPlot);
        const plot = state.tdPlots.find(p => p.id === plotId);
        if (plot) {
          const quantities = Parser.getPlottableQuantities(state.variables, state.equations);
          plot.variables.push({ name: quantities[1] || 't', scale: 1 });
          renderTDPlots();
          renderAllPlots();
        }
      });
    });

    $tdPlotsList.querySelectorAll('[data-remove-var-plot]').forEach(btn => {
      btn.addEventListener('click', e => {
        const plot = state.tdPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) {
          plot.variables.splice(parseInt(e.target.dataset.vi), 1);
          renderTDPlots();
          renderAllPlots();
        }
      });
    });

    $tdPlotsList.querySelectorAll('.pc-trace-check').forEach(chk => {
      chk.addEventListener('change', e => {
        const plot = state.tdPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        const icId = parseInt(e.target.dataset.ic);
        if (plot) {
          if (e.target.checked) {
            if (!plot.traces.includes(icId)) plot.traces.push(icId);
          } else {
            plot.traces = plot.traces.filter(id => id !== icId);
          }
          renderAllPlots();
        }
      });
    });

    $tdPlotsList.querySelectorAll('.pc-opt-full').forEach(chk => {
      chk.addEventListener('change', e => {
        const plot = state.tdPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) { plot.showFullTrace = e.target.checked; renderAllPlots(); }
      });
    });

    $tdPlotsList.querySelectorAll('.pc-opt-fading').forEach(chk => {
      chk.addEventListener('change', e => {
        const plot = state.tdPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) { plot.showFadingTrace = e.target.checked; renderAllPlots(); }
      });
    });

    $tdPlotsList.querySelectorAll('.pc-opt-tracelen').forEach(inp => {
      inp.addEventListener('change', e => {
        const plot = state.tdPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) { plot.traceLength = parseInt(e.target.value) || 200; renderAllPlots(); }
      });
    });

    $tdPlotsList.querySelectorAll('[data-remove-plot]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.dataset.removePlot);
        PlotManager.destroyPlot(`td-${id}`);
        const container = document.getElementById(`plot-td-${id}`);
        if (container) container.remove();
        state.tdPlots = state.tdPlots.filter(p => p.id !== id);
        renderTDPlots();
      });
    });
  }

  // ── Time-Independent Plots ──
  function showTIPlotModal() {
    $modalTitle.textContent = 'Create Phase / Vector Field Plot';

    const quantities = Parser.getPlottableQuantities(state.variables, state.equations);

    $modalBody.innerHTML = `
      <div class="form-row">
        <label>Name</label>
        <input type="text" id="modal-phase-name" value="Phase ${state.tiPlots.length + 1}">
      </div>
      <div class="form-row">
        <label>Type</label>
        <select id="modal-phase-type">
          <option value="2d" selected>2D Phase Portrait</option>
          <option value="3d">3D Phase Portrait</option>
        </select>
      </div>
      <div class="form-row">
        <label>X Axis</label>
        <select id="modal-phase-x">
          ${quantities.filter(q => q !== 't').map(q => `<option value="${q}">${q}</option>`).join('')}
        </select>
      </div>
      <div class="form-row">
        <label>Y Axis</label>
        <select id="modal-phase-y">
          ${quantities.filter(q => q !== 't').map((q, i) => `<option value="${q}" ${i === 1 ? 'selected' : ''}>${q}</option>`).join('')}
        </select>
      </div>
      <div id="modal-phase-z-row" class="form-row" style="display:none">
        <label>Z Axis</label>
        <select id="modal-phase-z">
          ${quantities.filter(q => q !== 't').map((q, i) => `<option value="${q}" ${i === 2 ? 'selected' : ''}>${q}</option>`).join('')}
        </select>
      </div>
      <div class="form-row">
        <label>Tab</label>
        <select id="modal-phase-tab">
          ${state.tabs.map(t => `<option value="${t}">${t}</option>`).join('')}
          <option value="__new__">New Tab...</option>
        </select>
      </div>
    `;

    document.getElementById('modal-phase-type').addEventListener('change', e => {
      document.getElementById('modal-phase-z-row').style.display =
        e.target.value === '3d' ? 'flex' : 'none';
    });

    $modalOverlay.classList.remove('hidden');

    $modalOk.onclick = () => {
      const name = document.getElementById('modal-phase-name').value || 'Phase';
      const type = document.getElementById('modal-phase-type').value;
      const xAxis = document.getElementById('modal-phase-x').value;
      const yAxis = document.getElementById('modal-phase-y').value;
      const zAxis = type === '3d' ? document.getElementById('modal-phase-z').value : null;
      let tab = document.getElementById('modal-phase-tab').value;

      if (tab === '__new__') {
        tab = `Tab ${state.tabs.length + 1}`;
        state.tabs.push(tab);
        renderTabs();
      }

      const fixedVals = {};
      state.variables.forEach(v => {
        if (v.name !== xAxis.replace(/'/g, '') && v.name !== yAxis.replace(/'/g, '') &&
            (!zAxis || v.name !== zAxis.replace(/'/g, ''))) {
          fixedVals[v.name] = 0;
        }
      });

      const plot = {
        id: uid(),
        name, type, xAxis, yAxis, zAxis,
        fixedVals,
        gridRes: 15,
        xRange: [-10, 10],
        yRange: [-10, 10],
        zRange: [-10, 10],
        showNullclines: false,
        tab
      };
      state.tiPlots.push(plot);
      state.plotTabAssignment[plot.id] = tab;
      $modalOverlay.classList.add('hidden');
      renderTIPlots();
      createPhasePlotContainer(plot);
      switchTab(tab);
    };
    $modalCancel.onclick = () => $modalOverlay.classList.add('hidden');
  }

  function renderTIPlots() {
    $tiPlotsList.innerHTML = '';
    const quantities = Parser.getPlottableQuantities(state.variables, state.equations);

    state.tiPlots.forEach(plot => {
      const div = document.createElement('div');
      div.className = 'plot-config-item';

      // Fixed variables
      const fixedHtml = Object.entries(plot.fixedVals).map(([name, val]) => `
        <div class="phase-fixed-var">
          <label>${name}</label>
          <input type="number" value="${val}" step="any"
                 data-plot="${plot.id}" data-var="${name}" class="phase-fixed-input">
        </div>
      `).join('');

      div.innerHTML = `
        <div class="pc-header">
          <input type="text" value="${escapeHtml(plot.name)}" data-plot="${plot.id}" class="ti-name-input">
          <span style="font-size:11px;color:var(--text-dim)">${plot.type.toUpperCase()}</span>
          <button class="btn-remove" data-remove-ti="${plot.id}" title="Remove">&times;</button>
        </div>

        <div class="phase-axis-row">
          <label>X Axis</label>
          <select data-plot="${plot.id}" class="phase-x-select">
            ${quantities.filter(q => q !== 't').map(q => `<option value="${q}" ${q === plot.xAxis ? 'selected' : ''}>${q}</option>`).join('')}
          </select>
        </div>
        <div class="phase-axis-row">
          <label>Y Axis</label>
          <select data-plot="${plot.id}" class="phase-y-select">
            ${quantities.filter(q => q !== 't').map(q => `<option value="${q}" ${q === plot.yAxis ? 'selected' : ''}>${q}</option>`).join('')}
          </select>
        </div>
        ${plot.type === '3d' ? `
        <div class="phase-axis-row">
          <label>Z Axis</label>
          <select data-plot="${plot.id}" class="phase-z-select">
            ${quantities.filter(q => q !== 't').map(q => `<option value="${q}" ${q === plot.zAxis ? 'selected' : ''}>${q}</option>`).join('')}
          </select>
        </div>` : ''}

        ${fixedHtml ? `<div class="phase-fixed-vars">
          <div style="font-size:11px;color:var(--text-dim);margin-bottom:4px">Fixed Variables:</div>
          ${fixedHtml}
        </div>` : ''}

        <div class="phase-grid-row">
          <label>Grid density</label>
          <input type="number" value="${plot.gridRes}" min="5" max="40"
                 data-plot="${plot.id}" class="phase-grid-input">
        </div>
        <div class="phase-grid-row">
          <label>X range</label>
          <input type="number" value="${plot.xRange[0]}" step="any" data-plot="${plot.id}" data-idx="0" class="phase-xrange">
          <span>to</span>
          <input type="number" value="${plot.xRange[1]}" step="any" data-plot="${plot.id}" data-idx="1" class="phase-xrange">
        </div>
        <div class="phase-grid-row">
          <label>Y range</label>
          <input type="number" value="${plot.yRange[0]}" step="any" data-plot="${plot.id}" data-idx="0" class="phase-yrange">
          <span>to</span>
          <input type="number" value="${plot.yRange[1]}" step="any" data-plot="${plot.id}" data-idx="1" class="phase-yrange">
        </div>

        <div class="pc-option-row">
          <input type="checkbox" data-plot="${plot.id}" class="phase-nullcline-check" ${plot.showNullclines ? 'checked' : ''}>
          <label>Show nullclines</label>
        </div>

        <button class="btn-secondary" data-render-phase="${plot.id}">Render</button>
      `;
      $tiPlotsList.appendChild(div);
    });

    // Event listeners
    $tiPlotsList.querySelectorAll('.ti-name-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const plot = state.tiPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) plot.name = e.target.value;
      });
    });

    $tiPlotsList.querySelectorAll('.phase-x-select').forEach(sel => {
      sel.addEventListener('change', e => {
        const plot = state.tiPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) plot.xAxis = e.target.value;
      });
    });

    $tiPlotsList.querySelectorAll('.phase-y-select').forEach(sel => {
      sel.addEventListener('change', e => {
        const plot = state.tiPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) plot.yAxis = e.target.value;
      });
    });

    $tiPlotsList.querySelectorAll('.phase-z-select').forEach(sel => {
      sel.addEventListener('change', e => {
        const plot = state.tiPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) plot.zAxis = e.target.value;
      });
    });

    $tiPlotsList.querySelectorAll('.phase-fixed-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const plot = state.tiPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) plot.fixedVals[e.target.dataset.var] = parseFloat(e.target.value) || 0;
      });
    });

    $tiPlotsList.querySelectorAll('.phase-grid-input').forEach(inp => {
      inp.addEventListener('change', e => {
        const plot = state.tiPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) plot.gridRes = parseInt(e.target.value) || 15;
      });
    });

    $tiPlotsList.querySelectorAll('.phase-xrange').forEach(inp => {
      inp.addEventListener('change', e => {
        const plot = state.tiPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) plot.xRange[parseInt(e.target.dataset.idx)] = parseFloat(e.target.value) || 0;
      });
    });

    $tiPlotsList.querySelectorAll('.phase-yrange').forEach(inp => {
      inp.addEventListener('change', e => {
        const plot = state.tiPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) plot.yRange[parseInt(e.target.dataset.idx)] = parseFloat(e.target.value) || 0;
      });
    });

    $tiPlotsList.querySelectorAll('.phase-nullcline-check').forEach(chk => {
      chk.addEventListener('change', e => {
        const plot = state.tiPlots.find(p => p.id === parseInt(e.target.dataset.plot));
        if (plot) plot.showNullclines = e.target.checked;
      });
    });

    $tiPlotsList.querySelectorAll('[data-render-phase]').forEach(btn => {
      btn.addEventListener('click', e => {
        const plotId = parseInt(e.target.dataset.renderPhase);
        renderPhasePlot(plotId);
      });
    });

    $tiPlotsList.querySelectorAll('[data-remove-ti]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.dataset.removeTi);
        PlotManager.destroyPlot(`ti-${id}`);
        const container = document.getElementById(`plot-ti-${id}`);
        if (container) container.remove();
        state.tiPlots = state.tiPlots.filter(p => p.id !== id);
        renderTIPlots();
      });
    });
  }

  // ── Plot Containers ──
  function createPlotContainer(plot) {
    const tab = plot.tab || 'main';
    let grid = getTabGrid(tab);

    const container = document.createElement('div');
    container.className = 'plot-container';
    container.id = `plot-td-${plot.id}`;
    container.innerHTML = `
      <div class="plot-toolbar">
        <span class="plot-title">${escapeHtml(plot.name)}</span>
        <button data-expand-plot="td-${plot.id}" title="Open in new tab">&#x26F6;</button>
        <button data-fullwidth="td-${plot.id}" title="Toggle full width">&#x2194;</button>
      </div>
      <div class="plot-area" id="plot-area-td-${plot.id}"></div>
    `;
    grid.appendChild(container);

    container.querySelector('[data-expand-plot]').addEventListener('click', () => {
      expandPlotToTab(`td-${plot.id}`, plot.name, container);
    });

    container.querySelector('[data-fullwidth]').addEventListener('click', () => {
      container.classList.toggle('fullwidth');
      setTimeout(() => PlotManager.resizePlot(`td-${plot.id}`), 100);
    });

    setTimeout(() => PlotManager.resizePlot(`td-${plot.id}`), 100);
  }

  function createPhasePlotContainer(plot) {
    const tab = plot.tab || 'main';
    let grid = getTabGrid(tab);

    const container = document.createElement('div');
    container.className = 'plot-container';
    container.id = `plot-ti-${plot.id}`;
    container.innerHTML = `
      <div class="plot-toolbar">
        <span class="plot-title">${escapeHtml(plot.name)}</span>
        <button data-expand-plot="ti-${plot.id}" title="Open in new tab">&#x26F6;</button>
        <button data-fullwidth="ti-${plot.id}" title="Toggle full width">&#x2194;</button>
      </div>
      <div class="plot-area" id="plot-area-ti-${plot.id}"></div>
    `;
    grid.appendChild(container);

    container.querySelector('[data-expand-plot]').addEventListener('click', () => {
      expandPlotToTab(`ti-${plot.id}`, plot.name, container);
    });

    container.querySelector('[data-fullwidth]').addEventListener('click', () => {
      container.classList.toggle('fullwidth');
      setTimeout(() => PlotManager.resizePlot(`ti-${plot.id}`), 100);
    });
  }

  function updatePlotToolbar(plot) {
    const container = document.getElementById(`plot-td-${plot.id}`);
    if (container) {
      const title = container.querySelector('.plot-title');
      if (title) title.textContent = plot.name;
    }
  }

  function expandPlotToTab(plotKey, name, container) {
    const tabName = `${name}`;
    if (!state.tabs.includes(tabName)) {
      state.tabs.push(tabName);
      renderTabs();
    }
    const grid = getTabGrid(tabName);
    grid.appendChild(container);
    container.classList.add('fullwidth');
    switchTab(tabName);
    setTimeout(() => PlotManager.resizePlot(plotKey), 200);
  }

  // ── Tabs ──
  function renderTabs() {
    $tabBar.innerHTML = '';
    state.tabs.forEach(tab => {
      const btn = document.createElement('button');
      btn.className = `tab ${tab === state.activeTab ? 'active' : ''}`;
      btn.dataset.tab = tab;
      btn.innerHTML = tab;
      if (tab !== 'main') {
        const closeBtn = document.createElement('span');
        closeBtn.className = 'tab-close';
        closeBtn.innerHTML = '&times;';
        closeBtn.addEventListener('click', e => {
          e.stopPropagation();
          closeTab(tab);
        });
        btn.appendChild(closeBtn);
      }
      btn.addEventListener('click', () => switchTab(tab));
      $tabBar.appendChild(btn);
    });
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tabName));
    document.querySelectorAll('.tab-content').forEach(tc => tc.classList.toggle('active', tc.dataset.tabContent === tabName));

    // Ensure tab content exists
    getTabGrid(tabName);
    document.querySelectorAll('.tab-content').forEach(tc => tc.classList.toggle('active', tc.dataset.tabContent === tabName));

    setTimeout(() => PlotManager.resizeAll(), 100);
  }

  function closeTab(tabName) {
    // Move plots back to main
    const grid = document.querySelector(`[data-tab-content="${tabName}"] .plot-grid`);
    const mainGrid = document.querySelector('[data-tab-content="main"] .plot-grid');
    if (grid && mainGrid) {
      while (grid.firstChild) {
        const child = grid.firstChild;
        child.classList.remove('fullwidth');
        mainGrid.appendChild(child);
      }
    }
    // Remove tab
    const tc = document.querySelector(`[data-tab-content="${tabName}"]`);
    if (tc) tc.remove();
    state.tabs = state.tabs.filter(t => t !== tabName);
    if (state.activeTab === tabName) switchTab('main');
    renderTabs();
  }

  function getTabGrid(tabName) {
    let tc = document.querySelector(`[data-tab-content="${tabName}"]`);
    if (!tc) {
      tc = document.createElement('div');
      tc.className = 'tab-content';
      tc.dataset.tabContent = tabName;
      tc.innerHTML = `<div class="plot-grid"></div>`;
      document.getElementById('plot-tabs').appendChild(tc);
    }
    return tc.querySelector('.plot-grid');
  }

  // ── Render All Plots ──
  function renderAllPlots() {
    if (!state.system) return;

    for (const plot of state.tdPlots) {
      PlotManager.renderTimeDependentPlot(
        `td-${plot.id}`,
        plot,
        state.solutions,
        state.system.stateNames,
        state.system.stateMap,
        state.currentTimeIndex,
        state.totalSteps
      );
    }
  }

  function renderPhasePlot(plotId) {
    const plot = state.tiPlots.find(p => p.id === plotId);
    if (!plot) return;

    if (!state.system) {
      // Build system if not done
      const result = Parser.buildSystem(state.variables, state.constants, state.equations);
      if (result.error) {
        alert('Error: ' + result.error);
        return;
      }
      state.system = result;
    }

    // Ensure container exists
    if (!document.getElementById(`plot-ti-${plotId}`)) {
      createPhasePlotContainer(plot);
    }

    PlotManager.renderPhasePlot(
      `ti-${plotId}`,
      plot,
      state.system.fn,
      state.system.stateNames,
      state.system.stateMap,
      state.constants
    );
  }

  // ── Analysis ──
  document.getElementById('btn-find-fixed').addEventListener('click', () => {
    if (!state.system) {
      $analysisResults.textContent = 'Solve the system first.';
      return;
    }

    const results = [];
    // Try multiple initial guesses
    const guesses = [];
    const n = state.system.stateNames.length;

    // Generate random guesses
    for (let i = 0; i < 20; i++) {
      const guess = [];
      for (let j = 0; j < n; j++) {
        guess.push((Math.random() - 0.5) * 20);
      }
      guesses.push(guess);
    }
    // Also try zeros and from ICs
    guesses.push(new Array(n).fill(0));
    for (const ic of state.initialConditions) {
      const guess = new Array(n).fill(0);
      for (const [name, val] of Object.entries(ic.values)) {
        const idx = state.system.stateNames.indexOf(name);
        if (idx >= 0) guess[idx] = val;
      }
      guesses.push(guess);
    }

    const found = [];
    for (const guess of guesses) {
      const result = Solver.findFixedPoint(state.system.fn, guess);
      if (result.converged) {
        // Check if already found (dedup)
        const isDup = found.some(fp => {
          let dist = 0;
          for (let i = 0; i < n; i++) dist += (fp[i] - result.point[i]) ** 2;
          return Math.sqrt(dist) < 1e-6;
        });
        if (!isDup) found.push(result.point);
      }
    }

    if (found.length === 0) {
      $analysisResults.textContent = 'No fixed points found. Try different initial guesses or check equations.';
      return;
    }

    let text = `Found ${found.length} fixed point(s):\n\n`;
    for (let fi = 0; fi < found.length; fi++) {
      const fp = found[fi];
      text += `Fixed Point ${fi + 1}:\n`;
      for (let i = 0; i < n; i++) {
        text += `  ${state.system.stateNames[i]} = ${fp[i].toFixed(6)}\n`;
      }

      // Compute Jacobian and eigenvalues
      const J = Solver.computeJacobian(state.system.fn, fp);
      const eigs = Solver.eigenvalues(J);

      if (eigs) {
        text += `  Eigenvalues:\n`;
        for (const ev of eigs) {
          if (Math.abs(ev.im) < 1e-10) {
            text += `    ${ev.re.toFixed(6)}\n`;
          } else {
            text += `    ${ev.re.toFixed(6)} ${ev.im >= 0 ? '+' : '-'} ${Math.abs(ev.im).toFixed(6)}i\n`;
          }
        }

        // Classify stability
        const allNeg = eigs.every(ev => ev.re < -1e-10);
        const allPos = eigs.every(ev => ev.re > 1e-10);
        const mixed = eigs.some(ev => ev.re > 1e-10) && eigs.some(ev => ev.re < -1e-10);
        const hasIm = eigs.some(ev => Math.abs(ev.im) > 1e-10);

        if (allNeg && hasIm) text += `  Classification: Stable spiral/focus\n`;
        else if (allNeg) text += `  Classification: Stable node\n`;
        else if (allPos && hasIm) text += `  Classification: Unstable spiral/focus\n`;
        else if (allPos) text += `  Classification: Unstable node\n`;
        else if (mixed) text += `  Classification: Saddle point\n`;
        else text += `  Classification: Center / Marginal\n`;
      }
      text += '\n';
    }

    $analysisResults.textContent = text;
  });

  document.getElementById('btn-jacobian').addEventListener('click', () => {
    if (!state.system) {
      $analysisResults.textContent = 'Solve the system first.';
      return;
    }

    // Use first IC as evaluation point
    const n = state.system.stateNames.length;
    const point = new Array(n).fill(0);
    if (state.initialConditions.length > 0) {
      const ic = state.initialConditions[0];
      for (const [name, val] of Object.entries(ic.values)) {
        const idx = state.system.stateNames.indexOf(name);
        if (idx >= 0) point[idx] = val;
      }
    }

    const J = Solver.computeJacobian(state.system.fn, point);

    let text = `Jacobian at (${point.map(v => v.toFixed(3)).join(', ')}):\n\n`;
    const names = state.system.stateNames;
    const maxW = Math.max(...names.map(n => n.length));

    // Header
    text += ' '.repeat(maxW + 4);
    for (let j = 0; j < n; j++) text += names[j].padStart(12);
    text += '\n';

    for (let i = 0; i < n; i++) {
      text += `d${names[i]}'/dt`.padEnd(maxW + 4);
      for (let j = 0; j < n; j++) {
        text += J[i][j].toFixed(4).padStart(12);
      }
      text += '\n';
    }

    const eigs = Solver.eigenvalues(J);
    if (eigs) {
      text += `\nEigenvalues:\n`;
      for (const ev of eigs) {
        if (Math.abs(ev.im) < 1e-10) {
          text += `  ${ev.re.toFixed(6)}\n`;
        } else {
          text += `  ${ev.re.toFixed(6)} ${ev.im >= 0 ? '+' : '-'} ${Math.abs(ev.im).toFixed(6)}i\n`;
        }
      }
    }

    $analysisResults.textContent = text;
  });

  // ── Resize ──
  window.addEventListener('resize', () => {
    setTimeout(() => PlotManager.resizeAll(), 100);
  });

  // ── Utility ──
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ── Load Lorenz Example ──
  function loadLorenzExample() {
    // Variables
    addVariable('x');
    addVariable('y');
    addVariable('z');

    // Constants
    addConstant('sigma', 10);
    addConstant('r', 28);
    addConstant('b', 8/3);

    // Equations
    state.equations.push({ id: uid(), varName: 'x', order: 1, rhs: 'sigma * (y - x)' });
    state.equations.push({ id: uid(), varName: 'y', order: 1, rhs: 'r * x - y - x * z' });
    state.equations.push({ id: uid(), varName: 'z', order: 1, rhs: 'x * y - b * z' });
    renderEquations();

    // Initial conditions
    state.initialConditions.push({
      id: uid(),
      name: 'Point 1',
      color: IC_COLORS[0],
      values: { x: 1, y: 1, z: 1 }
    });
    state.initialConditions.push({
      id: uid(),
      name: 'Point 2',
      color: IC_COLORS[1],
      values: { x: 1.001, y: 1, z: 1 }
    });
    renderICs();
  }

  // Initialize with empty state
  renderVariables();
  renderConstants();
  renderEquations();
  renderICs();
  renderTDPlots();
  renderTIPlots();
  renderTabs();

  // Show empty state
  $plotGrid.innerHTML = `
    <div class="empty-state">
      <p>Welcome to Dynamics Playground</p>
      <p class="hint">Define variables, constants, and equations in the sidebar, then solve and create plots.</p>
      <p class="hint" style="margin-top:12px">
        <button id="load-lorenz" class="btn-primary" style="width:auto;padding:8px 20px">
          Load Lorenz Attractor Example
        </button>
      </p>
    </div>
  `;

  document.getElementById('load-lorenz').addEventListener('click', () => {
    $plotGrid.innerHTML = '';
    loadLorenzExample();

    const lorenzPlot = {
      id: uid(),
      name: 'Lorenz Attractor',
      type: '3d',
      variables: [
        { name: 'x', scale: 1 },
        { name: 'y', scale: 1 },
        { name: 'z', scale: 1 }
      ],
      traces: state.initialConditions.map(ic => ic.id),
      showFullTrace: true,
      showFadingTrace: false,
      traceLength: 200,
      tab: 'main'
    };
    state.tdPlots.push(lorenzPlot);
    state.plotTabAssignment[lorenzPlot.id] = 'main';
    renderTDPlots();
    createPlotContainer(lorenzPlot);

    solve();
  });

})();
