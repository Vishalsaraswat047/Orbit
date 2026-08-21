import { useEffect, useRef } from "react";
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
  parameterType: "clock" | "ephemeris";
  unit: string;
}

export default function ErrorForecastChart({
  history,
  forecast,
  parameterType,
  unit,
}: ErrorForecastChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current);
    const option = buildOption(history, forecast, parameterType, unit);
    chart.setOption(option);
    window.addEventListener("resize", () => chart.resize());
    return () => {
      window.removeEventListener("resize", () => chart.resize());
      chart.dispose();
    };
  }, [history, forecast, parameterType, unit]);

  return <div ref={ref} className="chart-container" />;
}

function buildOption(
  history: { timestamp: string; error: number }[],
  forecast: ErrorForecastChartProps["forecast"],
  parameterType: "clock" | "ephemeris",
  unit: string
) {
  const histTimes = history.map((h) => h.timestamp);
  const histErrors = history.map((h) => h.error);

  const series: any[] = [
    {
      name: `${parameterType} error (historical)`,
      type: "line",
      data: histErrors,
      lineStyle: { color: "#60a5fa", width: 2 },
      showSymbol: false,
      z: 10,
    },
  ];

  if (forecast) {
    const lastTime = histTimes[histTimes.length - 1];
    const futureTime = new Date(lastTime);
    futureTime.setMinutes(futureTime.getMinutes() + forecast.effectiveHorizonMinutes);
    const futureTimeStr = futureTime.toISOString();

    series.push(
      {
        name: "Prediction",
        type: "line",
        data: [null, { value: forecast.prediction, xAxis: futureTimeStr }],
        lineStyle: { color: "#fbbf24", width: 2, type: "dashed" },
        showSymbol: true,
        symbol: "circle",
        symbolSize: 8,
        z: 20,
      },
      {
        name: "90% Interval",
        type: "line",
        data: [null, { value: forecast.upper90, xAxis: futureTimeStr }],
        lineStyle: { width: 0 },
        showSymbol: false,
        z: 5,
      },
      {
        name: "90% Interval",
        type: "line",
        data: [null, { value: forecast.lower90, xAxis: futureTimeStr }],
        lineStyle: { width: 0 },
        showSymbol: false,
        areaStyle: { color: "rgba(251, 191, 36, 0.15)" },
        z: 5,
      }
    );
  }

  return {
    backgroundColor: "transparent",
    color: ["#60a5fa", "#fbbf24", "#f87171", "#34d399"],
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(16, 30, 46, 0.95)",
      borderColor: "#1e3a5f",
      textStyle: { color: "#e2e8f0" },
      formatter: (params: any) => {
        if (Array.isArray(params)) {
          return params
            .map((p) => `${p.marker} ${p.seriesName}: ${p.value?.toFixed?.(3) ?? p.value} ${unit}`)
            .join("<br/>");
        }
        return `${params.marker} ${params.seriesName}: ${params.value?.toFixed?.(3) ?? params.value} ${unit}`;
      },
    },
    legend: {
      top: 10,
      left: 10,
      textStyle: { color: "#94a3b8", fontSize: 12 },
    },
    grid: { left: 50, right: 20, top: 45, bottom: 50 },
    xAxis: {
      type: "time",
      data: histTimes,
      axisLine: { lineStyle: { color: "#1e3a5f" } },
      axisLabel: { color: "#64748b", fontSize: 11 },
      splitLine: { lineStyle: { color: "#0f172a" } },
    },
    yAxis: {
      type: "value",
      axisLine: { lineStyle: { color: "#1e3a5f" } },
      axisLabel: { color: "#64748b", fontSize: 11, formatter: (v: number) => v.toFixed(3) },
      splitLine: { lineStyle: { color: "#0f172a" } },
      name: unit,
      nameLocation: "middle",
      nameGap: 35,
      nameTextStyle: { color: "#64748b", fontSize: 11 },
    },
    series,
    dataZoom: [
      { type: "inside", start: 0, end: 100 },
      { type: "slider", show: false, start: 0, end: 100 },
    ],
  };
}