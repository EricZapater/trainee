package jobs

import (
	"context"
	"log"
	"sync"
	"time"
)

type workerTask struct {
	name string
	fn   func()
}

// WorkerPool executa tasques asíncrones (emails, WebPush, neteja R2) amb concurrència acotada,
// recuperació de panics i drenatge ordenat en graceful shutdown.
type WorkerPool struct {
	tasks  chan workerTask
	wg     sync.WaitGroup
	mu     sync.Mutex
	closed bool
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
		runSafely(task.name, task.fn)
	}
}

func runSafely(name string, fn func()) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("[worker-pool] panic en tasca %s: %v", name, r)
		}
	}()
	fn()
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
	select {
	case p.tasks <- workerTask{name: name, fn: fn}:
		p.mu.Unlock()
		return true
	default:
		p.wg.Add(1)
		p.mu.Unlock()
		log.Printf("[worker-pool] cua plena per a tasca %s; executant en fallback supervisat", name)
		go func() {
			defer p.wg.Done()
			runSafely(name, fn)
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
