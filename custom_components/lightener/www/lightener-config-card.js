/**
 * Lightener Config Card
 * 
 * A Home Assistant custom card for visually configuring Lightener brightness mappings.
 * Uses Chart.js with the dragdata plugin for interactive drag-and-drop editing.
 */

// Dynamic script loader
const loadScript = (src) => {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
};

// Color palette for different light entities
const COLORS = [
  { bg: 'rgba(255, 99, 132, 0.2)', border: 'rgb(255, 99, 132)' },
  { bg: 'rgba(54, 162, 235, 0.2)', border: 'rgb(54, 162, 235)' },
  { bg: 'rgba(255, 206, 86, 0.2)', border: 'rgb(255, 206, 86)' },
  { bg: 'rgba(75, 192, 192, 0.2)', border: 'rgb(75, 192, 192)' },
  { bg: 'rgba(153, 102, 255, 0.2)', border: 'rgb(153, 102, 255)' },
  { bg: 'rgba(255, 159, 64, 0.2)', border: 'rgb(255, 159, 64)' },
  { bg: 'rgba(199, 199, 199, 0.2)', border: 'rgb(199, 199, 199)' },
  { bg: 'rgba(83, 102, 255, 0.2)', border: 'rgb(83, 102, 255)' },
];

class LightenerConfigCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._chart = null;
    this._isDirty = false;
    this._entityData = {};
    this._entryId = null;
    this._config = null;
    this._hass = null;
    this._initialized = false;
    this._scriptsLoaded = false;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._initialized && this._config) {
      this._initialize();
    }
  }

  setConfig(config) {
    if (!config.entity && !config.entry_id) {
      throw new Error('You need to define entity or entry_id');
    }
    this._config = config;
    if (this._hass) {
      this._initialize();
    }
  }

  async _loadScripts() {
    if (this._scriptsLoaded) return;
    
    await loadScript('https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js');
    await loadScript('https://cdn.jsdelivr.net/npm/chartjs-plugin-dragdata@2.2.5/dist/chartjs-plugin-dragdata.min.js');
    
    this._scriptsLoaded = true;
  }

  async _initialize() {
    if (this._initialized) return;
    this._initialized = true;

    this._render();
    
    try {
      await this._loadScripts();
      await this._loadData();
    } catch (err) {
      console.error('Failed to initialize Lightener Config Card:', err);
      this._showError('Failed to load Chart.js: ' + err.message);
    }
  }

  async _loadData() {
    if (!this._hass) return;

    if (this._config.entry_id) {
      await this._loadConfigFromWebsocket(this._config.entry_id);
    } else if (this._config.entities) {
      this._parseEntitiesConfig(this._config.entities);
      this._friendlyName = this._config.name || this._config.entity || 'Lightener';
      this._updateChart();
    }
  }

  _parseEntitiesConfig(entities) {
    this._entityData = {};
    
    for (const [entityId, entityConfig] of Object.entries(entities)) {
      const brightness = entityConfig.brightness || entityConfig || {};
      const points = [{ x: 0, y: 0 }];
      
      for (const [virtual, entity] of Object.entries(brightness)) {
        const x = parseInt(virtual, 10);
        const y = parseInt(entity, 10);
        if (!isNaN(x) && !isNaN(y) && x > 0) {
          points.push({ x, y });
        }
      }
      
      points.sort((a, b) => a.x - b.x);
      
      if (!points.find(p => p.x === 100)) {
        points.push({ x: 100, y: 100 });
      }
      
      this._entityData[entityId] = points;
    }
  }

  async _loadConfigFromWebsocket(entryId) {
    if (!this._hass) return;
    
    try {
      const result = await this._hass.callWS({
        type: 'lightener/get_config',
        entry_id: entryId,
      });
      
      if (result) {
        this._friendlyName = result.friendly_name;
        this._entryId = entryId;
        this._parseEntitiesConfig(result.entities || {});
        this._updateChart();
      }
    } catch (err) {
      console.error('Failed to load Lightener config:', err);
      this._showError('Failed to load config: ' + err.message);
    }
  }

  _render() {
    const style = `
      :host {
        display: block;
      }
      .card {
        background: var(--ha-card-background, var(--card-background-color, white));
        border-radius: var(--ha-card-border-radius, 12px);
        box-shadow: var(--ha-card-box-shadow, 0 2px 8px rgba(0,0,0,0.1));
        padding: 16px;
      }
      .card-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
      }
      .card-header h2 {
        margin: 0;
        font-size: 1.2em;
        color: var(--primary-text-color);
      }
      .chart-container {
        position: relative;
        height: 300px;
        width: 100%;
      }
      .controls {
        display: flex;
        gap: 8px;
        margin-top: 16px;
        flex-wrap: wrap;
      }
      .control-btn {
        padding: 8px 16px;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
        transition: background-color 0.2s, opacity 0.2s;
      }
      .control-btn.primary {
        background-color: var(--primary-color, #03a9f4);
        color: white;
      }
      .control-btn.primary:hover {
        opacity: 0.9;
      }
      .control-btn.secondary {
        background-color: var(--secondary-background-color, #e0e0e0);
        color: var(--primary-text-color);
      }
      .control-btn.secondary:hover {
        opacity: 0.8;
      }
      .control-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .add-point-controls {
        display: flex;
        gap: 8px;
        align-items: center;
        margin-top: 12px;
        padding: 12px;
        background: var(--secondary-background-color, #f5f5f5);
        border-radius: 8px;
        flex-wrap: wrap;
      }
      .add-point-controls label {
        font-size: 14px;
        color: var(--secondary-text-color);
      }
      .add-point-controls input,
      .add-point-controls select {
        padding: 6px 10px;
        border: 1px solid var(--divider-color, #e0e0e0);
        border-radius: 4px;
        background: var(--card-background-color, white);
        color: var(--primary-text-color);
        font-size: 14px;
      }
      .add-point-controls input[type="number"] {
        width: 70px;
      }
      .dirty-indicator {
        color: var(--warning-color, #ff9800);
        font-size: 12px;
        margin-left: 8px;
      }
      .output-section {
        margin-top: 16px;
        padding: 12px;
        background: var(--secondary-background-color, #f5f5f5);
        border-radius: 8px;
      }
      .output-header {
        font-weight: bold;
        margin-bottom: 8px;
        color: var(--primary-text-color);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .output-content {
        font-family: monospace;
        font-size: 12px;
        background: var(--card-background-color, white);
        padding: 8px;
        border-radius: 4px;
        max-height: 120px;
        overflow-y: auto;
        white-space: pre-wrap;
      }
      .error {
        color: var(--error-color, #f44336);
        padding: 8px;
        background: rgba(244, 67, 54, 0.1);
        border-radius: 4px;
        margin-top: 8px;
      }
      .toggle-output {
        font-size: 12px;
        cursor: pointer;
        color: var(--primary-color);
      }
      .loading {
        display: flex;
        justify-content: center;
        align-items: center;
        height: 300px;
        color: var(--secondary-text-color);
      }
    `;

    this.shadowRoot.innerHTML = `
      <style>${style}</style>
      <div class="card">
        <div class="card-header">
          <h2>
            <span id="title">Loading...</span>
            <span id="dirty" class="dirty-indicator" style="display:none">●</span>
          </h2>
        </div>

        <div class="chart-container">
          <canvas id="lightenerChart"></canvas>
        </div>

        <div class="add-point-controls">
          <label>Entity:</label>
          <select id="entitySelect"></select>
          <label>Virtual %:</label>
          <input type="number" id="addPointX" min="1" max="99" value="50" />
          <label>Entity %:</label>
          <input type="number" id="addPointY" min="0" max="100" value="50" />
          <button class="control-btn secondary" id="addPointBtn">Add Point</button>
          <button class="control-btn secondary" id="removePointBtn">Remove Last</button>
        </div>

        <div class="controls">
          <button class="control-btn secondary" id="resetBtn">Reset to Linear</button>
          <button class="control-btn secondary" id="copyBtn">Copy Config</button>
          <button class="control-btn primary" id="saveBtn" disabled>Save</button>
        </div>

        <div class="output-section">
          <div class="output-header">
            <span>Configuration</span>
            <span class="toggle-output" id="toggleOutput">Show/Hide</span>
          </div>
          <div class="output-content" id="outputContent" style="display:none"></div>
        </div>

        <div id="errorContainer"></div>
      </div>
    `;

    // Bind event handlers
    this.shadowRoot.getElementById('addPointBtn').addEventListener('click', () => this._addPoint());
    this.shadowRoot.getElementById('removePointBtn').addEventListener('click', () => this._removeLastPoint());
    this.shadowRoot.getElementById('resetBtn').addEventListener('click', () => this._resetToLinear());
    this.shadowRoot.getElementById('copyBtn').addEventListener('click', () => this._copyToClipboard());
    this.shadowRoot.getElementById('saveBtn').addEventListener('click', () => this._saveConfig());
    this.shadowRoot.getElementById('toggleOutput').addEventListener('click', () => {
      const output = this.shadowRoot.getElementById('outputContent');
      output.style.display = output.style.display === 'none' ? 'block' : 'none';
    });
  }

  _updateChart() {
    const canvas = this.shadowRoot?.getElementById('lightenerChart');
    if (!canvas || typeof Chart === 'undefined') {
      console.warn('Chart.js not loaded yet or canvas not found');
      return;
    }

    // Update title
    const titleEl = this.shadowRoot.getElementById('title');
    if (titleEl) titleEl.textContent = this._friendlyName || 'Lightener Config';

    // Update entity select
    this._updateEntitySelect();

    // Update output
    this._updateOutput();

    // Prepare datasets
    const datasets = [];
    let colorIndex = 0;

    for (const [entityId, points] of Object.entries(this._entityData)) {
      const color = COLORS[colorIndex % COLORS.length];
      const state = this._hass?.states[entityId];
      const friendlyName = state?.attributes?.friendly_name || entityId.split('.').pop();

      datasets.push({
        label: friendlyName,
        data: points.map(p => ({ x: p.x, y: p.y })),
        borderColor: color.border,
        backgroundColor: color.bg,
        fill: false,
        tension: 0.1,
        pointRadius: 6,
        pointHoverRadius: 8,
        pointBackgroundColor: color.border,
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        entityId: entityId,
      });

      colorIndex++;
    }

    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--primary-text-color') || '#333';
    const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--divider-color') || '#e0e0e0';

    const self = this;
    const chartConfig = {
      type: 'line',
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            type: 'linear',
            min: 0,
            max: 100,
            title: {
              display: true,
              text: 'Virtual Light Brightness (%)',
              color: textColor,
            },
            ticks: { color: textColor },
            grid: { color: gridColor },
          },
          y: {
            type: 'linear',
            min: 0,
            max: 100,
            title: {
              display: true,
              text: 'Entity Brightness (%)',
              color: textColor,
            },
            ticks: { color: textColor },
            grid: { color: gridColor },
          },
        },
        plugins: {
          legend: {
            display: true,
            position: 'top',
            labels: { color: textColor },
          },
          tooltip: {
            callbacks: {
              label: function(context) {
                const point = context.raw;
                return context.dataset.label + ': ' + point.x + '% → ' + point.y + '%';
              },
            },
          },
          dragData: {
            round: 0,
            showTooltip: true,
            dragX: true,
            onDragStart: function(e, datasetIndex, index, value) {
              // Prevent dragging endpoints (0 and 100)
              if (value.x === 0 || value.x === 100) return false;
              return true;
            },
            onDrag: function(e, datasetIndex, index, value) {
              // Clamp values
              value.x = Math.max(1, Math.min(99, Math.round(value.x)));
              value.y = Math.max(0, Math.min(100, Math.round(value.y)));
              return value;
            },
            onDragEnd: function(e, datasetIndex, index, value) {
              self._setDirty(true);
              self._syncDataFromChart();
              self._updateOutput();
            },
          },
        },
      },
    };

    if (this._chart) {
      this._chart.data = chartConfig.data;
      this._chart.options = chartConfig.options;
      this._chart.update('none');
    } else {
      const ctx = canvas.getContext('2d');
      this._chart = new Chart(ctx, chartConfig);
    }
  }

  _updateEntitySelect() {
    const select = this.shadowRoot?.getElementById('entitySelect');
    if (!select) return;

    select.innerHTML = '';
    for (const entityId of Object.keys(this._entityData)) {
      const state = this._hass?.states[entityId];
      const name = state?.attributes?.friendly_name || entityId.split('.').pop();
      const option = document.createElement('option');
      option.value = entityId;
      option.textContent = name;
      select.appendChild(option);
    }
  }

  _updateOutput() {
    const output = this.shadowRoot?.getElementById('outputContent');
    if (!output) return;

    const lines = [];
    for (const [entityId, points] of Object.entries(this._entityData)) {
      const state = this._hass?.states[entityId];
      const name = state?.attributes?.friendly_name || entityId;
      lines.push('# ' + name);
      for (const point of points) {
        if (point.x > 0) {
          lines.push(point.x + ': ' + point.y);
        }
      }
      lines.push('');
    }
    output.textContent = lines.join('\n');
  }

  _syncDataFromChart() {
    if (!this._chart) return;

    for (const dataset of this._chart.data.datasets) {
      const entityId = dataset.entityId;
      if (entityId && this._entityData[entityId]) {
        this._entityData[entityId] = dataset.data
          .map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }))
          .sort((a, b) => a.x - b.x);
      }
    }
  }

  _setDirty(dirty) {
    this._isDirty = dirty;
    const dirtyEl = this.shadowRoot?.getElementById('dirty');
    const saveBtn = this.shadowRoot?.getElementById('saveBtn');
    if (dirtyEl) dirtyEl.style.display = dirty ? 'inline' : 'none';
    if (saveBtn) saveBtn.disabled = !dirty;
  }

  _addPoint() {
    const select = this.shadowRoot.getElementById('entitySelect');
    const xInput = this.shadowRoot.getElementById('addPointX');
    const yInput = this.shadowRoot.getElementById('addPointY');
    
    const entityId = select?.value;
    const x = parseInt(xInput?.value, 10);
    const y = parseInt(yInput?.value, 10);

    if (!entityId || isNaN(x) || isNaN(y) || x < 1 || x > 99 || y < 0 || y > 100) {
      this._showError('Invalid point values. X must be 1-99, Y must be 0-100.');
      return;
    }

    if (!this._entityData[entityId]) return;

    // Remove existing point at same x
    this._entityData[entityId] = this._entityData[entityId].filter(p => p.x !== x);
    this._entityData[entityId].push({ x, y });
    this._entityData[entityId].sort((a, b) => a.x - b.x);

    this._setDirty(true);
    this._updateChart();
  }

  _removeLastPoint() {
    const select = this.shadowRoot.getElementById('entitySelect');
    const entityId = select?.value;
    
    if (!entityId || !this._entityData[entityId]) return;

    const points = this._entityData[entityId];
    // Remove the last non-endpoint point
    for (let i = points.length - 1; i >= 0; i--) {
      if (points[i].x !== 0 && points[i].x !== 100) {
        points.splice(i, 1);
        break;
      }
    }

    this._setDirty(true);
    this._updateChart();
  }

  _resetToLinear() {
    for (const entityId of Object.keys(this._entityData)) {
      this._entityData[entityId] = [
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ];
    }
    this._setDirty(true);
    this._updateChart();
  }

  _exportConfig() {
    const output = {};
    for (const [entityId, points] of Object.entries(this._entityData)) {
      const brightness = {};
      for (const point of points) {
        if (point.x > 0) {
          brightness[String(point.x)] = String(point.y);
        }
      }
      output[entityId] = { brightness };
    }
    return output;
  }

  _copyToClipboard() {
    const output = this.shadowRoot?.getElementById('outputContent');
    if (output) {
      navigator.clipboard.writeText(output.textContent).then(function() {
        console.log('Config copied to clipboard');
      });
    }
  }

  async _saveConfig() {
    if (!this._hass) return;

    const config = this._exportConfig();

    if (this._entryId) {
      try {
        await this._hass.callWS({
          type: 'lightener/update_config',
          entry_id: this._entryId,
          entities: config,
        });
        
        this._setDirty(false);
        this._showError('');
        
        this.dispatchEvent(new CustomEvent('lightener-config-saved', {
          bubbles: true,
          composed: true,
          detail: { entry_id: this._entryId, entities: config },
        }));
        
      } catch (err) {
        console.error('Failed to save:', err);
        this._showError('Save failed: ' + err.message);
      }
    } else {
      this.dispatchEvent(new CustomEvent('lightener-config-changed', {
        bubbles: true,
        composed: true,
        detail: { entity: this._config.entity, entities: config },
      }));
      this._setDirty(false);
    }
  }

  _showError(message) {
    const container = this.shadowRoot?.getElementById('errorContainer');
    if (container) {
      container.innerHTML = message ? '<div class="error">' + message + '</div>' : '';
    }
  }

  getCardSize() {
    return 5;
  }
}

customElements.define('lightener-config-card', LightenerConfigCard);

// Register with HA
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'lightener-config-card',
  name: 'Lightener Config Card',
  description: 'Visual editor for Lightener brightness mappings',
  preview: true,
});

console.info(
  '%c LIGHTENER-CONFIG-CARD %c v1.0.0 ',
  'color: white; background: #ff6b6b; font-weight: bold;',
  'color: #ff6b6b; background: white; font-weight: bold;'
);
