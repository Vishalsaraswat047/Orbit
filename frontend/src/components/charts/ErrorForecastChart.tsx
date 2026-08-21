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
  const [animationKey, setAnimationKey] = useState(0);

  // Trigger re-render when live data updates
  useEffect(() => {
    if (live) {
      setAnimationKey(k => k + 1);
    }
  }, [forecast, history, live]);

  useEffect(() => {
    if (!ref.current) return;
    
    // Dispose existing chart
    if (chartRef.current) {
      chartRef.current.dispose();
    }

    const chart = echarts.init(ref.current);
    chartRef.current = chart;
    
    const option = buildOption(history, forecast, unit);
    if (option) {
      chart.setOption(option, { notMerge: true });
    }

    const resizeHandler = () => chart.resize();
    window.addEventListener("resize", resizeHandler);

    return () => {
      window.removeEventListener("resize", resizeHandler);
      chart.dispose();
      chartRef.current = null;
    };
  }, [animationKey, history, forecast, unit]);

  return <div ref={ref} className="chart-container" />;
}

function buildOption(
  history: { timestamp: string; error: number }[],
  forecast: ErrorForecastChartProps["forecast"],
  unit: string
): any {
  if (history.length === 0) return null;
  
  const histTimes = history.map((h) => h.timestamp);
  const histErrors = history.map((h) => h.error);

  const series: any[] = [
    {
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
    const lastTime = histTimes[histTimes.length - 1];
    const futureTime = new Date(lastTime);
    futureTime.setMinutes(futureTime.getMinutes() + forecast.effectiveHorizonMinutes);
    const futureTimeStr = futureTime.toISOString();

    const currentVal = forecast.currentError ?? histErrors[histErrors.length - 1];

    series.push(
      {
        name: "Current → Prediction",
        type: "line",
        data: [
          { value: currentVal, xAxis: lastTime },
          { value: forecast.prediction, xAxis: futureTimeStr },
        ],
        lineStyle: { 
          color: "#fbbf24", 
          width: 2.5, 
          type: "dashed" 
        },
        showSymbol: true,
        symbol: "circle",
        symbolSize: [0, 8],
        z: 20,
        animationDuration: 1000,
        animationEasing: "elasticOut",
      },
      {
        name: "90% Upper Bound",
        type: "line",
        data: [
          { value: currentVal, xAxis: lastTime },
          { value: forecast.upper90, xAxis: futureTimeStr },
        ],
        lineStyle: { width: 0 },
        showSymbol: false,
        z: 5,
      },
      {
        name: "90% Lower Bound",
        type: "line",
        data: [
          { value: currentVal, xAxis: lastTime },
          { value: forecast.lower90, xAxis: futureTimeStr },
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
        name: "Current Position",
        type: "scatter",
        data: [{ value: [lastTime, currentVal] }],
        symbol: "circle",
        symbolSize: 10,
        itemStyle: { color: "#60a5fa", borderWidth: 2, borderColor: "#ffffff" },
        z: 30,
        rippleEffect: {
          show: true,
          period: 3,
          scale: 2.5,
          brushType: "stroke",
          color: "rgba(96, 165, 250, 0.6)",
        },
      },
      {
        name: "Prediction Point",
        type: "scatter",
        data: [{ value: [futureTimeStr, forecast.prediction] }],
        symbol: "diamond",
        symbolSize: 14,
        itemStyle: { color: "#fbbf24", borderWidth: 2, borderColor: "#ffffff" },
        z: 30,
        rippleEffect: {
          show: true,
          period: 4,
          scale: 2,
          brushType: "stroke",
          color: "rgba(251, 191, 36, 0.5)",
        },
      },
    );

    // Current time marker line
    series.push({
      name: "Now",
      type: "line",
      data: [
        { xAxis: lastTime, value: "min" },
        { xAxis: lastTime, value: "max" },
      ],
      lineStyle: { color: "rgba(96, 165, 250, 0.4)", width: 1, type: "dotted" },
      showSymbol: false,
      z: 15,
      tooltip: { show: false },
    });

    return {
      backgroundColor: "transparent",
      color: ["#60a5fa", "#fbbf24", "#f87171", "#34d399"],
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(16, 30, 46, 0.95)",
        borderColor: "#1e3a5f",
        borderWidth: 1,
        textStyle: { color: "#e2e8f0", fontSize: 12 },
        padding: [10, 14],
        formatter: (params: any) => {
          if (Array.isArray(params)) {
            return params
              .filter(p => p.seriesName !== "Now")
              .map((p) => `${p.marker} <strong>${p.seriesName}</strong>: ${p.value?.toFixed?.(3) ?? p.value} ${unit}`)
              .join("<br/>");
          }
          if (params.seriesName === "Now") return "";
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
      },
      grid: { left: 50, right: 30, top: 50, bottom: 55 },
      xAxis: {
        type: "time",
        data: histTimes,
        axisLine: { lineStyle: { color: "#1e3a5f" } },
        axisLabel: { color: "#64748b", fontSize: 10, formatter: (val: string) => new Date(val).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) },
        splitLine: { lineStyle: { color: "#0f172a" } },
        min: histTimes[0],
        max: forecast ? new Date(new Date(histTimes[histTimes.length - 1]).getTime() + forecast.effectiveHorizonMinutes * 60000).toISOString() : histTimes[histTimes.length - 1],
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
      animationDurationUpdate: 500,
      animationEasingUpdate: "cubicOut",
    };
  }
}