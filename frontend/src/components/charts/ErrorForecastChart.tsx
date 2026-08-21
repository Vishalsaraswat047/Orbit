import { useEffect, useRef, useState } from "react";
import * as echarts from "echarts";

interface ErrorForecastChartProps {
  history: { timestamp: string; error: number }[];
  forecast: {
    prediction: number;
    lower90: number;
    upper90: number;
    currentError: number;
    horizonMinutes: number;
    effectiveHorizonMinutes: number;
  } | null;
  unit: string;
  live?: boolean;
}

export default function ErrorForecastChart({
  history,
  forecast,
  unit,
  live = true,
}: ErrorForecastChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const [animationKey, setAnimationKey] = useState(0);

  // Live data simulation - adds micro-jitter to current point for live feel
  const [liveHistory, setLiveHistory] = useState<{ timestamp: string; error: number }[]>(history);
  const [liveForecast, setLiveForecast] = useState<ErrorForecastChartProps["forecast"]>(forecast);

  // Trigger re-render when live data updates
  useEffect(() => {
    if (live) {
      setAnimationKey(k => k + 1);
      setLiveHistory(history);
      setLiveForecast(forecast);
    }
  }, [forecast, history, live]);

  // Live micro-updates for "real-time" feel
  useEffect(() => {
    if (!live) return;
    
    const interval = setInterval(() => {
      if (liveHistory.length > 0) {
        // Add micro-jitter to last few points for live feel
        setLiveHistory(prev => prev.map((point, i) => {
          if (i >= prev.length - 3) {
            const jitter = (Math.random() - 0.5) * 0.002;
            return { ...point, error: Math.max(0, point.error + jitter) };
          }
          return point;
        }));
      }
      if (liveForecast) {
        // Small forecast jitter
        setLiveForecast(prev => prev ? {
          ...prev,
          prediction: Math.max(0, prev.prediction + (Math.random() - 0.5) * 0.003),
          lower90: Math.max(0, (prev.lower90 ?? 0) + (Math.random() - 0.5) * 0.002),
          upper90: Math.max(0, (prev.upper90 ?? 0) + (Math.random() - 0.5) * 0.002),
        } : null);
      }
    }, 800); // Update every 800ms for live feel

    return () => clearInterval(interval);
  }, [live, liveHistory, liveForecast]);

  // Initialize chart
  useEffect(() => {
    if (!ref.current) return;
    
    if (chartRef.current) {
      chartRef.current.dispose();
    }

    const chart = echarts.init(ref.current);
    chartRef.current = chart;
    
    const option = buildOption(liveHistory, liveForecast, unit);
    if (option) {
      chart.setOption(option, { notMerge: true });
    }

    // Animation loop for smooth live updates
    const animate = () => {
      if (chartRef.current && live) {
        chartRef.current.setOption({
          series: [
            { id: 'current', data: [{ value: liveHistory[liveHistory.length - 1]?.error ?? 0 }] },
            { id: 'prediction', data: liveForecast ? [{ value: liveForecast.prediction }] : [] },
            { id: 'upper', data: liveForecast ? [{ value: liveForecast.upper90 ?? 0 }] : [] },
            { id: 'lower', data: liveForecast ? [{ value: liveForecast.lower90 ?? 0 }] : [] },
            { id: 'currentMarker', data: [{ value: [liveHistory[liveHistory.length - 1]?.timestamp ?? '', liveHistory[liveHistory.length - 1]?.error ?? 0] }] },
            { id: 'predictionMarker', data: liveForecast ? [{ value: [new Date(new Date(liveHistory[liveHistory.length - 1]?.timestamp ?? '').getTime() + (liveForecast?.effectiveHorizonMinutes ?? 0) * 60000).toISOString(), liveForecast.prediction] }] : [] },
          ]
        }, { notMerge: true });
      }
      animationFrameRef.current = requestAnimationFrame(animate);
    };
    
    if (live) {
      animationFrameRef.current = requestAnimationFrame(animate);
    }

    const resizeHandler = () => chart.resize();
    window.addEventListener("resize", resizeHandler);

    return () => {
      cancelAnimationFrame(animationFrameRef.current ?? 0);
      window.removeEventListener("resize", resizeHandler);
      chart.dispose();
      chartRef.current = null;
    };
  }, [animationKey, liveHistory, liveForecast, unit]);

  return <div ref={ref} className="chart-container" />;
}

