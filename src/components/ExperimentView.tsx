import React, { useState, useEffect } from 'react';
import { ExperimentRecord } from '../types/gnss';
import { REPRODUCIBLE_EXPERIMENTS } from '../ml/benchmarkData';
import { 
  FlaskConical, 
  Play, 
  RotateCw, 
  Layers
} from 'lucide-react';

export const ExperimentView: React.FC = () => {
  const [experiments, setExperiments] = useState<ExperimentRecord[]>(REPRODUCIBLE_EXPERIMENTS);
  const [isTraining, setIsTraining] = useState(false);
  const [newModel, setNewModel] = useState('Multi-task Transformer');
  const [datasetSplit, setDatasetSplit] = useState('70/15/15 Chronological');

  const fetchExperiments = async () => {
    try {
      const res = await fetch('/api/experiments');
      const data = await res.json();
      if (data && data.experiments) {
        setExperiments(data.experiments);
      }
    } catch (_err) {
      // Fallback already active
    }
  };

  useEffect(() => {
    fetchExperiments();
  }, []);

  const handleStartTrainingRun = async () => {
    setIsTraining(true);
    try {
      const res = await fetch('/api/experiments/train', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelName: newModel,
          datasetSplit,
          epochs: 50,
          batchSize: 64,
          learningRate: 0.0005
        })
      });
      const data = await res.json();
      if (data.success) {
        fetchExperiments();
      }
    } catch (err) {
      console.error('Training run error:', err);
    } finally {
      setIsTraining(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#0F172A] border border-[#2D3748] p-6 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-[#1E293B] pb-4 gap-4">
          <div>
            <div className="flex items-center space-x-2.5">
              <h1 className="text-lg font-bold text-[#F8FAFC] uppercase tracking-wider">ML Experiment Tracking & Model Registry</h1>
              <span className="px-2 py-0.5 bg-[#020617] text-[#38BDF8] text-[10px] font-mono border border-[#1E293B] uppercase">
                Reproducible Pipeline
              </span>
            </div>
            <p className="text-xs text-[#94A3B8] mt-1">
              Tracking model training runs, hyperparameters, loss curves, and artifact versioning across time-series architectures.
            </p>
          </div>

          <button
            onClick={handleStartTrainingRun}
            disabled={isTraining}
            className="px-4 py-2 bg-[#0369A1] hover:bg-[#0284C7] text-white text-xs font-semibold uppercase tracking-wider rounded transition-colors flex items-center space-x-2 shadow-sm"
          >
            {isTraining ? <RotateCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{isTraining ? 'TRAINING EPOCHS...' : 'START TRAINING RUN'}</span>
          </button>
        </div>

        {/* Experiment Setup Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4 text-xs font-mono">
          <div>
            <label className="text-[#64748B] block mb-1.5 uppercase text-[10px]">Model Architecture:</label>
            <select
              value={newModel}
              onChange={(e) => setNewModel(e.target.value)}
              className="w-full bg-[#0B0E14] border border-[#1E293B] rounded p-2 text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
            >
              <option value="Multi-task Transformer">Multi-task Transformer</option>
              <option value="Temporal Transformer">Temporal Transformer</option>
              <option value="LSTM (2-Layer)">LSTM (2-Layer)</option>
              <option value="GRU (2-Layer)">GRU (2-Layer)</option>
              <option value="XGBoost Regressor">XGBoost Regressor</option>
            </select>
          </div>

          <div>
            <label className="text-[#64748B] block mb-1.5 uppercase text-[10px]">Chronological Split Strategy:</label>
            <select
              value={datasetSplit}
              onChange={(e) => setDatasetSplit(e.target.value)}
              className="w-full bg-[#0B0E14] border border-[#1E293B] rounded p-2 text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none"
            >
              <option value="70/15/15 Chronological">70/15/15 Chronological Walk-Forward</option>
              <option value="80/10/10 Chronological">80/10/10 Chronological Walk-Forward</option>
            </select>
          </div>

          <div>
            <label className="text-[#64748B] block mb-1.5 uppercase text-[10px]">Hardware Acceleration:</label>
            <div className="p-2 bg-[#0B0E14] border border-[#1E293B] rounded text-[#4ADE80] font-bold text-[11px]">
              NVIDIA TensorRT / CUDA 12.2
            </div>
          </div>
        </div>
      </div>

      {/* Experiments Registry Table */}
      <div className="bg-[#0F172A] border border-[#2D3748] overflow-hidden shadow-lg">
        <div className="p-4 border-b border-[#1E293B] flex items-center justify-between font-mono">
          <div className="flex items-center space-x-2">
            <FlaskConical className="w-4 h-4 text-[#38BDF8]" />
            <h3 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">Experiment History & Artifacts</h3>
          </div>
          <span className="text-[10px] text-[#38BDF8] bg-[#020617] px-2.5 py-0.5 border border-[#1E293B]">
            {experiments.length} Experiments Logged
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono border-collapse">
            <thead>
              <tr className="bg-[#111827] text-[#64748B] uppercase border-b border-[#2D3748]">
                <th className="py-3 px-4">Run ID / Name</th>
                <th className="py-3 px-3">Model</th>
                <th className="py-3 px-3">Split</th>
                <th className="py-3 px-3">Clock Val RMSE</th>
                <th className="py-3 px-3">Orbit Val RMSE</th>
                <th className="py-3 px-3">Pinball Loss</th>
                <th className="py-3 px-3">Epochs</th>
                <th className="py-3 px-3">Duration</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {experiments.map((exp) => (
                <tr key={exp.id} className="hover:bg-[#1E293B]/40">
                  <td className="py-3 px-4">
                    <div className="font-bold text-[#F8FAFC]">{exp.name}</div>
                    <div className="text-[10px] text-[#64748B] font-normal">{exp.id}</div>
                  </td>
                  <td className="py-3 px-3 text-[#38BDF8] font-bold">{exp.modelType}</td>
                  <td className="py-3 px-3 text-[#94A3B8]">{exp.datasetSplit}</td>
                  <td className="py-3 px-3 text-[#4ADE80] font-bold">{exp.clockRmseNs} ns</td>
                  <td className="py-3 px-3 text-[#38BDF8] font-bold">{exp.orbit3DRmseM} m</td>
                  <td className="py-3 px-3 text-[#F8FAFC]">{exp.pinballLoss}</td>
                  <td className="py-3 px-3 text-[#94A3B8]">{exp.epochs}</td>
                  <td className="py-3 px-3 text-[#64748B]">{exp.durationSec}s</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 bg-[#020617] text-[#4ADE80] border border-[#4ADE80]/30 text-[10px] font-bold uppercase">
                      {exp.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
