package jobs

import (
	"context"
	"log/slog"
	"sync"
	"sync/atomic"
	"time"
)

// WorkerPoolStats recull un snapshot atòmic de l'estat i els comptadors del WorkerPool.
type WorkerPoolStats struct {
	Queued    int
	Capacity  int
	Submitted int64
	Fallbacks int64
	Panics    int64
}

type workerTask struct {
	name string
	fn   func()
}

// WorkerPool executa tasques asíncrones (emails, WebPush, neteja R2) amb concurrència acotada,
// recuperació de panics i drenatge ordenat en graceful shutdown.
type WorkerPool struct {
	tasks     chan workerTask
	wg        sync.WaitGroup
	mu        sync.Mutex
	closed    bool
	submitted atomic.Int64
	fallbacks atomic.Int64
	panics    atomic.Int64
}

func NewWorkerPool(workers, queueSize int) *WorkerPool {
	if workers <= 0 {
		workers = 4
	}
	if queueSize <= 0 {
		queueSize = 128
	}
	p := &WorkerPool{
		tasks: make(chan workerTask, queueSize),
	}
	for i := 0; i < workers; i++ {
		p.wg.Add(1)
		go p.workerLoop()
	}
	return p
}

func (p *WorkerPool) workerLoop() {
	defer p.wg.Done()
	for task := range p.tasks {
		p.runSafely(task.name, task.fn)
	}
}

func (p *WorkerPool) runSafely(name string, fn func()) {
	defer func() {
		if r := recover(); r != nil {
			p.panics.Add(1)
			slog.Error("worker_pool_panic", slog.String("task", name), slog.Any("panic", r))
		}
	}()
	fn()
}

// Stats retorna un snapshot segur per a concurrència de la cua i comptadors del WorkerPool.
func (p *WorkerPool) Stats() WorkerPoolStats {
	if p == nil {
		return WorkerPoolStats{}
	}
	return WorkerPoolStats{
		Queued:    len(p.tasks),
		Capacity:  cap(p.tasks),
		Submitted: p.submitted.Load(),
		Fallbacks: p.fallbacks.Load(),
		Panics:    p.panics.Load(),
	}
}

// Submit encua una tasca no bloquejant. Si la cua està plena, l'executa igualment
// sota control de WaitGroup i recover() per no perdre notificacions crítiques.
func (p *WorkerPool) Submit(name string, fn func()) bool {
	if p == nil || fn == nil {
		return false
	}
	p.mu.Lock()
	if p.closed {
		p.mu.Unlock()
		return false
	}
	p.submitted.Add(1)
	select {
	case p.tasks <- workerTask{name: name, fn: fn}:
		p.mu.Unlock()
		return true
	default:
		p.fallbacks.Add(1)
		p.wg.Add(1)
		p.mu.Unlock()
		slog.Warn("worker_pool_queue_full_fallback", slog.String("task", name))
		go func() {
			defer p.wg.Done()
			p.runSafely(name, fn)
		}()
		return true
	}
}

// Shutdown tanca l'acceptació de noves tasques i espera el drenatge fins a ctx.Done().
func (p *WorkerPool) Shutdown(ctx context.Context) error {
	if p == nil {
		return nil
	}
	p.mu.Lock()
	if !p.closed {
		p.closed = true
		close(p.tasks)
	}
	p.mu.Unlock()

	done := make(chan struct{})
	go func() {
		p.wg.Wait()
		close(done)
	}()

	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

// DefaultShutdownTimeout retorna un timeout raonable de seguretat si el caller no en defineix.
const DefaultShutdownTimeout = 10 * time.Second
