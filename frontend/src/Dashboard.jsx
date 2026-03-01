import React from 'react';

function formatSeconds(s) {
  if (s >= 3600) return `${(s / 3600).toFixed(1)}h`;
  if (s >= 60) return `${(s / 60).toFixed(1)}m`;
  return `${s}s`;
}

function utilizationClass(pct) {
  if (pct >= 70) return 'util-good';
  if (pct >= 40) return 'util-mid';
  return 'util-low';
}

function Dashboard({
  factory,
  workers,
  workstations,
  filterWorker,
  filterStation,
  onFilterWorker,
  onFilterStation,
  workerOptions,
  stationOptions,
}) {
  return (
    <>
      {/* Factory-level summary */}
      <section className="section">
        <h2>Factory overview</h2>
        <div className="cards-row">
          <div className="card">
            <div className="card-label">Total productive time</div>
            <div className="card-value">
              {factory ? formatSeconds(factory.total_productive_time_seconds) : '—'}
            </div>
          </div>
          <div className="card">
            <div className="card-label">Total production count</div>
            <div className="card-value">{factory?.total_production_count ?? '—'}</div>
          </div>
          <div className="card">
            <div className="card-label">Avg production rate (/hr)</div>
            <div className="card-value">{factory?.average_production_rate_per_hour ?? '—'}</div>
          </div>
          <div className="card">
            <div className="card-label">Avg utilization %</div>
            <div className={`card-value ${factory ? utilizationClass(factory.average_utilization_percent) : ''}`}>
              {factory?.average_utilization_percent != null ? `${factory.average_utilization_percent}%` : '—'}
            </div>
          </div>
        </div>
      </section>

      {/* Filters */}
      <div className="filter-bar">
        <label>
          Worker:
          <select
            value={filterWorker}
            onChange={(e) => onFilterWorker(e.target.value)}
          >
            <option value="">All workers</option>
            {workerOptions.map((w) => (
              <option key={w.worker_id} value={w.worker_id}>
                {w.name} ({w.worker_id})
              </option>
            ))}
          </select>
        </label>
        <label>
          Workstation:
          <select
            value={filterStation}
            onChange={(e) => onFilterStation(e.target.value)}
          >
            <option value="">All workstations</option>
            {stationOptions.map((s) => (
              <option key={s.station_id} value={s.station_id}>
                {s.name} ({s.station_id})
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Workers */}
      <section className="section">
        <h2>Workers</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Active time</th>
                <th>Idle time</th>
                <th>Utilization %</th>
                <th>Units produced</th>
                <th>Units/hr</th>
              </tr>
            </thead>
            <tbody>
              {workers.length === 0 ? (
                <tr>
                  <td colSpan={7}>No worker data</td>
                </tr>
              ) : (
                workers.map((w) => (
                  <tr key={w.worker_id}>
                    <td>{w.worker_id}</td>
                    <td>{w.name}</td>
                    <td className="num">{formatSeconds(w.total_active_time_seconds)}</td>
                    <td className="num">{formatSeconds(w.total_idle_time_seconds)}</td>
                    <td className={`num ${utilizationClass(w.utilization_percent)}`}>
                      {w.utilization_percent}%
                    </td>
                    <td className="num">{w.total_units_produced}</td>
                    <td className="num">{w.units_per_hour}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Workstations */}
      <section className="section">
        <h2>Workstations</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Occupancy time</th>
                <th>Utilization %</th>
                <th>Units produced</th>
                <th>Throughput/hr</th>
              </tr>
            </thead>
            <tbody>
              {workstations.length === 0 ? (
                <tr>
                  <td colSpan={6}>No workstation data</td>
                </tr>
              ) : (
                workstations.map((s) => (
                  <tr key={s.station_id}>
                    <td>{s.station_id}</td>
                    <td>{s.name}</td>
                    <td className="num">{formatSeconds(s.occupancy_time_seconds)}</td>
                    <td className={`num ${utilizationClass(s.utilization_percent)}`}>
                      {s.utilization_percent}%
                    </td>
                    <td className="num">{s.total_units_produced}</td>
                    <td className="num">{s.throughput_per_hour}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export default Dashboard;
