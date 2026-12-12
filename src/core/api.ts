export interface HistoryRecord {
  time: string;
  ioRead?: number;
  ioWrite?: number;
  cpu?: number | null;
  ram?: number | null;
  swap?: number | null;
  disk?: number | null;
  load?: number | null;
  load5?: number | null;
  load15?: number | null;
  temp?: number | null;
  net_out?: number | null;
  net_in?: number | null;
  connections?: number | null;
  connections_udp?: number | null;
  process?: number | null;
  network?: { up?: number; down?: number };
}

export interface PingRecord {
  task_id: number;
  time: string;
  value: number;
  client?: string;
  loss?: number;
}

export interface PingTask {
  id: number;
  name: string;
  type?: string;
  interval?: number;
  windowLoss?: number;
  clients?: string[];
}

export interface PingRecordsResponse {
  records: PingRecord[];
  tasks?: PingTask[];
}