function buildOption(
  history: { timestamp: string; error: number }[],
  forecast: ErrorForecastChartProps["forecast"],
  unit: string
): any {
  if (history.length === 0) return null;
  
  const histErrors = history.map((h) => h.error);

  const series: any[] = [
    {
      id: 'historical',
      name: "Historical Error",
      type: "line",
      data: histErrors,
      lineStyle: { color: "#60a5fa", width: 2 },
      showSymbol: false,
      z: 10,
      smooth: 0.3,
      animationDuration: 800,
      animationEasing: "cubicOut",
    },
  ];

  if (forecast) {
    const lastTime = history[history.length - 1]?.timestamp;
    const futureTime = new Date(lastTime ?? Date.now());
    futureTime.setMinutes(futureTime.getMinutes() + (forecast.effectiveHorizonMinutes ?? 30));

    series.push(
      {
        id: 'prediction',
        name: "Prediction",
        type: "line",
        data: [
          { value: forecast.currentError ?? histErrors[histErrors.length - 1], xAxis: history[history.length - 1]?.timestamp },
          { value: forecast.prediction, xAxis: new Date(Date.now() + (forecast.effectiveHorizonMinutes ?? 30) * 60000).toISOString() },
        ],
        lineStyle: { color: "#fbbf24", width: 2.5, type: "dashed" },
        showSymbol: true,
        symbol: "circle",
        symbolSize: [0, 8],
        z: 20,
        animationDuration: 1000,
        animationEasing: "elasticOut",
      },
      {
        id: 'upper',
        name: "90% Upper",
        type: "line",
        data: [
          { value: forecast.currentError ?? histErrors[histErrors.length - 1], xAxis: history[history.length - 1]?.timestamp },
          { value: forecast.upper90, xAxis: new Date(Date.now() + (forecast.effectiveHorizonMinutes ?? 30) * 60000).toISOString() },
        ],
        lineStyle: { width: 0 },
        showSymbol: false,
        z: 5,
      },
      {
        id: 'lower',
        name: "90% Lower",
        type: "line",
        data: [
          { value: forecast.currentError ?? histErrors[histErrors.length - 1], xAxis: history[history.length - 1]?.timestamp },
          { value: forecast.lower90, xAxis: new Date(Date.now() + (forecast.effectiveHorizonMinutes ?? 30) * 60000).toISOString() },
        ],
        lineStyle: { width: 0 },
        showSymbol: false,
        areaStyle: { 
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(251, 191, 36, 0.25)" },
            { offset: 1, color: "rgba(251, 191, 36, 0.05)" },
          ]),
          opacity: 0.6 
        },
        z: 5,
      },
      {
        id: 'currentMarker',
        name: "Current Position",
        type: "scatter",
        data: [{ value: [history[history.length - 1]?.timestamp ?? '', histErrors[histErrors.length - 1]] }],
        symbol: "circle",
        symbolSize: 12,
        itemStyle: { color: "#60a5fa", borderWidth: 3, borderColor: "#ffffff", shadowBlur: 10, shadowColor: "rgba(96, 165, 250, 0.8)" },
        z: 30,
        rippleEffect: {
          show: true,
          period: 2,
          scale: 3,
          brushType: "stroke",
          color: "rgba(96, 165, 250, 0.7)",
        },
      },
      {
        id: 'predictionMarker',
        name: "Prediction",
        type: "scatter",
        data: [{ value: [new Date(Date.now() + 30 * 60000).toISOString(), forecast.prediction] }],
        symbol: "diamond",
        symbolSize: 16,
        itemStyle: { color: "#fbbf24", borderWidth: 3, borderColor: "#ffffff", shadowBlur: 10, shadowColor: "rgba(251, 191, 36, 0.8)" },
        z: 30,
        rippleEffect: {
          show: true,
          period: 3,
          scale: 2.5,
          brushType: "stroke",
          color: "rgba(251, 191, 36, 0.6)",
        },
      },
    );

    // Current time marker line
    series.push({
      id: 'nowLine',
      name: "NOW",
      type: "line",
      data: [
        { xAxis: history[history.length - 1]?.timestamp, value: "min" },
        { xAxis: history[history.length - 1]?.timestamp, value: "max" },
      ],
      lineStyle: { color: "rgba(96, 165, 250, 0.5)", width: 2, type: "dashed" },
      showSymbol: false,
      z: 15,
      tooltip: { show: false },
    });

    return {
      backgroundColor: "transparent",
      color: ["#60a5fa", "#fbbf24", "#f87171", "#34d399"],
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(16, 30, 46, 0.98)",
        borderColor: "#1e3a5f",
        borderWidth: 1,
        textStyle: { color: "#e2e8f0", fontSize: 12 },
        padding: [12, 16],
        formatter: (params: any) => {
          if (Array.isArray(params)) {
            return params
              .filter(p => p.seriesName !== "NOW")
              .map((p) => `${p.marker} <strong>${p.seriesName}</strong>: ${p.value?.toFixed?.(3) ?? p.value} ${unit}`)
              .join("<br/>");
          }
          if (params.seriesName === "NOW") return "";
          return `${params.marker} <strong>${params.seriesName}</strong>: ${params.value?.toFixed?.(3) ?? params.value} ${unit}`;
        },
      },
      legend: {
        top: 10,
        left: 10,
        textStyle: { color: "#94a3b8", fontSize: 11 },
        itemGap: 12,
        itemWidth: 16,
        itemHeight: 8,
        selectedMode: true,
      },
      grid: { left: 50, right: 40, top: 50, bottom: 55 },
      xAxis: {
        type: "time",
        data: history.map(h => h.timestamp),
        axisLine: { lineStyle: { color: "#1e3a5f" } },
        axisLabel: { color: "#64748b", fontSize: 10, formatter: (val: string) => new Date(val).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) },
        splitLine: { lineStyle: { color: "#0f172a" } },
        min: history[0]?.timestamp,
        max: forecast ? new Date(Date.now() + (forecast.effectiveHorizonMinutes ?? 30) * 60000).toISOString() : history[history.length - 1]?.timestamp,
      },
      yAxis: {
        type: "value",
        axisLine: { lineStyle: { color: "#1e3a5f" } },
        axisLabel: { color: "#64748b", fontSize: 10, formatter: (v: number) => v.toFixed(2) },
        splitLine: { lineStyle: { color: "#0f172a", type: "dashed" } },
        name: unit,
        nameLocation: "middle",
        nameGap: 35,
        nameTextStyle: { color: "#64748b", fontSize: 10 },
      },
      series,
      dataZoom: [
        { type: "inside", start: 0, end: 100 },
        { type: "slider", show: false, start: 0, end: 100 },
      ],
      animation: true,
      animationDurationUpdate: 400,
      animationEasingUpdate: "cubicOut",
      progressive: 200,
      progressiveThreshold: 100,
    };
  }
}