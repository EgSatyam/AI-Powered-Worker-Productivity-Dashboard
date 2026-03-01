/**
 * Productivity metrics computation.
 *
 * Assumptions:
 * - Time attribution: Between two consecutive events (for same worker/station), the duration
 *   is attributed to the FIRST event's type. So from event at T1 to event at T2, (T2 - T1)
 *   is counted as the duration for the state at T1.
 * - Last event: The last event's duration is extended to "end of window" (max timestamp in dataset)
 *   so we don't lose the last state. If no end time is provided we use the last event's timestamp
 *   (zero duration for last segment).
 * - working = active/productive time; idle = idle time; absent = not counted in utilization
 *   denominator (only active + idle form the "present" time).
 * - product_count: "count" field = units produced in that event. Production is attributed to
 *   the worker and workstation in the event. Time for that event still follows the same rule
 *   (duration until next event).
 * - Utilization: worker = active_time / (active_time + idle_time) * 100; workstation =
 *   working_time_at_station / total_occupancy_time * 100.
 * - Units per hour: total_units / (active_time in hours) for workers; for factory we use
 *   total production / (total productive time in hours).
 */

const MS_PER_HOUR = 60 * 60 * 1000;

function parseTimestamp(ts) {
  return new Date(ts).getTime();
}

/**
 * Get ordered events for a given dimension (worker_id or workstation_id) and optional id filter.
 */
function getOrderedEvents(db, dimension, idValue, startTime, endTime) {
  const column = dimension === 'worker' ? 'worker_id' : 'workstation_id';
  let sql = `SELECT id, timestamp, worker_id, workstation_id, event_type, confidence, count
             FROM events WHERE ${column} = ?`;
  const params = [idValue];
  if (startTime) {
    sql += ' AND timestamp >= ?';
    params.push(startTime);
  }
  if (endTime) {
    sql += ' AND timestamp <= ?';
    params.push(endTime);
  }
  sql += ' ORDER BY timestamp ASC';
  return db.prepare(sql).all(...params);
}

/**
 * Compute duration (ms) for each segment: from event[i] to event[i+1], duration attributed to event[i].
 */
function computeSegments(events, rangeEndMs) {
  const segments = [];
  for (let i = 0; i < events.length; i++) {
    const current = events[i];
    const next = events[i + 1];
    const startMs = parseTimestamp(current.timestamp);
    const endMs = next ? parseTimestamp(next.timestamp) : (rangeEndMs ?? startMs);
    const durationMs = Math.max(0, endMs - startMs);
    segments.push({
      event_type: current.event_type,
      durationMs,
      count: current.event_type === 'product_count' ? (current.count || 1) : 0,
      worker_id: current.worker_id,
      workstation_id: current.workstation_id,
    });
  }
  return segments;
}

function aggregateWorkerMetrics(segments) {
  let activeMs = 0;
  let idleMs = 0;
  let units = 0;
  for (const s of segments) {
    if (s.event_type === 'working') activeMs += s.durationMs;
    else if (s.event_type === 'idle') idleMs += s.durationMs;
    if (s.event_type === 'product_count') units += s.count;
  }
  const totalPresentMs = activeMs + idleMs;
  const utilization = totalPresentMs > 0 ? (activeMs / totalPresentMs) * 100 : 0;
  const activeHours = activeMs / MS_PER_HOUR;
  const unitsPerHour = activeHours > 0 ? units / activeHours : 0;
  return {
    total_active_time_ms: activeMs,
    total_idle_time_ms: idleMs,
    total_active_time_seconds: Math.round(activeMs / 1000),
    total_idle_time_seconds: Math.round(idleMs / 1000),
    utilization_percent: Math.round(utilization * 10) / 10,
    total_units_produced: units,
    units_per_hour: Math.round(unitsPerHour * 100) / 100,
  };
}

function aggregateWorkstationMetrics(segments) {
  let occupancyMs = 0;
  let workingMs = 0;
  let units = 0;
  for (const s of segments) {
    occupancyMs += s.durationMs;
    if (s.event_type === 'working') workingMs += s.durationMs;
    if (s.event_type === 'product_count') units += s.count;
  }
  const utilization = occupancyMs > 0 ? (workingMs / occupancyMs) * 100 : 0;
  const occupancyHours = occupancyMs / MS_PER_HOUR;
  const throughputPerHour = occupancyHours > 0 ? units / occupancyHours : 0;
  return {
    occupancy_time_ms: occupancyMs,
    occupancy_time_seconds: Math.round(occupancyMs / 1000),
    working_time_ms: workingMs,
    utilization_percent: Math.round(utilization * 10) / 10,
    total_units_produced: units,
    throughput_per_hour: Math.round(throughputPerHour * 100) / 100,
  };
}

/**
 * Get time range of all events for "end of window" in segment computation.
 */
function getTimeRange(db) {
  const row = db.prepare('SELECT MIN(timestamp) as min_ts, MAX(timestamp) as max_ts FROM events').get();
  return { min: row?.min_ts || null, max: row?.max_ts || null };
}

function computeWorkerMetrics(db, workerId, startTime, endTime) {
  const events = getOrderedEvents(db, 'worker', workerId, startTime, endTime);
  const range = getTimeRange(db);
  const rangeEndMs = range.max ? parseTimestamp(range.max) : null;
  const segments = computeSegments(events, rangeEndMs);
  return aggregateWorkerMetrics(segments);
}

function computeWorkstationMetrics(db, stationId, startTime, endTime) {
  const events = getOrderedEvents(db, 'workstation', stationId, startTime, endTime);
  const range = getTimeRange(db);
  const rangeEndMs = range.max ? parseTimestamp(range.max) : null;
  const segments = computeSegments(events, rangeEndMs);
  return aggregateWorkstationMetrics(segments);
}

function computeFactoryMetrics(db, startTime, endTime) {
  const workers = db.prepare('SELECT worker_id FROM workers').all();
  const workstations = db.prepare('SELECT station_id FROM workstations').all();

  let totalProductiveMs = 0;
  let totalProduction = 0;
  let workerUtilSum = 0;
  let workerCount = 0;

  for (const w of workers) {
    const m = computeWorkerMetrics(db, w.worker_id, startTime, endTime);
    totalProductiveMs += m.total_active_time_ms;
    totalProduction += m.total_units_produced;
    if (m.utilization_percent > 0 || m.total_active_time_ms + m.total_idle_time_ms > 0) {
      workerUtilSum += m.utilization_percent;
      workerCount++;
    }
  }

  const productiveHours = totalProductiveMs / MS_PER_HOUR;
  const avgProductionRate = productiveHours > 0 ? totalProduction / productiveHours : 0;
  const avgUtilization = workerCount > 0 ? workerUtilSum / workerCount : 0;

  return {
    total_productive_time_seconds: Math.round(totalProductiveMs / 1000),
    total_productive_time_hours: Math.round(productiveHours * 100) / 100,
    total_production_count: totalProduction,
    average_production_rate_per_hour: Math.round(avgProductionRate * 100) / 100,
    average_utilization_percent: Math.round(avgUtilization * 10) / 10,
  };
}

module.exports = {
  computeWorkerMetrics,
  computeWorkstationMetrics,
  computeFactoryMetrics,
  getOrderedEvents,
  getTimeRange,
};
