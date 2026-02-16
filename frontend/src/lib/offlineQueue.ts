// Offline request queue for retrying failed requests when back online

type QueuedRequest = {
  id: string;
  url: string;
  options: RequestInit;
  timestamp: number;
  retries: number;
};

const QUEUE_KEY = 'mojito-offline-queue';
const MAX_RETRIES = 3;

export class OfflineQueue {
  private queue: QueuedRequest[] = [];

  constructor() {
    this.loadQueue();
    this.setupOnlineListener();
  }

  private loadQueue() {
    try {
      const stored = localStorage.getItem(QUEUE_KEY);
      if (stored) {
        this.queue = JSON.parse(stored);
      }
    } catch (e) {
      console.error('Failed to load offline queue:', e);
      this.queue = [];
    }
  }

  private saveQueue() {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(this.queue));
    } catch (e) {
      console.error('Failed to save offline queue:', e);
    }
  }

  private setupOnlineListener() {
    window.addEventListener('online', () => {
      this.processQueue();
    });
  }

  async addRequest(url: string, options: RequestInit): Promise<void> {
    const request: QueuedRequest = {
      id: `${Date.now()}-${Math.random()}`,
      url,
      options,
      timestamp: Date.now(),
      retries: 0,
    };

    this.queue.push(request);
    this.saveQueue();
  }

  async processQueue(): Promise<void> {
    if (!navigator.onLine || this.queue.length === 0) {
      return;
    }

    const requests = [...this.queue];
    this.queue = [];
    this.saveQueue();

    for (const request of requests) {
      try {
        const response = await fetch(request.url, request.options);
        
        if (response.ok) {
          // Request succeeded, remove from queue
          console.log('Retried request succeeded:', request.id);
        } else {
          // Request failed, retry if under max retries
          if (request.retries < MAX_RETRIES) {
            request.retries++;
            this.queue.push(request);
          }
        }
      } catch (error) {
        // Network error, retry if under max retries
        if (request.retries < MAX_RETRIES) {
          request.retries++;
          this.queue.push(request);
        }
      }
    }

    if (this.queue.length > 0) {
      this.saveQueue();
    }
  }

  getQueueSize(): number {
    return this.queue.length;
  }

  clearQueue(): void {
    this.queue = [];
    this.saveQueue();
  }
}

export const offlineQueue = new OfflineQueue();

