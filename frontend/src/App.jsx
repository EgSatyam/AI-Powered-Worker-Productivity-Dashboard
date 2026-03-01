import React, { useState, useEffect, useCallback } from 'react';
import {
  getFactoryMetrics,
  getWorkerMetrics,
  getWorkstationMetrics,
  getWorkers,
  getWorkstations,
  seedData,
} from './api';
import Dashboard from './Dashboard';
import './App.css';

function App() {
  const [factory, setFactory] = useState(null);
  const [workers, setWorkers] = useState([]);
  const [workstations, setWorkstations] = useState([]);
  const [filterWorker, setFilterWorker] = useState('');
  const [filterStation, setFilterStation] = useState('');
  const [workerOptions, setWorkerOptions] = useState([]);
  const [stationOptions, setStationOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [seeding, setSeeding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [factoryData, workersData, workstationsData, workersList, stationsList] = await Promise.all([
        getFactoryMetrics(),
        getWorkerMetrics(filterWorker ? { worker_id: filterWorker } : {}),
        getWorkstationMetrics(filterStation ? { station_id: filterStation } : {}),
        getWorkers(),
        getWorkstations(),
      ]);
      setFactory(factoryData);
      setWorkers(Array.isArray(workersData) ? workersData : (workersData ? [workersData] : []));
      setWorkstations(Array.isArray(workstationsData) ? workstationsData : (workstationsData ? [workstationsData] : []));
      setWorkerOptions(workersList || []);
      setStationOptions(stationsList || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [filterWorker, filterStation]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRefreshSeed = async () => {
    setSeeding(true);
    setError(null);
    try {
      await seedData();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>Worker Productivity Dashboard</h1>
        <p className="subtitle">AI-powered CCTV activity metrics</p>
        <button
          className="btn-seed"
          onClick={handleRefreshSeed}
          disabled={seeding || loading}
        >
          {seeding ? 'Refreshing…' : 'Refresh sample data'}
        </button>
      </header>
      {error && (
        <div className="error-banner">
          {error}
        </div>
      )}
      {loading ? (
        <div className="loading">Loading metrics…</div>
      ) : (
        <Dashboard
          factory={factory}
          workers={workers}
          workstations={workstations}
          filterWorker={filterWorker}
          filterStation={filterStation}
          onFilterWorker={setFilterWorker}
          onFilterStation={setFilterStation}
          workerOptions={workerOptions}
          stationOptions={stationOptions}
          onReload={load}
        />
      )}
    </div>
  );
}

export default App;
