const API_BASE = import.meta.env.VITE_API_URL || '';

export async function getFactoryMetrics(params = {}) {
  const q = new URLSearchParams({ type: 'factory', ...params }).toString();
  const res = await fetch(`${API_BASE}/api/metrics?${q}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getWorkerMetrics(params = {}) {
  const q = new URLSearchParams({ type: 'worker', ...params }).toString();
  const res = await fetch(`${API_BASE}/api/metrics?${q}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getWorkstationMetrics(params = {}) {
  const q = new URLSearchParams({ type: 'workstation', ...params }).toString();
  const res = await fetch(`${API_BASE}/api/metrics?${q}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getWorkers() {
  const res = await fetch(`${API_BASE}/api/workers`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getWorkstations() {
  const res = await fetch(`${API_BASE}/api/workstations`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function seedData() {
  const res = await fetch(`${API_BASE}/api/seed`, { method: 'POST' });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function ingestEvent(event) {
  const res = await fetch(`${API_BASE}/api/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
