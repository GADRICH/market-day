/**
 * app/static/js/charts.js
 *
 * Chart factory for BizPlatform.
 * All Chart.js instances on the platform are created through these
 * factory functions so styling stays consistent and in one place.
 *
 * Usage in a template:
 *
 *   <canvas id="revenue-chart"></canvas>
 *   <script>
 *     BizCharts.revenue('revenue-chart', monthLabels, revenueData, profitData);
 *   </script>
 *
 * Every factory function:
 *   1. Reads the canvas element by id
 *   2. Applies the platform design tokens
 *   3. Returns the Chart instance (for later .update() calls)
 */

const BizCharts = (() => {
  // ── Design tokens ────────────────────────────────────────────────────────
  // Read CSS variables at runtime so charts automatically respect dark/light mode.

  const T = {
    get profit() {
      return (
        getComputedStyle(document.documentElement)
          .getPropertyValue("--profit")
          .trim() || "#4ade80"
      );
    },
    get loss() {
      return (
        getComputedStyle(document.documentElement)
          .getPropertyValue("--loss")
          .trim() || "#f87171"
      );
    },
    get warn() {
      return (
        getComputedStyle(document.documentElement)
          .getPropertyValue("--warn")
          .trim() || "#fbbf24"
      );
    },
    get info() {
      return (
        getComputedStyle(document.documentElement)
          .getPropertyValue("--info")
          .trim() || "#60a5fa"
      );
    },
    get brand() {
      return (
        getComputedStyle(document.documentElement)
          .getPropertyValue("--brand")
          .trim() || "#818cf8"
      );
    },
    get border() {
      return (
        getComputedStyle(document.documentElement)
          .getPropertyValue("--border")
          .trim() || "#252540"
      );
    },
    get textSec() {
      return (
        getComputedStyle(document.documentElement)
          .getPropertyValue("--ts")
          .trim() || "#9898b0"
      );
    },
    get surface2() {
      return (
        getComputedStyle(document.documentElement)
          .getPropertyValue("--s2")
          .trim() || "#1a1a2e"
      );
    },

    // Translucent fills for area charts
    profitFill: (alpha) => `rgba(74, 222, 128, ${alpha})`,
    lossFill: (alpha) => `rgba(248, 113, 113, ${alpha})`,
    brandFill: (alpha) => `rgba(129, 140, 248, ${alpha})`,
    infoFill: (alpha) => `rgba(96, 165, 250, ${alpha})`,
  };

  // ── Shared defaults ───────────────────────────────────────────────────────
  // Applied to every chart. Individual factories can override specific keys.

  const baseScales = {
    x: {
      grid: { display: false },
      border: { display: false },
      ticks: {
        color: T.textSec,
        font: { size: 11, family: "'Inter', system-ui" },
      },
    },
    y: {
      grid: { color: T.border, drawBorder: false },
      border: { display: false, dash: [3, 3] },
      ticks: {
        color: T.textSec,
        font: { size: 11, family: "'Inter', system-ui" },
      },
    },
  };

  const baseTooltip = {
    backgroundColor: "#1a1a2e",
    borderColor: "#252540",
    borderWidth: 1,
    titleColor: "#f0f0f5",
    bodyColor: "#9898b0",
    padding: 10,
    cornerRadius: 8,
    displayColors: true,
    boxWidth: 8,
    boxHeight: 8,
    boxPadding: 4,
  };

  const baseLegend = {
    display: true,
    position: "bottom",
    labels: {
      color: "#9898b0",
      font: { size: 11, family: "'Inter', system-ui" },
      usePointStyle: true,
      pointStyleWidth: 8,
      padding: 16,
    },
  };

  // ── Helper: format currency values on y-axis ──────────────────────────────

  function nairaFormatter(value) {
    if (Math.abs(value) >= 1_000_000)
      return "₦" + (value / 1_000_000).toFixed(1) + "M";
    if (Math.abs(value) >= 1_000) return "₦" + (value / 1_000).toFixed(0) + "K";
    return "₦" + value;
  }

  // ── Factory: Revenue vs Profit line chart ─────────────────────────────────

  function revenue(canvasId, labels, revenueData, profitData) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return null;

    return new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Revenue",
            data: revenueData,
            borderColor: T.info,
            backgroundColor: T.infoFill(0.08),
            borderWidth: 2,
            pointRadius: 3,
            pointHoverRadius: 5,
            fill: true,
            tension: 0.3,
          },
          {
            label: "Net profit",
            data: profitData,
            borderColor: T.profit,
            backgroundColor: T.profitFill(0.08),
            borderWidth: 2,
            pointRadius: 3,
            pointHoverRadius: 5,
            fill: true,
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: baseLegend,
          tooltip: {
            ...baseTooltip,
            callbacks: {
              label: (ctx) =>
                ` ${ctx.dataset.label}: ${nairaFormatter(ctx.raw)}`,
            },
          },
        },
        scales: {
          ...baseScales,
          y: {
            ...baseScales.y,
            ticks: {
              ...baseScales.y.ticks,
              callback: nairaFormatter,
            },
          },
        },
      },
    });
  }

  // ── Factory: Market share donut ───────────────────────────────────────────

  function marketShare(canvasId, labels, data) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return null;

    return new Chart(ctx, {
      type: "doughnut",
      data: {
        labels,
        datasets: [
          {
            data,
            backgroundColor: [
              T.brand,
              T.info,
              T.warn,
              T.profit,
              T.loss,
              T.textSec,
            ],
            borderColor: "#13131f",
            borderWidth: 2,
            hoverOffset: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "68%",
        plugins: {
          legend: { ...baseLegend, position: "right" },
          tooltip: {
            ...baseTooltip,
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${ctx.raw.toFixed(1)}%`,
            },
          },
        },
      },
    });
  }

  // ── Factory: Cash flow waterfall (bar) ───────────────────────────────────

  function cashFlow(canvasId, labels, data) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return null;

    return new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Cash flow",
            data,
            backgroundColor: data.map((v) =>
              v >= 0 ? T.profitFill(0.7) : T.lossFill(0.7),
            ),
            borderColor: data.map((v) => (v >= 0 ? T.profit : T.loss)),
            borderWidth: 1,
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...baseTooltip,
            callbacks: {
              label: (ctx) => ` Cash flow: ${nairaFormatter(ctx.raw)}`,
            },
          },
        },
        scales: {
          ...baseScales,
          y: {
            ...baseScales.y,
            ticks: { ...baseScales.y.ticks, callback: nairaFormatter },
          },
        },
      },
    });
  }

  // ── Factory: Expense breakdown bar (stacked) ─────────────────────────────

  function expenseBreakdown(canvasId, labels, datasets) {
    /*
     * datasets: array of { label, data, color }
     * e.g. [{ label: 'Salaries', data: [...], color: '#818cf8' }, ...]
     */
    const ctx = document.getElementById(canvasId);
    if (!ctx) return null;

    return new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: datasets.map((ds) => ({
          label: ds.label,
          data: ds.data,
          backgroundColor: ds.color,
          borderRadius:
            ds === datasets[datasets.length - 1]
              ? { topLeft: 4, topRight: 4 }
              : 0,
          stack: "expenses",
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: baseLegend,
          tooltip: {
            ...baseTooltip,
            callbacks: {
              label: (ctx) =>
                ` ${ctx.dataset.label}: ${nairaFormatter(ctx.raw)}`,
            },
          },
        },
        scales: {
          ...baseScales,
          x: { ...baseScales.x, stacked: true },
          y: {
            ...baseScales.y,
            stacked: true,
            ticks: { ...baseScales.y.ticks, callback: nairaFormatter },
          },
        },
      },
    });
  }

  // ── Factory: Reputation trend line ───────────────────────────────────────

  function reputationTrend(canvasId, labels, data) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return null;

    return new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Reputation score",
            data,
            borderColor: T.brand,
            backgroundColor: T.brandFill(0.1),
            borderWidth: 2,
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: T.brand,
            fill: true,
            tension: 0.4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            ...baseTooltip,
            callbacks: {
              label: (ctx) => ` Reputation: ${ctx.raw.toFixed(1)} / 100`,
            },
          },
        },
        scales: {
          ...baseScales,
          y: {
            ...baseScales.y,
            min: 0,
            max: 100,
            ticks: { ...baseScales.y.ticks, callback: (v) => v + "/100" },
          },
        },
      },
    });
  }

  // ── Factory: Competitor comparison radar ─────────────────────────────────

  function competitorRadar(canvasId, labels, playerData, competitorDatasets) {
    /*
     * labels: ['Price', 'Quality', 'Market Share', 'Reputation', 'Marketing']
     * playerData: [85, 60, 23, 74, 70]
     * competitorDatasets: [{ label: 'FastMart', data: [...] }, ...]
     */
    const ctx = document.getElementById(canvasId);
    if (!ctx) return null;

    const colors = [T.warn, T.loss, T.info, T.profit];

    return new Chart(ctx, {
      type: "radar",
      data: {
        labels,
        datasets: [
          {
            label: "Your business",
            data: playerData,
            borderColor: T.brand,
            backgroundColor: T.brandFill(0.15),
            borderWidth: 2,
            pointBackgroundColor: T.brand,
            pointRadius: 3,
          },
          ...competitorDatasets.map((ds, i) => ({
            label: ds.label,
            data: ds.data,
            borderColor: colors[i % colors.length],
            backgroundColor: "transparent",
            borderWidth: 1.5,
            pointBackgroundColor: colors[i % colors.length],
            pointRadius: 2,
            borderDash: [4, 3],
          })),
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: baseLegend,
          tooltip: { ...baseTooltip },
        },
        scales: {
          r: {
            min: 0,
            max: 100,
            grid: { color: T.border },
            angleLines: { color: T.border },
            ticks: {
              display: false,
              stepSize: 25,
            },
            pointLabels: {
              color: T.textSec,
              font: { size: 11, family: "'Inter', system-ui" },
            },
          },
        },
      },
    });
  }

  // ── Factory: KPI sparkline (tiny inline line chart) ──────────────────────

  function sparkline(canvasId, data, color) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return null;

    const isPositive = data[data.length - 1] >= data[0];
    const lineColor = color || (isPositive ? T.profit : T.loss);

    return new Chart(ctx, {
      type: "line",
      data: {
        labels: data.map((_, i) => i),
        datasets: [
          {
            data,
            borderColor: lineColor,
            backgroundColor: "transparent",
            borderWidth: 1.5,
            pointRadius: 0,
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
          x: { display: false },
          y: { display: false },
        },
      },
    });
  }

  // ── Factory: Units sold vs demand bar ────────────────────────────────────

  function demandVsSales(canvasId, labels, demandData, soldData) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return null;

    return new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Demand",
            data: demandData,
            backgroundColor: T.infoFill(0.3),
            borderColor: T.info,
            borderWidth: 1,
            borderRadius: 3,
          },
          {
            label: "Units sold",
            data: soldData,
            backgroundColor: T.profitFill(0.6),
            borderColor: T.profit,
            borderWidth: 1,
            borderRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: baseLegend,
          tooltip: {
            ...baseTooltip,
            callbacks: {
              label: (ctx) =>
                ` ${ctx.dataset.label}: ${ctx.raw.toLocaleString()} units`,
            },
          },
        },
        scales: {
          ...baseScales,
          y: {
            ...baseScales.y,
            ticks: {
              ...baseScales.y.ticks,
              callback: (v) => v.toLocaleString(),
            },
          },
        },
      },
    });
  }

  // ── Public API ────────────────────────────────────────────────────────────

  return {
    revenue,
    marketShare,
    cashFlow,
    expenseBreakdown,
    reputationTrend,
    competitorRadar,
    sparkline,
    demandVsSales,
  };
})();
